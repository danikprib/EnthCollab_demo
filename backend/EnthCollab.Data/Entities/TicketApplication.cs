using System.ComponentModel.DataAnnotations;
using EnthCollab.Data.Constants;

namespace EnthCollab.Data.Entities;

public sealed class TicketApplication
{
    public int Id { get; set; }

    public int TicketId { get; set; }
    public Ticket Ticket { get; set; } = null!;

    public int ApplicantUserId { get; set; }
    public User ApplicantUser { get; set; } = null!;

    [Required]
    [MaxLength(TicketConstants.MaxApplicationMessageLength, ErrorMessage = "Application message must be less than 1000 characters")]
    public string Message { get; set; } = string.Empty;

    public ApplicationStatus Status { get; set; } = ApplicationStatus.Pending;

    [MaxLength(TicketConstants.MaxDecisionNoteLength, ErrorMessage = "Decision note must be less than 1000 characters")]
    public string? DecisionNote { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedAt { get; set; }
}
