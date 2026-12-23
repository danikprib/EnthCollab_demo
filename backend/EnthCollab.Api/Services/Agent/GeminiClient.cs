using System.Net;
using System.Text;
using System.Text.Json;
using EnthCollab.Api.Dtos;
using EnthCollab.Api.Exceptions;

namespace EnthCollab.Api.Services.Agent;

public class GeminiClient(
    IHttpClientFactory httpClientFactory,
    IConfiguration config,
    ILogger<GeminiClient> logger) : ILlmClient
{
  private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(45);

  private static readonly JsonSerializerOptions ReadOptions = new()
  {
    PropertyNameCaseInsensitive = true
  };

  public async Task<AgentStructuredReplyDto> GenerateAsync(
      string systemInstruction,
      IReadOnlyList<LlmTurn> turns,
      CancellationToken ct)
  {
    var apiKey = config["Gemini:ApiKey"];
    if (string.IsNullOrWhiteSpace(apiKey))
      throw new InvalidOperationException("Gemini:ApiKey is not configured. Set it with dotnet user-secrets or the Gemini__ApiKey environment variable.");

    var model = config["Gemini:Model"] ?? "gemini-3.5-flash-lite";

    var payload = new
    {
      systemInstruction = new { parts = new[] { new { text = systemInstruction } } },
      contents = turns.Select(t => new { role = t.Role, parts = new[] { new { text = t.Text } } }).ToList(),
      generationConfig = new
      {
        responseMimeType = "application/json",
        responseSchema = BuildResponseSchema()
      }
    };

    var client = httpClientFactory.CreateClient();
    client.Timeout = RequestTimeout;

    using var request = new HttpRequestMessage(
        HttpMethod.Post,
        $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent");
    request.Headers.Add("x-goog-api-key", apiKey);
    request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

    HttpStatusCode status;
    string rawBody;
    try
    {
      using var response = await client.SendAsync(request, ct);
      status = response.StatusCode;
      rawBody = await response.Content.ReadAsStringAsync(ct);
    }
    catch (TaskCanceledException) when (!ct.IsCancellationRequested)
    {
      logger.LogWarning("Gemini request timed out after {Seconds}s", RequestTimeout.TotalSeconds);
      throw new AiTimeoutException();
    }
    catch (HttpRequestException ex)
    {
      logger.LogWarning(ex, "Gemini request failed before a response was received");
      throw new AiUnavailableException("The AI service is unreachable. Please try again later.");
    }

    if (status == HttpStatusCode.TooManyRequests)
    {
      logger.LogWarning("Gemini rate limit reached (429)");
      throw new AiRateLimitedException();
    }

    if ((int)status >= 500)
    {
      logger.LogWarning("Gemini server error {StatusCode}", (int)status);
      throw new AiUnavailableException("The AI service is temporarily unavailable. Please try again later.");
    }

    if (!IsSuccess(status))
    {
      logger.LogError("Gemini rejected the request with {StatusCode}. Check the API key and model name. Response: {Body}",
          (int)status, Truncate(rawBody, 300));
      throw new AiUnavailableException("The AI service is not available right now.");
    }

    return ParseReply(rawBody);
  }

  private AgentStructuredReplyDto ParseReply(string rawBody)
  {
    string? text;
    string? blockReason;
    try
    {
      (text, blockReason) = ExtractText(rawBody);
    }
    catch (JsonException ex)
    {
      logger.LogWarning(ex, "Gemini response was not valid JSON");
      throw new AiUnavailableException("The AI service returned an unreadable response. Please try again.");
    }

    if (string.IsNullOrWhiteSpace(text))
    {
      logger.LogWarning("Gemini returned no text (block reason: {BlockReason})", blockReason ?? "none");
      return new AgentStructuredReplyDto
      {
        Reply = blockReason is null
              ? "The AI returned an empty answer. Please try again."
              : "The AI provider's safety filter blocked this request. Please rephrase it."
      };
    }

    try
    {
      return JsonSerializer.Deserialize<AgentStructuredReplyDto>(text, ReadOptions)
             ?? new AgentStructuredReplyDto { Reply = "The AI returned an empty answer. Please try again." };
    }
    catch (JsonException ex)
    {
      logger.LogWarning(ex, "Gemini returned malformed JSON (length {Length})", text.Length);
      return new AgentStructuredReplyDto { Reply = "The AI returned an answer I could not read. Please try again." };
    }
  }

  private static (string? Text, string? BlockReason) ExtractText(string rawBody)
  {
    using var doc = JsonDocument.Parse(rawBody);
    var root = doc.RootElement;

    string? blockReason = null;
    if (root.TryGetProperty("promptFeedback", out var feedback) &&
        feedback.TryGetProperty("blockReason", out var br) &&
        br.ValueKind == JsonValueKind.String)
    {
      blockReason = br.GetString();
    }

    if (!root.TryGetProperty("candidates", out var candidates) ||
        candidates.ValueKind != JsonValueKind.Array ||
        candidates.GetArrayLength() == 0)
      return (null, blockReason);

    if (!candidates[0].TryGetProperty("content", out var content) ||
        !content.TryGetProperty("parts", out var parts) ||
        parts.ValueKind != JsonValueKind.Array ||
        parts.GetArrayLength() == 0)
      return (null, blockReason);

    var first = parts[0];
    var text = first.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : null;
    return (text, blockReason);
  }

  private static bool IsSuccess(HttpStatusCode status) => (int)status is >= 200 and < 300;

  private static string Truncate(string value, int max) =>
      value.Length <= max ? value : value[..max] + "...";

  private static object BuildResponseSchema() => new
  {
    type = "OBJECT",
    properties = new
    {
      reply = new { type = "STRING" },
      suggestedName = new { type = "STRING", nullable = true },
      suggestedDescription = new { type = "STRING", nullable = true },
      suggestedHazard = new { type = "STRING", nullable = true },
      estimatedDuration = new { type = "STRING", nullable = true },
      suggestedTags = new { type = "ARRAY", items = new { type = "STRING" } },
      suggestedTickets = new
      {
        type = "ARRAY",
        items = new
        {
          type = "OBJECT",
          properties = new
          {
            title = new { type = "STRING" },
            description = new { type = "STRING" },
            difficulty = new { type = "STRING" }
          },
          required = new[] { "title", "description", "difficulty" }
        }
      },
      recommendedProjects = new
      {
        type = "ARRAY",
        items = new
        {
          type = "OBJECT",
          properties = new
          {
            projectId = new { type = "INTEGER" },
            name = new { type = "STRING" },
            reason = new { type = "STRING" }
          },
          required = new[] { "projectId", "name", "reason" }
        }
      },
      recommendedUsers = new
      {
        type = "ARRAY",
        items = new
        {
          type = "OBJECT",
          properties = new
          {
            userId = new { type = "INTEGER" },
            username = new { type = "STRING" },
            reason = new { type = "STRING" }
          },
          required = new[] { "userId", "username", "reason" }
        }
      }
    },
    required = new[] { "reply", "suggestedTags", "suggestedTickets", "recommendedProjects", "recommendedUsers" }
  };
}
