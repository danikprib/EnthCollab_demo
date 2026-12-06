using System.ComponentModel.DataAnnotations;
using EnthCollab.Data.Constants;

namespace EnthCollab.Data.Entities;

public sealed class Ticket
{
    public int Id { get; set; }

    [Required]
    [MaxLength(TicketConstants.MaxTicketNameLength, ErrorMessage = "Ticket name must be less than 150 characters")]
    public string Name { get; set; } = string.Empty;

    public TicketStatus Status { get; set; }
    public TicketDifficulty Difficulty { get; set; }

    [MaxLength(TicketConstants.MaxTicketDescriptionLength, ErrorMessage = "Ticket description must be less than 1000 characters")]
    public string Description { get; set; } = string.Empty;

    public int? AssignedUserId { get; set; }
    public User? AssignedUser { get; set; }

    [MaxLength(TicketConstants.MaxDeliverableUrlLength, ErrorMessage = "Deliverable URL must be less than 500 characters")]
    public string? DeliverableUrl { get; set; }

    [MaxLength(TicketConstants.MaxDeliverableNoteLength, ErrorMessage = "Deliverable note must be less than 2000 characters")]
    public string? DeliverableNote { get; set; }

    [MaxLength(TicketConstants.MaxOwnerFeedbackLength, ErrorMessage = "Owner feedback must be less than 2000 characters")]
    public string? OwnerFeedback { get; set; }

    public ICollection<Tag> Tags { get; set; } = new List<Tag>();
    public ICollection<TicketApplication> Applications { get; set; } = new List<TicketApplication>();

    public int ProjectId { get; set; }
    public Project Project { get; set; } = null!;
}
