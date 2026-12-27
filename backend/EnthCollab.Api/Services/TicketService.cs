using EnthCollab.Api.Dtos;
using EnthCollab.Api.Exceptions;
using EnthCollab.Api.Hubs;
using EnthCollab.Data;
using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using static EnthCollab.Api.Controllers.TicketsController;

namespace EnthCollab.Api.Services;

public interface ITicketService
{
  Task<TicketDto?> GetTicketAsync(int id, CancellationToken ct = default);
  Task<List<object>> GetMyTicketsAsync(int currentUserId, CancellationToken ct = default);
  Task<List<object>> GetTicketsByOwnerAsync(int ownerUserId, int? currentUserId, CancellationToken ct = default);
  Task<object> CreateTicketAsync(int currentUserId, CreateTicketDto dto, CancellationToken ct = default);
  Task<object?> UpdateTicketAsync(int id, int currentUserId, UpdateTicketDto dto, CancellationToken ct = default);
  Task<bool> DeleteTicketAsync(int id, int currentUserId, CancellationToken ct = default);
  Task<object> ApplyForTicketAsync(int ticketId, int userId, string? rawMessage, CancellationToken ct = default);
  Task<object> ReviewApplicationAsync(
      int applicationId,
      int userId,
      ApplicationStatus status,
      string? decisionNote,
      CancellationToken ct = default);
  Task<List<object>> GetApplicationsByUserAsync(int userId, int? currentUserId, CancellationToken ct = default);
  Task<TicketDto> SubmitDeliverableAsync(
      int ticketId,
      int currentUserId,
      SubmitDeliverableRequest request,
      CancellationToken ct = default);

  Task<TicketDto> UnassignTicketAsync(
      int ticketId,
      int currentUserId,
      UnassignTicketRequest? request = null,
      CancellationToken ct = default);

  Task<TicketDto> SubmitFeedbackAsync(
    int ticketId,
    int currentUserId,
    SubmitTicketFeedbackRequest request,
    CancellationToken ct = default);
}

