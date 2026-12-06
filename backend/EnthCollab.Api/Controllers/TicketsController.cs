using EnthCollab.Api.Dtos;
using EnthCollab.Api.Extensions;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TicketsController(EnthCollabDbContext context) : ControllerBase
{
  [HttpGet("{id:int}")]
  public async Task<ActionResult<object>> GetTicket(int id)
  {
    var ticket = await context.Tickets
        .AsNoTracking()
        .Include(t => t.Tags)
        .Include(t => t.AssignedUser)
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id);

    if (ticket == null)
    {
      return NotFound();
    }

    return Ok(new
    {
      ticket.Id,
      ticket.Name,
      ticket.Status,
      ticket.Difficulty,
      ticket.Description,
      ticket.ProjectId,
      ticket.AssignedUserId,
      AssignedUser = ticket.AssignedUser == null
            ? null
            : new { ticket.AssignedUser.Id, ticket.AssignedUser.Username },
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList()
    });
  }

  [Authorize]
  [HttpPost]
  public async Task<ActionResult<object>> CreateTicket([FromBody] CreateTicketDto dto)
  {
    var project = await context.Projects
        .FirstOrDefaultAsync(p => p.Id == dto.ProjectId);

    if (project == null)
    {
      return NotFound($"Project {dto.ProjectId} not found.");
    }

    var currentUserId = User.GetUserId();
    if (project.CreatedByUserId != currentUserId)
    {
      return Forbid();
    }

    var selectedTags = await context.Tags
        .Where(t => dto.TagIds.Contains(t.Id))
        .ToListAsync();

    var ticket = new Ticket
    {
      ProjectId = dto.ProjectId,
      Name = dto.Name.Trim(),
      Status = dto.Status,
      Difficulty = dto.Difficulty,
      Description = dto.Description,
      AssignedUserId = dto.AssignedUserId,
      DeliverableUrl = dto.DeliverableUrl,
      DeliverableNote = dto.DeliverableNote,
      OwnerFeedback = dto.OwnerFeedback,
      Tags = selectedTags
    };

    context.Tickets.Add(ticket);
    await context.SaveChangesAsync();

    return CreatedAtAction(nameof(GetTicket), new { id = ticket.Id }, new
    {
      ticket.Id,
      ticket.Name,
      ticket.Status,
      ticket.Difficulty,
      ticket.Description,
      ticket.ProjectId,
      ticket.AssignedUserId,
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList()
    });
  }

  [Authorize]
  [HttpPut("{id:int}")]
  public async Task<ActionResult<object>> UpdateTicket(int id, [FromBody] UpdateTicketDto dto)
  {
    var ticket = await context.Tickets
        .Include(t => t.Tags)
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id);

    if (ticket == null)
    {
      return NotFound();
    }

    var currentUserId = User.GetUserId();
    if (ticket.Project.CreatedByUserId != currentUserId && ticket.AssignedUserId != currentUserId)
    {
      return Forbid();
    }

    var selectedTags = await context.Tags
        .Where(t => dto.TagIds.Contains(t.Id))
        .ToListAsync();

    ticket.Name = dto.Name.Trim();
    ticket.Status = dto.Status;
    ticket.Difficulty = dto.Difficulty;
    ticket.Description = dto.Description;
    ticket.AssignedUserId = dto.AssignedUserId;
    ticket.DeliverableUrl = dto.DeliverableUrl;
    ticket.DeliverableNote = dto.DeliverableNote;
    ticket.OwnerFeedback = dto.OwnerFeedback;
    ticket.Tags = selectedTags;

    await context.SaveChangesAsync();

    return Ok(new
    {
      ticket.Id,
      ticket.Name,
      ticket.Status,
      ticket.Difficulty,
      ticket.Description,
      ticket.ProjectId,
      ticket.AssignedUserId,
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList()
    });
  }

  [Authorize]
  [HttpDelete("{id:int}")]
  public async Task<IActionResult> DeleteTicket(int id)
  {
    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id);

    if (ticket == null)
    {
      return NotFound();
    }

    if (ticket.Project.CreatedByUserId != User.GetUserId())
    {
      return Forbid();
    }

    context.Tickets.Remove(ticket);
    await context.SaveChangesAsync();
    return NoContent();
  }
}
