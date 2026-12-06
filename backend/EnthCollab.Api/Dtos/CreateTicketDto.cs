using System.ComponentModel.DataAnnotations;
using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;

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
