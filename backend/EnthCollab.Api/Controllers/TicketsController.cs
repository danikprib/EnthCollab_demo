using EnthCollab.Api.Dtos;
using EnthCollab.Api.Exceptions;
using EnthCollab.Api.Extensions;
using EnthCollab.Api.Services;
using EnthCollab.Data.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EnthCollab.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TicketsController(ITicketService tickets) : ControllerBase
{
  public sealed record ApplyTicketRequest(string Message);
  public sealed record ReviewApplicationRequest(ApplicationStatus Status, string? DecisionNote);

  [HttpGet("{id:int}")]
  public async Task<ActionResult<TicketDto>> GetTicket(int id, CancellationToken ct)
  {
    var ticket = await tickets.GetTicketAsync(id, ct);
    return ticket is null ? NotFound() : Ok(ticket);
  }

  [Authorize]
  [HttpGet("mine")]
  public async Task<ActionResult<IEnumerable<object>>> GetMyTickets(CancellationToken ct) =>
    Ok(await tickets.GetMyTicketsAsync(User.GetUserId(), ct));

  [HttpGet("owner/{userId:int}")]
  public async Task<ActionResult<IEnumerable<object>>> GetTicketsByOwner(int userId, CancellationToken ct) =>
    Ok(await tickets.GetTicketsByOwnerAsync(userId, User.TryGetUserId(), ct));

  [Authorize]
  [HttpPost]
  public async Task<ActionResult<object>> CreateTicket([FromBody] CreateTicketDto dto, CancellationToken ct)
  {
    try
    {
      var created = await tickets.CreateTicketAsync(User.GetUserId(), dto, ct);
      var id = (int)created.GetType().GetProperty("Id")!.GetValue(created)!;
      return CreatedAtAction(nameof(GetTicket), new { id }, created);
    }
    catch (KeyNotFoundException ex)
    {
      return NotFound(new { message = ex.Message });
    }
    catch (UnauthorizedAccessException)
    {
      return Forbid();
    }
  }

  [Authorize]
  [HttpPut("{id:int}")]
  public async Task<ActionResult<object>> UpdateTicket(
      int id,
      [FromBody] UpdateTicketDto dto,
      CancellationToken ct)
  {
    try
    {
      var updated = await tickets.UpdateTicketAsync(id, User.GetUserId(), dto, ct);
      return updated is null ? NotFound() : Ok(updated);
    }
    catch (UnauthorizedAccessException)
    {
      return Forbid();
    }
  }

  [Authorize]
  [HttpDelete("{id:int}")]
  public async Task<IActionResult> DeleteTicket(int id, CancellationToken ct)
  {
    try
    {
      var deleted = await tickets.DeleteTicketAsync(id, User.GetUserId(), ct);
      return deleted ? NoContent() : NotFound();
    }
    catch (UnauthorizedAccessException)
    {
      return Forbid();
    }
  }

  [Authorize]
  [HttpPost("{id:int}/applications")]
  public async Task<ActionResult<object>> ApplyForTicket(
      int id,
      [FromBody] ApplyTicketRequest request,
      CancellationToken ct)
  {
    try
    {
      var payload = await tickets.ApplyForTicketAsync(id, User.GetUserId(), request.Message, ct);
      return Ok(payload);
    }
    catch (ArgumentException ex)
    {
      return BadRequest(new { message = ex.Message });
    }
    catch (KeyNotFoundException ex)
    {
      return NotFound(new { message = ex.Message });
    }
    catch (InvalidOperationException ex)
    {
      return BadRequest(new { message = ex.Message });
    }
    catch (ConflictException ex)
    {
      return Conflict(new { message = ex.Message });
    }
  }

  [Authorize]
  [HttpPut("applications/{applicationId:int}/review")]
  public async Task<ActionResult<object>> ReviewApplication(
      int applicationId,
      [FromBody] ReviewApplicationRequest request,
      CancellationToken ct)
  {
    try
    {
      var payload = await tickets.ReviewApplicationAsync(
          applicationId,
          User.GetUserId(),
          request.Status,
          request.DecisionNote,
          ct);
      return Ok(payload);
    }
    catch (KeyNotFoundException ex)
    {
      return NotFound(new { message = ex.Message });
    }
    catch (UnauthorizedAccessException)
    {
      return Forbid();
    }
  }

  [HttpGet("applications/user/{userId:int}")]
  public async Task<ActionResult<IEnumerable<object>>> GetApplicationsByUser(int userId, CancellationToken ct) =>
      Ok(await tickets.GetApplicationsByUserAsync(userId, User.TryGetUserId(), ct));

  [Authorize]
  [HttpPost("{id:int}/deliverable")]
  public async Task<ActionResult<TicketDto>> SubmitDeliverable(
      int id,
      [FromBody] SubmitDeliverableRequest request,
      CancellationToken ct)
  {
    var updated = await tickets.SubmitDeliverableAsync(id, User.GetUserId(), request, ct);
    return Ok(updated);
  }

  [Authorize]
  [HttpPost("{id:int}/unassign")]
  public async Task<ActionResult<TicketDto>> UnassignTicket(
    int id,
    [FromBody] UnassignTicketRequest? request,
    CancellationToken ct)
  {
    var updated = await tickets.UnassignTicketAsync(id, User.GetUserId(), request, ct);
    return Ok(updated);
  }

  [Authorize]
  [HttpPost("{id:int}/feedback")]
  public async Task<ActionResult<TicketDto>> SubmitFeedback(
    int id,
    [FromBody] SubmitTicketFeedbackRequest request,
    CancellationToken ct)
  {
    var updated = await tickets.SubmitFeedbackAsync(id, User.GetUserId(), request, ct);
    return Ok(updated);
  }
}
