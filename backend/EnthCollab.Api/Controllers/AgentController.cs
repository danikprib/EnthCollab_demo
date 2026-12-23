using System.Security.Claims;
using EnthCollab.Api.Dtos;
using EnthCollab.Api.Middleware;
using EnthCollab.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace EnthCollab.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AgentController(IAgentService agentService) : ControllerBase
{
  [HttpGet("current")]
  public async Task<ActionResult<List<AgentMessageDto>>> GetCurrent(CancellationToken ct)
  {
    var messages = await agentService.GetCurrentConversationAsync(GetCurrentUserId(), ct);
    return Ok(messages);
  }

  [HttpPost("chat")]
  [EnableRateLimiting(RateLimitPolicies.AgentChat)]
  public async Task<ActionResult<AgentStructuredReplyDto>> Chat([FromBody] AgentChatRequestDto request, CancellationToken ct)
  {
    var reply = await agentService.ChatAsync(GetCurrentUserId(), request, ct);
    return Ok(reply);
  }

  [HttpDelete("current")]
  public async Task<IActionResult> ClearCurrent(CancellationToken ct)
  {
    await agentService.ClearCurrentConversationAsync(GetCurrentUserId(), ct);
    return NoContent();
  }

  private int GetCurrentUserId()
  {
    var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");

    if (!int.TryParse(rawId, out var userId))
      throw new UnauthorizedAccessException("Invalid or missing user identifier in token.");

    return userId;
  }
}
