using EnthCollab.Data.Constants;
using EnthCollab.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Data;

public class EnthCollabDbContext : DbContext
{
  public EnthCollabDbContext(DbContextOptions<EnthCollabDbContext> options) : base(options) { }

  public DbSet<Project> Projects => Set<Project>();
  public DbSet<Ticket> Tickets => Set<Ticket>();
  public DbSet<TicketApplication> TicketApplications => Set<TicketApplication>();
  public DbSet<User> Users => Set<User>();
  public DbSet<Tag> Tags => Set<Tag>();
  public DbSet<ProjectLike> ProjectLikes => Set<ProjectLike>();
  public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
  public DbSet<AgentConversation> AgentConversations => Set<AgentConversation>();
  public DbSet<AgentMessage> AgentMessages => Set<AgentMessage>();
  public DbSet<Chat> Chats => Set<Chat>();
  public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();

  protected override void OnModelCreating(ModelBuilder modelBuilder)
  {
    base.OnModelCreating(modelBuilder);

    modelBuilder.Entity<Chat>(entity =>
    {
      entity.HasIndex(c => new { c.User1Id, c.User2Id });
      entity.HasIndex(c => c.LastMessageAt);

      entity.HasOne(c => c.User1)
            .WithMany()
            .HasForeignKey(c => c.User1Id)
            .OnDelete(DeleteBehavior.Restrict);

      entity.HasOne(c => c.User2)
            .WithMany()
            .HasForeignKey(c => c.User2Id)
            .OnDelete(DeleteBehavior.Restrict);
    });

    modelBuilder.Entity<ChatMessage>(entity =>
    {
      entity.Property(m => m.Content)
            .IsRequired()
            .HasMaxLength(1000);

      entity.HasIndex(m => new { m.ChatId, m.SentAt });

      entity.HasOne(m => m.Chat)
            .WithMany(c => c.Messages)
            .HasForeignKey(m => m.ChatId)
            .OnDelete(DeleteBehavior.Cascade);

      entity.HasOne(m => m.SenderUser)
            .WithMany()
            .HasForeignKey(m => m.SenderUserId)
            .OnDelete(DeleteBehavior.Restrict);
    });

    modelBuilder.Entity<User>(e =>
    {
      e.HasIndex(u => u.Email).IsUnique();
      e.HasIndex(u => u.Username).IsUnique();
      e.Property(u => u.Role).HasDefaultValue(UserRoles.User);
      e.ToTable(t => t.HasCheckConstraint("CK_User_Role", "\"Role\" IN ('User','Admin')"));
    });

    modelBuilder.Entity<Tag>(e =>
    {
      e.Property(t => t.Name).IsRequired().HasMaxLength(TagConstants.MaxNameLength);
      e.HasIndex(t => t.Name).IsUnique();
    });

    modelBuilder.Entity<ProjectLike>(e =>
    {
      e.HasKey(l => new { l.UserId, l.ProjectId });
      e.HasOne(l => l.User).WithMany(u => u.Likes).HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
      e.HasOne(l => l.Project).WithMany(p => p.Likes).HasForeignKey(l => l.ProjectId).OnDelete(DeleteBehavior.Cascade);
    });

    modelBuilder.Entity<RefreshToken>(e =>
    {
      e.HasIndex(r => r.TokenHash).IsUnique();
      e.HasOne(r => r.User).WithMany(u => u.RefreshTokens).HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
    });

    modelBuilder.Entity<Project>(entity =>
    {
      entity.Property(p => p.Status).HasConversion<string>();
      entity.Property(p => p.Visibility).HasConversion<string>();

      entity.ToTable(t =>
      {
        t.HasCheckConstraint("CK_Project_Status",
            "\"Status\" IN ('WIP','Finished','Cancelled','Frozen')");
        t.HasCheckConstraint("CK_Project_Visibility",
            "\"Visibility\" IN ('Public','Private')");
      });

      entity.HasOne<User>(p => p.CreatedByUser)
            .WithMany()
            .HasForeignKey(p => p.CreatedByUserId)
            .OnDelete(DeleteBehavior.Cascade);
    });

    modelBuilder.Entity<Ticket>(entity =>
    {
      entity.Property(t => t.Status).HasConversion<string>();
      entity.Property(t => t.Difficulty).HasConversion<string>();

      entity.Property(t => t.DeliverableUrl)
            .HasMaxLength(TicketConstants.MaxDeliverableUrlLength);
      entity.Property(t => t.DeliverableNote)
            .HasMaxLength(TicketConstants.MaxDeliverableNoteLength);
      entity.Property(t => t.OwnerFeedback)
            .HasMaxLength(TicketConstants.MaxOwnerFeedbackLength);

      entity.ToTable(t =>
      {
        t.HasCheckConstraint("CK_Ticket_Status",
            "\"Status\" IN ('Open','Taken','InReview','Done')");
        t.HasCheckConstraint("CK_Ticket_Difficulty",
            "\"Difficulty\" IN ('Easy','Medium','Hard','Advanced')");
      });

      entity.HasOne(t => t.Project)
            .WithMany(p => p.Tickets)
            .HasForeignKey(t => t.ProjectId)
            .OnDelete(DeleteBehavior.Cascade);

      entity.HasOne(t => t.AssignedUser)
            .WithMany()
            .HasForeignKey(t => t.AssignedUserId)
            .OnDelete(DeleteBehavior.SetNull);
    });

    modelBuilder.Entity<TicketApplication>(entity =>
    {
      entity.Property(a => a.Status).HasConversion<string>();
      entity.Property(a => a.Message)
            .IsRequired()
            .HasMaxLength(TicketConstants.MaxApplicationMessageLength);
      entity.Property(a => a.DecisionNote)
            .HasMaxLength(TicketConstants.MaxDecisionNoteLength);

      entity.HasIndex(a => new { a.TicketId, a.ApplicantUserId }).IsUnique();
      entity.HasIndex(a => a.TicketId);
      entity.HasIndex(a => a.ApplicantUserId);

      entity.ToTable(t =>
      {
        t.HasCheckConstraint("CK_TicketApplication_Status",
            "\"Status\" IN ('Pending','Accepted','Rejected')");
      });

      entity.HasOne(a => a.Ticket)
            .WithMany(t => t.Applications)
            .HasForeignKey(a => a.TicketId)
            .OnDelete(DeleteBehavior.Cascade);

      entity.HasOne(a => a.ApplicantUser)
            .WithMany()
            .HasForeignKey(a => a.ApplicantUserId)
            .OnDelete(DeleteBehavior.Cascade);
    });

    modelBuilder.Entity<AgentConversation>(e =>
    {
      e.HasIndex(c => c.UserId).IsUnique();
      e.HasOne(c => c.User)
       .WithMany()
       .HasForeignKey(c => c.UserId)
       .OnDelete(DeleteBehavior.Cascade);
    });

    modelBuilder.Entity<AgentMessage>(e =>
    {
      e.HasIndex(m => m.ConversationId);
      e.ToTable(t => t.HasCheckConstraint("CK_AgentMessage_Role", "\"Role\" IN ('User','Agent')"));

      e.HasOne(m => m.Conversation)
       .WithMany(c => c.Messages)
       .HasForeignKey(m => m.ConversationId)
       .OnDelete(DeleteBehavior.Cascade);
    });
  }
}
