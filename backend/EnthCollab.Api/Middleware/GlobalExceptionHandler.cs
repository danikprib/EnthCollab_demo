using EnthCollab.Api.Exceptions;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace EnthCollab.Api.Middleware;

public static class CorsPolicies
{
  public const string Angular = "Angular";
}

public static class RateLimitPolicies
{
  public const string AgentChat = "agent-chat";
}

public class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
  public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception ex, CancellationToken ct)
  {
    var (status, title) = ex switch
    {
      AppException app => (app.StatusCode, app.Message),
      UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Unauthorized."),
      _ => (StatusCodes.Status500InternalServerError, "An unexpected error occurred.")
    };

    if (status >= 500)
    {
      logger.LogError(ex, "Unhandled exception on {Method} {Path}", ctx.Request.Method, ctx.Request.Path);
    }
    else
    {
      logger.LogWarning("Request failed with {Status}: {Message}", status, ex.Message);
    }

    await ApplyCorsHeadersAsync(ctx);

    ctx.Response.StatusCode = status;
    await ctx.Response.WriteAsJsonAsync(
        new ProblemDetails { Status = status, Title = title, Instance = ctx.Request.Path }, ct);
    return true;
  }

  private static async Task ApplyCorsHeadersAsync(HttpContext ctx)
  {
    if (!ctx.Request.Headers.ContainsKey("Origin")) return;

    var policyProvider = ctx.RequestServices.GetRequiredService<ICorsPolicyProvider>();
    var corsService = ctx.RequestServices.GetRequiredService<ICorsService>();

    var policy = await policyProvider.GetPolicyAsync(ctx, CorsPolicies.Angular);
    if (policy is null) return;

    corsService.ApplyResult(corsService.EvaluatePolicy(ctx, policy), ctx.Response);
  }
}
