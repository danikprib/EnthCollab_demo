using EnthCollab.Api.Extensions;
using EnthCollab.Api.Hubs;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public sealed class ChatsController(
    EnthCollabDbContext context,
    IHubContext<CollabHub> hubContext) : ControllerBase
{
  private const int MaxChatsPerUser = 50;
  private const int MaxMessagesPerChat = 500;
  private const int MaxMessageLength = 1000;

  public sealed record CreateChatRequest(int TargetUserId);
  public sealed record SendMessageRequest(string Content);

  [HttpGet]
  public async Task<ActionResult<IEnumerable<object>>> GetMyChats()
  {
    var userId = User.GetUserId();

    var chats = await context.Chats
        .AsNoTracking()
        .Include(c => c.User1)
        .Include(c => c.User2)
        .Where(c =>
            (c.User1Id == userId && !c.IsDeletedByUser1) ||
            (c.User2Id == userId && !c.IsDeletedByUser2))
        .OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt)
        .ToListAsync();

    var chatIds = chats.Select(c => c.Id).ToList();
    var latestMessages = await context.ChatMessages
        .AsNoTracking()
        .Where(m => chatIds.Contains(m.ChatId))
        .OrderByDescending(m => m.SentAt)
        .ToListAsync();

    var lastByChatId = latestMessages
        .GroupBy(m => m.ChatId)
        .ToDictionary(g => g.Key, g => g.First());

    var result = chats.Select(c =>
    {
      var other = c.User1Id == userId ? c.User2 : c.User1;
      lastByChatId.TryGetValue(c.Id, out var lastMsg);

      return new
      {
        c.Id,
        OtherUser = new { other.Id, other.Username },
        LastMessage = lastMsg?.Content,
        LastMessageAt = lastMsg?.SentAt ?? c.CreatedAt
      };
    });

    return Ok(result);
  }

  [HttpPost]
  public async Task<ActionResult<object>> StartChat([FromBody] CreateChatRequest request)
  {
    var userId = User.GetUserId();
    if (request.TargetUserId == userId)
    {
      return BadRequest(new { message = "You cannot start a chat with yourself." });
    }

    var targetUser = await context.Users
        .AsNoTracking()
        .FirstOrDefaultAsync(u => u.Id == request.TargetUserId);
    if (targetUser == null)
    {
      return NotFound(new { message = "Target user not found." });
    }

    var existing = await context.Chats
        .Include(c => c.User1)
        .Include(c => c.User2)
        .FirstOrDefaultAsync(c =>
            (c.User1Id == userId && c.User2Id == request.TargetUserId) ||
            (c.User1Id == request.TargetUserId && c.User2Id == userId));

    if (existing != null)
    {
      var wasDeletedForCurrent =
          (existing.User1Id == userId && existing.IsDeletedByUser1) ||
          (existing.User2Id == userId && existing.IsDeletedByUser2);

      if (wasDeletedForCurrent)
      {
        var activeCount = await context.Chats.CountAsync(c =>
            (c.User1Id == userId && !c.IsDeletedByUser1) ||
            (c.User2Id == userId && !c.IsDeletedByUser2));

        if (activeCount >= MaxChatsPerUser)
        {
          return BadRequest(new { message = $"Maximum active chat limit ({MaxChatsPerUser}) reached." });
        }

        if (existing.User1Id == userId) existing.IsDeletedByUser1 = false;
        if (existing.User2Id == userId) existing.IsDeletedByUser2 = false;
        await context.SaveChangesAsync();
      }

      var other = existing.User1Id == userId ? existing.User2 : existing.User1;
      return Ok(new { existing.Id, OtherUser = new { other.Id, other.Username } });
    }

    var activeChatCount = await context.Chats.CountAsync(c =>
        (c.User1Id == userId && !c.IsDeletedByUser1) ||
        (c.User2Id == userId && !c.IsDeletedByUser2));

    if (activeChatCount >= MaxChatsPerUser)
    {
      return BadRequest(new { message = $"Maximum active chat limit ({MaxChatsPerUser}) reached." });
    }

    var chat = new Chat
    {
      User1Id = userId,
      User2Id = request.TargetUserId,
      CreatedAt = DateTime.UtcNow
    };

    context.Chats.Add(chat);
    await context.SaveChangesAsync();

    return CreatedAtAction(nameof(GetChat), new { id = chat.Id }, new
    {
      chat.Id,
      OtherUser = new { targetUser.Id, targetUser.Username }
    });
  }

  [HttpGet("{id:int}")]
  public async Task<ActionResult<object>> GetChat(int id)
  {
    var userId = User.GetUserId();

    var chat = await context.Chats
        .AsNoTracking()
        .Include(c => c.User1)
        .Include(c => c.User2)
        .FirstOrDefaultAsync(c => c.Id == id);

    if (chat == null)
    {
      return NotFound();
    }

    var isParticipant = chat.User1Id == userId || chat.User2Id == userId;
    if (!isParticipant)
    {
      return Forbid();
    }

    var other = chat.User1Id == userId ? chat.User2 : chat.User1;

    var messages = await context.ChatMessages
        .AsNoTracking()
        .Include(m => m.SenderUser)
        .Where(m => m.ChatId == id)
        .OrderByDescending(m => m.SentAt)
        .Take(MaxMessagesPerChat)
        .OrderBy(m => m.SentAt)
        .Select(m => new
        {
          m.Id,
          m.ChatId,
          m.SenderUserId,
          SenderUsername = m.SenderUser.Username,
          m.Content,
          m.SentAt
        })
        .ToListAsync();

    return Ok(new
    {
      chat.Id,
      OtherUser = new { other.Id, other.Username },
      Messages = messages
    });
  }

  [HttpPost("{id:int}/messages")]
  public async Task<ActionResult<object>> SendMessage(int id, [FromBody] SendMessageRequest request)
  {
    var userId = User.GetUserId();
    var content = request.Content?.Trim();

    if (string.IsNullOrWhiteSpace(content))
    {
      return BadRequest(new { message = "Message content cannot be empty." });
    }

    if (content.Length > MaxMessageLength)
    {
      return BadRequest(new { message = $"Message cannot exceed {MaxMessageLength} characters." });
    }

    var chat = await context.Chats.FirstOrDefaultAsync(c => c.Id == id);
    if (chat == null)
    {
      return NotFound();
    }

    if (chat.User1Id != userId && chat.User2Id != userId)
    {
      return Forbid();
    }

    var messageCount = await context.ChatMessages.CountAsync(m => m.ChatId == id);
    if (messageCount >= MaxMessagesPerChat)
    {
      return BadRequest(new { message = $"This chat has reached the {MaxMessagesPerChat}-message limit." });
    }

    var sender = await context.Users.AsNoTracking().FirstAsync(u => u.Id == userId);

    var message = new ChatMessage
    {
      ChatId = id,
      SenderUserId = userId,
      Content = content,
      SentAt = DateTime.UtcNow
    };

    chat.LastMessageAt = message.SentAt;

    context.ChatMessages.Add(message);
    await context.SaveChangesAsync();

    var messageDto = new
    {
      message.Id,
      message.ChatId,
      message.SenderUserId,
      SenderUsername = sender.Username,
      message.Content,
      message.SentAt
    };

    await hubContext.Clients.Group($"chat_{id}").SendAsync("ReceiveMessage", messageDto);
    await hubContext.Clients.Group($"user_{chat.User1Id}").SendAsync("ChatListUpdated", new { chatId = id });
    await hubContext.Clients.Group($"user_{chat.User2Id}").SendAsync("ChatListUpdated", new { chatId = id });

    return Ok(messageDto);
  }

  [HttpDelete("{id:int}")]
  public async Task<IActionResult> DeleteChat(int id)
  {
    var userId = User.GetUserId();
    var chat = await context.Chats.FirstOrDefaultAsync(c => c.Id == id);
    if (chat == null)
    {
      return NotFound();
    }

    if (chat.User1Id == userId)
    {
      chat.IsDeletedByUser1 = true;
    }
    else if (chat.User2Id == userId)
    {
      chat.IsDeletedByUser2 = true;
    }
    else
    {
      return Forbid();
    }

    if (chat.IsDeletedByUser1 && chat.IsDeletedByUser2)
    {
      context.Chats.Remove(chat);
    }

    await context.SaveChangesAsync();
    return NoContent();
  }
}
