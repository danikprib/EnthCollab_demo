using EnthCollab.Api.Dtos;
using EnthCollab.Api.Extensions;
using EnthCollab.Api.Hubs;
using EnthCollab.Data;
using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TicketsController(
    EnthCollabDbContext context,
    IHubContext<CollabHub> hubContext) : ControllerBase
{
  public sealed record ApplyTicketRequest(string Message);
  public sealed record ReviewApplicationRequest(ApplicationStatus Status, string? DecisionNote);

  [HttpGet("{id:int}")]
  public async Task<ActionResult<object>> GetTicket(int id)
  {
    var ticket = await context.Tickets
        .AsNoTracking()
        .Include(t => t.Tags)
        .Include(t => t.AssignedUser)
        .Include(t => t.Project)
        .Include(t => t.Applications)
            .ThenInclude(a => a.ApplicantUser)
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
      ProjectOwnerId = ticket.Project.CreatedByUserId,
      ticket.AssignedUserId,
      AssignedUser = ticket.AssignedUser == null
            ? null
            : new { ticket.AssignedUser.Id, ticket.AssignedUser.Username },
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList(),
      Applications = ticket.Applications
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
              a.Id,
              a.TicketId,
              a.ApplicantUserId,
              ApplicantUser = new { a.ApplicantUser.Id, a.ApplicantUser.Username },
              a.Message,
              a.Status,
              a.DecisionNote,
              a.CreatedAt,
              a.ReviewedAt
            })
            .ToList()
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

  [Authorize]
  [HttpPost("{id:int}/applications")]
  public async Task<ActionResult<object>> ApplyForTicket(int id, [FromBody] ApplyTicketRequest request)
  {
    var userId = User.GetUserId();
    var message = request.Message?.Trim();

    if (string.IsNullOrWhiteSpace(message))
    {
      return BadRequest(new { message = "Application message is required." });
    }

    if (message.Length > TicketConstants.MaxApplicationMessageLength)
    {
      return BadRequest(new { message = $"Application message must be less than {TicketConstants.MaxApplicationMessageLength} characters." });
    }

    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id);

    if (ticket == null)
    {
      return NotFound(new { message = "Ticket not found." });
    }

    if (ticket.Project.CreatedByUserId == userId)
    {
      return BadRequest(new { message = "You cannot apply to your own project's ticket." });
    }

    if (ticket.Status != TicketStatus.Open)
    {
      return BadRequest(new { message = "This ticket is no longer open for applications." });
    }

    var alreadyApplied = await context.TicketApplications
        .AnyAsync(a => a.TicketId == id && a.ApplicantUserId == userId);
    if (alreadyApplied)
    {
      return Conflict(new { message = "You have already applied to this ticket." });
    }

    var application = new TicketApplication
    {
      TicketId = id,
      ApplicantUserId = userId,
      Message = message,
      Status = ApplicationStatus.Pending,
      CreatedAt = DateTime.UtcNow
    };

    context.TicketApplications.Add(application);
    await context.SaveChangesAsync();

    var applicant = await context.Users.AsNoTracking().FirstAsync(u => u.Id == userId);

    var payload = new
    {
      applicationId = application.Id,
      ticketId = application.TicketId,
      projectId = ticket.ProjectId,
      applicantUserId = application.ApplicantUserId,
      applicantUsername = applicant.Username,
      message = application.Message,
      status = application.Status.ToString(),
      decisionNote = application.DecisionNote,
      createdAt = application.CreatedAt,
      reviewedAt = application.ReviewedAt
    };

    await hubContext.Clients
        .Group($"project_{ticket.ProjectId}")
        .SendAsync("ApplicationStatusUpdated", payload);

    return Ok(payload);
  }

  [Authorize]
  [HttpPut("applications/{applicationId:int}/review")]
  public async Task<ActionResult<object>> ReviewApplication(
      int applicationId,
      [FromBody] ReviewApplicationRequest request)
  {
    var userId = User.GetUserId();

    var application = await context.TicketApplications
        .Include(a => a.Ticket)
            .ThenInclude(t => t.Project)
        .Include(a => a.ApplicantUser)
        .FirstOrDefaultAsync(a => a.Id == applicationId);

    if (application == null)
    {
      return NotFound(new { message = "Application not found." });
    }

    if (application.Ticket.Project.CreatedByUserId != userId)
    {
      return Forbid();
    }

    application.Status = request.Status;
    application.DecisionNote = request.DecisionNote?.Trim();
    application.ReviewedAt = DateTime.UtcNow;

    if (request.Status == ApplicationStatus.Accepted)
    {
      application.Ticket.AssignedUserId = application.ApplicantUserId;
      application.Ticket.Status = TicketStatus.Taken;
    }

    await context.SaveChangesAsync();

    var payload = new
    {
      applicationId = application.Id,
      ticketId = application.TicketId,
      projectId = application.Ticket.ProjectId,
      applicantUserId = application.ApplicantUserId,
      status = application.Status.ToString(),
      decisionNote = application.DecisionNote,
      reviewedAt = application.ReviewedAt
    };

    await hubContext.Clients
        .Group($"project_{application.Ticket.ProjectId}")
        .SendAsync("ApplicationStatusUpdated", payload);

    await hubContext.Clients
        .Group($"user_{application.ApplicantUserId}")
        .SendAsync("ApplicationStatusUpdated", payload);

    return Ok(payload);
  }

  [HttpGet("applications/user/{userId:int}")]
  public async Task<ActionResult<IEnumerable<object>>> GetApplicationsByUser(int userId)
  {
    var currentUserId = User.TryGetUserId();

    var apps = await context.TicketApplications
        .AsNoTracking()
        .Include(a => a.Ticket)
            .ThenInclude(t => t.Project)
        .Where(a => a.ApplicantUserId == userId &&
                    (a.Ticket.Project.Visibility == ProjectVisibility.Public ||
                     a.Ticket.Project.CreatedByUserId == currentUserId ||
                     a.ApplicantUserId == currentUserId))
        .OrderByDescending(a => a.CreatedAt)
        .Select(a => new
        {
          a.Id,
          a.TicketId,
          TicketName = a.Ticket.Name,
          ProjectId = a.Ticket.ProjectId,
          ProjectName = a.Ticket.Project.Name,
          a.ApplicantUserId,
          a.Message,
          a.Status,
          a.DecisionNote,
          a.CreatedAt,
          a.ReviewedAt
        })
        .ToListAsync();

    return Ok(apps);
  }
}
