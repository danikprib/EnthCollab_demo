using System.Diagnostics;
using System.Text.Encodings.Web;
using System.Text.Json;
using EnthCollab.Api.Dtos;
using EnthCollab.Api.Services.Agent;
using EnthCollab.Data;
using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Api.Services;

public interface IAgentService
{
  Task<List<AgentMessageDto>> GetCurrentConversationAsync(int userId, CancellationToken ct = default);
  Task<AgentStructuredReplyDto> ChatAsync(int userId, AgentChatRequestDto request, CancellationToken ct = default);
  Task ClearCurrentConversationAsync(int userId, CancellationToken ct = default);
}

public class AgentService(
    ILlmClient llm,
    IPromptInputGuard guard,
    EnthCollabDbContext db,
    ILogger<AgentService> logger) : IAgentService
{
  private const int MaxStoredMessages = 200;
  private const int ContextWindow = 16;
  private const int MaxDraftTags = 30;

  private const string AckReply =
      "{\"reply\":\"Data received.\",\"suggestedTags\":[],\"suggestedTickets\":[],\"recommendedProjects\":[],\"recommendedUsers\":[]}";

  private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

  private static readonly JsonSerializerOptions DataJsonOptions = new()
  {
    Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase
  };

  private sealed record ActiveProject(string Name, string Status, string Duration, List<string> Tags, string Description, string Hazard);
  private sealed record CandidateProject(int Id, string Name, string Description, List<string> Tags);
  private sealed record CandidateUser(int Id, string Username, string? Bio, List<string> Tags);

  public async Task<List<AgentMessageDto>> GetCurrentConversationAsync(int userId, CancellationToken ct = default)
  {
    var conversation = await db.AgentConversations.AsNoTracking().FirstOrDefaultAsync(c => c.UserId == userId, ct);
    if (conversation is null) return [];

    var entities = await db.AgentMessages.AsNoTracking()
        .Where(m => m.ConversationId == conversation.Id)
        .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
        .Take(MaxStoredMessages)
        .ToListAsync(ct);
    entities.Reverse();

    return entities.Select(m => new AgentMessageDto
    {
      Id = m.Id,
      Role = m.Role,
      Content = m.Content,
      StructuredData = TryDeserializeStructured(m.StructuredPayloadJson),
      CreatedAt = m.CreatedAt
    }).ToList();
  }

  public async Task ClearCurrentConversationAsync(int userId, CancellationToken ct = default)
  {
    await db.AgentConversations.Where(c => c.UserId == userId).ExecuteDeleteAsync(ct);
  }

  public async Task<AgentStructuredReplyDto> ChatAsync(int userId, AgentChatRequestDto request, CancellationToken ct = default)
  {
    var stopwatch = Stopwatch.StartNew();

    var message = guard.ValidateUserMessage(request.Message);

    var intent = AgentIntentRouter.Detect(message);
    logger.LogInformation("Agent request: user {UserId}, intent {Intent}, message length {Length}", userId, intent, message.Length);

    var conversation = await GetOrCreateConversationAsync(userId, ct);

    var recentHistory = await db.AgentMessages.AsNoTracking()
        .Where(m => m.ConversationId == conversation.Id)
        .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
        .Take(ContextWindow)
        .ToListAsync(ct);
    recentHistory.Reverse();
    recentHistory = recentHistory.SkipWhile(m => m.Role == AgentMessageRoles.Agent).ToList();

    var currentUser = await db.Users.AsNoTracking()
        .Where(u => u.Id == userId)
        .Select(u => new { u.Username, u.Bio, Tags = u.Tags.Select(t => t.Name).ToList() })
        .FirstOrDefaultAsync(ct);

    var availableTags = await db.Tags.AsNoTracking().OrderBy(t => t.Name).Select(t => t.Name).ToListAsync(ct);
    var userTags = currentUser?.Tags ?? [];
    var activeProject = await LoadActiveProjectAsync(userId, request, ct);

    var candidateProjects = new List<CandidateProject>();
    var candidateUsers = new List<CandidateUser>();
    if (intent == AgentIntent.FindProjects)
      candidateProjects = await FindCandidateProjectsAsync(userId, userTags, ct);
    else if (intent == AgentIntent.FindCollaborators)
      candidateUsers = await FindCandidateUsersAsync(userId, userTags, activeProject?.Tags ?? [], ct);

    var data = new Dictionary<string, object?>
    {
      ["currentUser"] = new
      {
        username = guard.SanitizeData(currentUser?.Username, 50),
        bio = guard.SanitizeData(currentUser?.Bio, 300),
        tags = userTags
      }
    };
    if (intent == AgentIntent.DraftProject) data["availableTags"] = availableTags;
    if (activeProject is not null)
      data["activeProject"] = new
      {
        name = guard.SanitizeData(activeProject.Name, 250),
        status = activeProject.Status,
        estimatedDuration = guard.SanitizeData(activeProject.Duration, 100),
        tags = activeProject.Tags,
        description = guard.SanitizeData(activeProject.Description, 1500),
        hazard = guard.SanitizeData(activeProject.Hazard, 800)
      };
    if (intent == AgentIntent.FindProjects)
      data["candidateProjects"] = candidateProjects.Select(p => new
      {
        id = p.Id,
        name = guard.SanitizeData(p.Name, 100),
        tags = p.Tags,
        description = guard.SanitizeData(p.Description, 180)
      }).ToList();
    if (intent == AgentIntent.FindCollaborators)
      data["candidateMembers"] = candidateUsers.Select(u => new
      {
        id = u.Id,
        username = guard.SanitizeData(u.Username, 50),
        tags = u.Tags,
        bio = guard.SanitizeData(u.Bio, 150)
      }).ToList();

    var turns = new List<LlmTurn>
        {
            new("user", AgentPrompts.WrapData(JsonSerializer.Serialize(data, DataJsonOptions))),
            new("model", AckReply)
        };
    turns.AddRange(recentHistory.Select(m =>
        new LlmTurn(m.Role == AgentMessageRoles.Agent ? "model" : "user", m.Content)));
    turns.Add(new LlmTurn("user", message));

    var rawReply = await llm.GenerateAsync(AgentPrompts.BuildSystemInstruction(intent), turns, ct);

    var reply = AgentReplyValidator.Validate(
        rawReply,
        intent,
        availableTags,
        candidateProjects.ToDictionary(p => p.Id, p => p.Name),
        candidateUsers.ToDictionary(u => u.Id, u => u.Username));

    var now = DateTime.UtcNow;
    var agentTimestamp = now.AddMilliseconds(1);
    db.AgentMessages.AddRange(
        new AgentMessage
        {
          ConversationId = conversation.Id,
          Role = AgentMessageRoles.User,
          Content = message,
          CreatedAt = now
        },
        new AgentMessage
        {
          ConversationId = conversation.Id,
          Role = AgentMessageRoles.Agent,
          Content = reply.Reply,
          StructuredPayloadJson = JsonSerializer.Serialize(reply),
          CreatedAt = agentTimestamp
        });
    conversation.UpdatedAt = agentTimestamp;
    await db.SaveChangesAsync(ct);
    await EnforceMessageCapAsync(conversation.Id, ct);

    logger.LogInformation(
        "Agent reply: user {UserId}, intent {Intent}, {ElapsedMs} ms, reply length {ReplyLength}, tickets {Tickets}, projects {Projects}, users {Users}",
        userId, intent, stopwatch.ElapsedMilliseconds, reply.Reply.Length,
        reply.SuggestedTickets.Count, reply.RecommendedProjects.Count, reply.RecommendedUsers.Count);

    return reply;
  }

  private async Task<AgentConversation> GetOrCreateConversationAsync(int userId, CancellationToken ct)
  {
    var conversation = await db.AgentConversations.FirstOrDefaultAsync(c => c.UserId == userId, ct);
    if (conversation is not null) return conversation;

    conversation = new AgentConversation { UserId = userId, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
    db.AgentConversations.Add(conversation);
    await db.SaveChangesAsync(ct);
    return conversation;
  }

  private async Task<ActiveProject?> LoadActiveProjectAsync(int userId, AgentChatRequestDto request, CancellationToken ct)
  {
    if (request.ProjectId.HasValue)
    {
      var p = await db.Projects.AsNoTracking()
          .Where(x => x.Id == request.ProjectId.Value &&
                      (x.Visibility == ProjectVisibility.Public || x.CreatedByUserId == userId))
          .Select(x => new
          {
            x.Name,
            x.Description,
            x.Hazard,
            x.EstimatedDuration,
            Status = x.Status.ToString(),
            Tags = x.Tags.Select(t => t.Name).ToList()
          })
          .FirstOrDefaultAsync(ct);

      if (p is not null)
        return new ActiveProject(p.Name, p.Status, $"{p.EstimatedDuration}", p.Tags, p.Description, p.Hazard);
    }

    if (!string.IsNullOrWhiteSpace(request.CurrentName) ||
        !string.IsNullOrWhiteSpace(request.CurrentDescription) ||
        !string.IsNullOrWhiteSpace(request.CurrentHazard) ||
        request.CurrentTags.Count > 0)
    {
      var draftTags = request.CurrentTags
          .Take(MaxDraftTags)
          .Select(t => guard.SanitizeData(t, TagConstants.MaxNameLength))
          .Where(t => t.Length > 0)
          .ToList();

      return new ActiveProject(
          request.CurrentName ?? "", "Draft", "", draftTags,
          request.CurrentDescription ?? "", request.CurrentHazard ?? "");
    }

    return null;
  }

  private async Task<List<CandidateProject>> FindCandidateProjectsAsync(int userId, List<string> userTags, CancellationToken ct)
  {
    var rows = await db.Projects.AsNoTracking()
        .Where(p => p.Visibility == ProjectVisibility.Public &&
                    p.Status == ProjectStatus.WIP &&
                    p.CreatedByUserId != userId)
        .OrderByDescending(p => p.Tags.Count(t => userTags.Contains(t.Name)))
        .ThenByDescending(p => p.Id)
        .Take(20)
        .Select(p => new { p.Id, p.Name, p.Description, Tags = p.Tags.Select(t => t.Name).ToList() })
        .ToListAsync(ct);

    return rows.Select(r => new CandidateProject(r.Id, r.Name, r.Description, r.Tags)).ToList();
  }

  private async Task<List<CandidateUser>> FindCandidateUsersAsync(
      int userId, List<string> userTags, List<string> projectTags, CancellationToken ct)
  {
    var wanted = projectTags.Except(userTags, StringComparer.OrdinalIgnoreCase).ToList();
    if (wanted.Count == 0) wanted = projectTags;

    var rows = await db.Users.AsNoTracking()
        .Where(u => u.Id != userId)
        .OrderByDescending(u => u.Tags.Count(t => wanted.Contains(t.Name)))
        .ThenByDescending(u => u.Id)
        .Take(25)
        .Select(u => new { u.Id, u.Username, Bio = (string?)u.Bio, Tags = u.Tags.Select(t => t.Name).ToList() })
        .ToListAsync(ct);

    return rows.Select(r => new CandidateUser(r.Id, r.Username, r.Bio, r.Tags)).ToList();
  }

  private async Task EnforceMessageCapAsync(int conversationId, CancellationToken ct)
  {
    var staleIds = await db.AgentMessages
        .Where(m => m.ConversationId == conversationId)
        .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
        .Skip(MaxStoredMessages)
        .Select(m => m.Id)
        .ToListAsync(ct);

    if (staleIds.Count > 0)
      await db.AgentMessages.Where(m => staleIds.Contains(m.Id)).ExecuteDeleteAsync(ct);
  }

  private static AgentStructuredReplyDto? TryDeserializeStructured(string? json)
  {
    if (string.IsNullOrWhiteSpace(json)) return null;
    try { return JsonSerializer.Deserialize<AgentStructuredReplyDto>(json, JsonOptions); }
    catch { return null; }
  }
}