public class TicketService(
    EnthCollabDbContext context,
    IHubContext<CollabHub> hubContext) : ITicketService
{


  public async Task<TicketDto?> GetTicketAsync(int id, CancellationToken ct = default)
  {
    var ticket = await context.Tickets
        .AsNoTracking()
        .Include(t => t.Tags)
        .Include(t => t.AssignedUser)
        .Include(t => t.Project)
        .Include(t => t.Applications)
            .ThenInclude(a => a.ApplicantUser)
        .FirstOrDefaultAsync(t => t.Id == id, ct);

    if (ticket is null)
    {
      return null;
    }

    return new TicketDto
    {
      Id = ticket.Id,
      Name = ticket.Name,
      Status = ticket.Status,
      Difficulty = ticket.Difficulty,
      Description = ticket.Description,
      ProjectId = ticket.ProjectId,
      ProjectOwnerId = ticket.Project.CreatedByUserId,
      AssignedUserId = ticket.AssignedUserId,
      AssignedUser = ticket.AssignedUser is null
            ? null
            : new TicketUserSummaryDto(ticket.AssignedUser.Id, ticket.AssignedUser.Username),
      DeliverableUrl = ticket.DeliverableUrl,
      DeliverableNote = ticket.DeliverableNote,
      OwnerFeedback = ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList(),
      Applications = ticket.Applications
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new TicketApplicationDto(
                a.Id,
                a.TicketId,
                a.ApplicantUserId,
                new TicketUserSummaryDto(a.ApplicantUser.Id, a.ApplicantUser.Username),
                a.Message,
                a.Status,
                a.DecisionNote,
                a.CreatedAt,
                a.ReviewedAt))
            .ToList()
    };
  }
  public async Task<TicketDto> SubmitDeliverableAsync(
     int ticketId,
     int currentUserId,
     SubmitDeliverableRequest request,
     CancellationToken ct = default)
  {
    var note = request.DeliverableNote?.Trim();
    if (string.IsNullOrWhiteSpace(note))
      throw new ArgumentException("Deliverable note is required.", nameof(request.DeliverableNote));

    if (note.Length > TicketConstants.MaxDeliverableNoteLength)
      throw new ArgumentException(
          $"Deliverable note cannot exceed {TicketConstants.MaxDeliverableNoteLength} characters.",
          nameof(request.DeliverableNote));

    var ticket = await context.Tickets
        .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");

    if (ticket.AssignedUserId != currentUserId)
      throw new UnauthorizedAccessException("Only the assigned user can submit a deliverable.");

    if (ticket.Status != TicketStatus.Taken && ticket.Status != TicketStatus.InReview)
      throw new InvalidOperationException("Deliverables can only be submitted for Taken or InReview tickets.");

    var url = string.IsNullOrWhiteSpace(request.DeliverableUrl)
        ? null
        : request.DeliverableUrl.Trim();

    ticket.DeliverableUrl = url;
    ticket.DeliverableNote = note;
    ticket.Status = TicketStatus.InReview;

    await context.SaveChangesAsync(ct);

    return await GetTicketAsync(ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");
  }

  public async Task<List<object>> GetMyTicketsAsync(int currentUserId, CancellationToken ct = default)
  {
    return await context.Tickets
        .AsNoTracking()
        .Include(t => t.Project)
        .Where(t => t.Project.CreatedByUserId == currentUserId)
        .OrderByDescending(t => t.Id)
        .Select(t => (object)new
        {
          t.Id,
          t.Name,
          t.Status,
          t.Difficulty,
          t.ProjectId,
          ProjectName = t.Project.Name,
          t.AssignedUserId
        })
        .ToListAsync(ct);
  }

  public async Task<List<object>> GetTicketsByOwnerAsync(int ownerUserId, int? currentUserId, CancellationToken ct = default)
  {
    return await context.Tickets
        .AsNoTracking()
        .Include(t => t.Project)
        .Where(t => t.Project.CreatedByUserId == ownerUserId &&
                    (t.Project.Visibility == ProjectVisibility.Public ||
                     t.Project.CreatedByUserId == currentUserId))
        .OrderByDescending(t => t.Id)
        .Select(t => (object)new
        {
          t.Id,
          t.Name,
          t.Status,
          t.Difficulty,
          t.ProjectId,
          ProjectName = t.Project.Name,
          t.AssignedUserId
        })
        .ToListAsync(ct);
  }

  public async Task<object> CreateTicketAsync(int currentUserId, CreateTicketDto dto, CancellationToken ct = default)
  {
    var project = await context.Projects
        .FirstOrDefaultAsync(p => p.Id == dto.ProjectId, ct);

    if (project is null)
    {
      throw new KeyNotFoundException($"Project {dto.ProjectId} not found.");
    }

    if (project.CreatedByUserId != currentUserId)
    {
      throw new UnauthorizedAccessException("Only the project owner can create tickets.");
    }

    var selectedTags = await context.Tags
        .Where(t => dto.TagIds.Contains(t.Id))
        .ToListAsync(ct);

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
    await context.SaveChangesAsync(ct);

    return new
    {
      ticket.Id,
      ticket.Name,
      ticket.Status,
      ticket.Difficulty,
      ticket.Description,
      ticket.ProjectId,
      ProjectOwnerId = project.CreatedByUserId,
      ticket.AssignedUserId,
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList()
    };
  }

  public async Task<object?> UpdateTicketAsync(
      int id,
      int currentUserId,
      UpdateTicketDto dto,
      CancellationToken ct = default)
  {
    var ticket = await context.Tickets
        .Include(t => t.Tags)
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id, ct);

    if (ticket is null)
    {
      return null;
    }

    if (ticket.Project.CreatedByUserId != currentUserId && ticket.AssignedUserId != currentUserId)
    {
      throw new UnauthorizedAccessException("You are not allowed to update this ticket.");
    }

    var selectedTags = await context.Tags
        .Where(t => dto.TagIds.Contains(t.Id))
        .ToListAsync(ct);

    ticket.Name = dto.Name.Trim();
    ticket.Status = dto.Status;
    ticket.Difficulty = dto.Difficulty;
    ticket.Description = dto.Description;
    ticket.AssignedUserId = dto.AssignedUserId;
    ticket.DeliverableUrl = dto.DeliverableUrl;
    ticket.DeliverableNote = dto.DeliverableNote;
    ticket.OwnerFeedback = dto.OwnerFeedback;
    ticket.Tags = selectedTags;

    await context.SaveChangesAsync(ct);

    return new
    {
      ticket.Id,
      ticket.Name,
      ticket.Status,
      ticket.Difficulty,
      ticket.Description,
      ticket.ProjectId,
      ProjectOwnerId = ticket.Project.CreatedByUserId,
      ticket.AssignedUserId,
      ticket.DeliverableUrl,
      ticket.DeliverableNote,
      ticket.OwnerFeedback,
      Tags = ticket.Tags.Select(tag => tag.Name).ToList()
    };
  }

  public async Task<bool> DeleteTicketAsync(int id, int currentUserId, CancellationToken ct = default)
  {
    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == id, ct);

    if (ticket is null)
    {
      return false;
    }

    if (ticket.Project.CreatedByUserId != currentUserId)
    {
      throw new UnauthorizedAccessException("Only the project owner can delete this ticket.");
    }

    context.Tickets.Remove(ticket);
    await context.SaveChangesAsync(ct);
    return true;
  }

  public async Task<object> ApplyForTicketAsync(
      int ticketId,
      int userId,
      string? rawMessage,
      CancellationToken ct = default)
  {
    var message = rawMessage?.Trim();

    if (string.IsNullOrWhiteSpace(message))
    {
      throw new ArgumentException("Application message is required.");
    }

    if (message.Length > TicketConstants.MaxApplicationMessageLength)
    {
      throw new ArgumentException(
          $"Application message must be less than {TicketConstants.MaxApplicationMessageLength} characters.");
    }

    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == ticketId, ct);

    if (ticket is null)
    {
      throw new KeyNotFoundException("Ticket not found.");
    }

    if (ticket.Project.CreatedByUserId == userId)
    {
      throw new InvalidOperationException("You cannot apply to your own project's ticket.");
    }

    if (ticket.Status != TicketStatus.Open)
    {
      throw new InvalidOperationException("This ticket is no longer open for applications.");
    }

    var alreadyApplied = await context.TicketApplications
        .AnyAsync(a => a.TicketId == ticketId && a.ApplicantUserId == userId, ct);

    if (alreadyApplied)
    {
      throw new ConflictException("You have already applied to this ticket.");
    }

    var application = new TicketApplication
    {
      TicketId = ticketId,
      ApplicantUserId = userId,
      Message = message,
      Status = ApplicationStatus.Pending,
      CreatedAt = DateTime.UtcNow
    };

    context.TicketApplications.Add(application);
    await context.SaveChangesAsync(ct);

    var applicant = await context.Users.AsNoTracking().FirstAsync(u => u.Id == userId, ct);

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
        .SendAsync("ApplicationStatusUpdated", payload, ct);

    return payload;
  }

  public async Task<object> ReviewApplicationAsync(
      int applicationId,
      int userId,
      ApplicationStatus status,
      string? decisionNote,
      CancellationToken ct = default)
  {
    var application = await context.TicketApplications
        .Include(a => a.Ticket)
            .ThenInclude(t => t.Project)
        .Include(a => a.ApplicantUser)
        .FirstOrDefaultAsync(a => a.Id == applicationId, ct);

    if (application is null)
    {
      throw new KeyNotFoundException("Application not found.");
    }

    if (application.Ticket.Project.CreatedByUserId != userId)
    {
      throw new UnauthorizedAccessException("Only the project owner can review applications.");
    }

    application.Status = status;
    application.DecisionNote = decisionNote?.Trim();
    application.ReviewedAt = DateTime.UtcNow;

    if (status == ApplicationStatus.Accepted)
    {
      application.Ticket.AssignedUserId = application.ApplicantUserId;
      application.Ticket.Status = TicketStatus.Taken;
    }

    await context.SaveChangesAsync(ct);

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
        .SendAsync("ApplicationStatusUpdated", payload, ct);

    await hubContext.Clients
        .Group($"user_{application.ApplicantUserId}")
        .SendAsync("ApplicationStatusUpdated", payload, ct);

    return payload;
  }

  public async Task<List<object>> GetApplicationsByUserAsync(
      int userId,
      int? currentUserId,
      CancellationToken ct = default)
  {
    return await context.TicketApplications
        .AsNoTracking()
        .Include(a => a.Ticket)
            .ThenInclude(t => t.Project)
        .Where(a => a.ApplicantUserId == userId &&
                    (a.Ticket.Project.Visibility == ProjectVisibility.Public ||
                     a.Ticket.Project.CreatedByUserId == currentUserId ||
                     a.ApplicantUserId == currentUserId))
        .OrderByDescending(a => a.CreatedAt)
        .Select(a => (object)new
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
        .ToListAsync(ct);
  }


  public async Task<TicketDto> UnassignTicketAsync(
     int ticketId,
     int currentUserId,
     UnassignTicketRequest? request = null,
     CancellationToken ct = default)
  {
    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");

    var isOwner = ticket.Project.CreatedByUserId == currentUserId;
    var isAssignee = ticket.AssignedUserId.HasValue && ticket.AssignedUserId.Value == currentUserId;

    if (!isOwner && !isAssignee)
      throw new UnauthorizedAccessException("Only the assigned user or the project owner can unassign this ticket.");

    if (ticket.Status == TicketStatus.Done)
      throw new InvalidOperationException("Cannot unassign a ticket that is already Done.");

    var previousAssigneeId = ticket.AssignedUserId;
    var actorRole = isOwner ? "Owner" : "Assignee";
    var reason = string.IsNullOrWhiteSpace(request?.Reason) ? null : request.Reason.Trim();

    ticket.AssignedUserId = null;
    ticket.Status = TicketStatus.Open;
    ticket.DeliverableUrl = null;
    ticket.DeliverableNote = null;

    await context.SaveChangesAsync(ct);

    var payload = new
    {
      ticketId = ticket.Id,
      projectId = ticket.ProjectId,
      status = ticket.Status.ToString(),
      assignedUserId = (int?)null,
      previousAssigneeId,
      actorUserId = currentUserId,
      actorRole,
      reason
    };

    await hubContext.Clients
        .Group($"project_{ticket.ProjectId}")
        .SendAsync("TicketUnassigned", payload, ct);

    if (previousAssigneeId.HasValue)
    {
      await hubContext.Clients
          .Group($"user_{previousAssigneeId.Value}")
          .SendAsync("TicketUnassigned", payload, ct);
    }

    return await GetTicketAsync(ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");
  }

  public async Task<TicketDto> SubmitFeedbackAsync(
    int ticketId,
    int currentUserId,
    SubmitTicketFeedbackRequest request,
    CancellationToken ct = default)
  {
    var feedback = request.OwnerFeedback?.Trim();
    if (string.IsNullOrWhiteSpace(feedback))
      throw new ArgumentException("Owner feedback is required.", nameof(request.OwnerFeedback));

    if (feedback.Length > TicketConstants.MaxOwnerFeedbackLength)
      throw new ArgumentException(
          $"Owner feedback cannot exceed {TicketConstants.MaxOwnerFeedbackLength} characters.",
          nameof(request.OwnerFeedback));

    if (request.TargetStatus != TicketStatus.Done && request.TargetStatus != TicketStatus.Taken)
      throw new ArgumentException("Feedback can only set ticket status to Done or Taken.", nameof(request.TargetStatus));

    var ticket = await context.Tickets
        .Include(t => t.Project)
        .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");

    if (ticket.Project.CreatedByUserId != currentUserId)
      throw new UnauthorizedAccessException("Only the project owner can write feedback.");

    if (ticket.Status != TicketStatus.InReview)
      throw new InvalidOperationException("Feedback can only be submitted when the ticket is InReview.");

    ticket.OwnerFeedback = feedback;
    ticket.Status = request.TargetStatus;

    await context.SaveChangesAsync(ct);

    return await GetTicketAsync(ticketId, ct)
        ?? throw new KeyNotFoundException($"Ticket {ticketId} not found.");
  }
}
