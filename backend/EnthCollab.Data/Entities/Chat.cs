namespace EnthCollab.Data.Entities;

public sealed class Chat
{
    public int Id { get; set; }

    public int User1Id { get; set; }
    public User User1 { get; set; } = null!;

    public int User2Id { get; set; }
    public User User2 { get; set; } = null!;

    public bool IsDeletedByUser1 { get; set; }
    public bool IsDeletedByUser2 { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastMessageAt { get; set; }

    public ICollection<ChatMessage> Messages { get; set; } = new List<ChatMessage>();
}
