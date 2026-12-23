using EnthCollab.Api.Dtos;
using EnthCollab.Data.Constants;

namespace EnthCollab.Api.Services.Agent;

public static class AgentReplyValidator
{
  private static readonly string[] Difficulties = ["Easy", "Medium", "Hard", "Advanced"];

  private const int MaxReplyLength = 2000;
  private const int MaxSuggestedNameLength = 100;
  private const int MaxDurationLength = 100;
  private const int MaxTags = 8;
  private const int MaxTickets = 8;
  private const int MaxRecommendations = 5;
  private const int MaxReasonLength = 300;
  private const string EmptyReplyFallback = "I could not produce an answer. Please try rephrasing your request.";

  public static AgentStructuredReplyDto Validate(
      AgentStructuredReplyDto raw,
      AgentIntent intent,
      IReadOnlyCollection<string> availableTags,
      IReadOnlyDictionary<int, string> projectNamesById,
      IReadOnlyDictionary<int, string> usernamesById)
  {
    var reply = Clamp(raw.Reply, MaxReplyLength);
    var result = new AgentStructuredReplyDto { Reply = reply.Length > 0 ? reply : EmptyReplyFallback };

    switch (intent)
    {
      case AgentIntent.DraftProject:
        FillDraft(raw, result, availableTags);
        break;

      case AgentIntent.FindProjects:
        result.RecommendedProjects = (raw.RecommendedProjects ?? [])
            .Where(p => projectNamesById.ContainsKey(p.ProjectId))
            .DistinctBy(p => p.ProjectId)
            .Take(MaxRecommendations)
            .Select(p => new RecommendedProjectDto
            {
              ProjectId = p.ProjectId,
              Name = projectNamesById[p.ProjectId],
              Reason = Clamp(p.Reason, MaxReasonLength)
            })
            .ToList();
        break;

      case AgentIntent.FindCollaborators:
        result.RecommendedUsers = (raw.RecommendedUsers ?? [])
            .Where(u => usernamesById.ContainsKey(u.UserId))
            .DistinctBy(u => u.UserId)
            .Take(MaxRecommendations)
            .Select(u => new RecommendedUserDto
            {
              UserId = u.UserId,
              Username = usernamesById[u.UserId],
              Reason = Clamp(u.Reason, MaxReasonLength)
            })
            .ToList();
        break;
    }

    return result;
  }

  private static void FillDraft(AgentStructuredReplyDto raw, AgentStructuredReplyDto result, IReadOnlyCollection<string> availableTags)
  {
    result.SuggestedName = NullIfEmpty(Clamp(raw.SuggestedName, Math.Min(MaxSuggestedNameLength, ProjectConstants.MaxNameLength)));
    result.SuggestedDescription = NullIfEmpty(Clamp(raw.SuggestedDescription, ProjectConstants.MaxDescriptionLength));
    result.SuggestedHazard = NullIfEmpty(Clamp(raw.SuggestedHazard, ProjectConstants.MaxHazardLength));
    result.EstimatedDuration = NullIfEmpty(Clamp(raw.EstimatedDuration, MaxDurationLength));

    var tagLookup = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    foreach (var tag in availableTags) tagLookup.TryAdd(tag, tag);

    result.SuggestedTags = (raw.SuggestedTags ?? [])
        .Select(t => t?.Trim() ?? string.Empty)
        .Where(tagLookup.ContainsKey)
        .Select(t => tagLookup[t])
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .Take(MaxTags)
        .ToList();

    result.SuggestedTickets = (raw.SuggestedTickets ?? [])
        .Select(t => new SuggestedTicketDto
        {
          Title = Clamp(t.Title, TicketConstants.MaxTicketNameLength),
          Description = Clamp(t.Description, TicketConstants.MaxTicketDescriptionLength),
          Difficulty = NormalizeDifficulty(t.Difficulty)
        })
        .Where(t => t.Title.Length > 0)
        .Take(MaxTickets)
        .ToList();
  }

  private static string NormalizeDifficulty(string? value) =>
      Difficulties.FirstOrDefault(d => d.Equals(value?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? "Medium";

  private static string? NullIfEmpty(string value) => value.Length == 0 ? null : value;

  private static string Clamp(string? value, int max)
  {
    var text = value?.Trim() ?? string.Empty;
    if (text.Length <= max) return text;
    var cut = char.IsHighSurrogate(text[max - 1]) ? max - 1 : max;
    return text[..cut].TrimEnd();
  }
}
