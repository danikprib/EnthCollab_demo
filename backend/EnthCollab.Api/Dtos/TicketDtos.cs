using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;
using System.ComponentModel.DataAnnotations;

namespace EnthCollab.Api.Dtos;

public class CreateTicketDto
{
  [Required]
  public int ProjectId { get; set; }

  [Required]
  [MaxLength(TicketConstants.MaxTicketNameLength, ErrorMessage = "Ticket name must be less than 150 characters")]
  public string Name { get; set; } = string.Empty;

  public TicketStatus Status { get; set; } = TicketStatus.Open;
  public TicketDifficulty Difficulty { get; set; } = TicketDifficulty.Medium;

  [MaxLength(TicketConstants.MaxTicketDescriptionLength, ErrorMessage = "Ticket description must be less than 1000 characters")]
  public string Description { get; set; } = string.Empty;

  public int? AssignedUserId { get; set; }

  [MaxLength(TicketConstants.MaxDeliverableUrlLength, ErrorMessage = "Deliverable URL must be less than 500 characters")]
  public string? DeliverableUrl { get; set; }

  [MaxLength(TicketConstants.MaxDeliverableNoteLength, ErrorMessage = "Deliverable note must be less than 2000 characters")]
  public string? DeliverableNote { get; set; }

  [MaxLength(TicketConstants.MaxOwnerFeedbackLength, ErrorMessage = "Owner feedback must be less than 2000 characters")]
  public string? OwnerFeedback { get; set; }

  public List<int> TagIds { get; set; } = new();
}

public class UpdateTicketDto
{
  [Required]
  [MaxLength(TicketConstants.MaxTicketNameLength, ErrorMessage = "Ticket name must be less than 150 characters")]
  public string Name { get; set; } = string.Empty;

  public TicketStatus Status { get; set; } = TicketStatus.Open;
  public TicketDifficulty Difficulty { get; set; } = TicketDifficulty.Medium;

  [MaxLength(TicketConstants.MaxTicketDescriptionLength, ErrorMessage = "Ticket description must be less than 1000 characters")]
  public string Description { get; set; } = string.Empty;

  public int? AssignedUserId { get; set; }

  [MaxLength(TicketConstants.MaxDeliverableUrlLength, ErrorMessage = "Deliverable URL must be less than 500 characters")]
  public string? DeliverableUrl { get; set; }

  [MaxLength(TicketConstants.MaxDeliverableNoteLength, ErrorMessage = "Deliverable note must be less than 2000 characters")]
  public string? DeliverableNote { get; set; }

  [MaxLength(TicketConstants.MaxOwnerFeedbackLength, ErrorMessage = "Owner feedback must be less than 2000 characters")]
  public string? OwnerFeedback { get; set; }

  public List<int> TagIds { get; set; } = new();
}

public sealed record TicketUserSummaryDto(int Id, string Username);

public sealed record TicketApplicationDto(
    int Id,
    int TicketId,
    int ApplicantUserId,
    TicketUserSummaryDto ApplicantUser,
    string Message,
    ApplicationStatus Status,
    string? DecisionNote,
    DateTime CreatedAt,
    DateTime? ReviewedAt);

public sealed class TicketDto
{
  public int Id { get; set; }
  public string Name { get; set; } = string.Empty;
  public TicketStatus Status { get; set; }
  public TicketDifficulty Difficulty { get; set; }
  public string Description { get; set; } = string.Empty;
  public int ProjectId { get; set; }
  public int ProjectOwnerId { get; set; }
  public int? AssignedUserId { get; set; }
  public TicketUserSummaryDto? AssignedUser { get; set; }
  public string? DeliverableUrl { get; set; }
  public string? DeliverableNote { get; set; }
  public string? OwnerFeedback { get; set; }
  public List<string> Tags { get; set; } = new();
  public List<TicketApplicationDto> Applications { get; set; } = new();
}

public sealed class SubmitDeliverableRequest
{
  [MaxLength(TicketConstants.MaxDeliverableUrlLength)]
  public string? DeliverableUrl { get; set; }

  [Required]
  [MaxLength(TicketConstants.MaxDeliverableNoteLength)]
  public string DeliverableNote { get; set; } = string.Empty;
}


public sealed class UnassignTicketRequest
{
  [MaxLength(TicketConstants.MaxDecisionNoteLength)]
  public string? Reason { get; set; }
}

public sealed class SubmitTicketFeedbackRequest
{
  [Required]
  [MaxLength(TicketConstants.MaxOwnerFeedbackLength)]
  public string OwnerFeedback { get; set; } = string.Empty;

  [Required]
  public TicketStatus TargetStatus { get; set; }
}
