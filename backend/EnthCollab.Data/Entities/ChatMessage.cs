using System.ComponentModel.DataAnnotations;

namespace EnthCollab.Data.Entities;

public sealed class ChatMessage
{
  public int Id { get; set; }

  public int ChatId { get; set; }
  public Chat Chat { get; set; } = null!;

  public int SenderUserId { get; set; }
  public User SenderUser { get; set; } = null!;

  [Required]
  [MaxLength(1000)]
  public string Content { get; set; } = string.Empty;

  public DateTime SentAt { get; set; } = DateTime.UtcNow;
}
