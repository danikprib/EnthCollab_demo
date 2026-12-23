using EnthCollab.Api.Dtos;

namespace EnthCollab.Api.Services.Agent;

public sealed record LlmTurn(string Role, string Text);

public interface ILlmClient
{
  Task<AgentStructuredReplyDto> GenerateAsync(
      string systemInstruction,
      IReadOnlyList<LlmTurn> turns,
      CancellationToken ct);
}
