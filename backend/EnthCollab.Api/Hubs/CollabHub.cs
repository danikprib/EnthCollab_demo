using EnthCollab.Api.Extensions;
using EnthCollab.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Api.Hubs;

[Authorize]
public sealed class CollabHub(EnthCollabDbContext context) : Hub
{
  public override async Task OnConnectedAsync()
  {
    var userId = Context.User?.GetUserId();
    if (userId.HasValue)
    {
      await Groups.AddToGroupAsync(Context.ConnectionId, $"user_{userId.Value}");
    }
    await base.OnConnectedAsync();
  }

  public async Task JoinChat(int chatId)
  {
    var userId = Context.User?.GetUserId();
    if (!userId.HasValue) return;

    var isMember = await context.Chats
        .AsNoTracking()
        .AnyAsync(c => c.Id == chatId && (c.User1Id == userId.Value || c.User2Id == userId.Value));

    if (isMember)
    {
      await Groups.AddToGroupAsync(Context.ConnectionId, $"chat_{chatId}");
    }
  }

  public async Task LeaveChat(int chatId)
  {
    await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"chat_{chatId}");
  }

  public async Task JoinProject(int projectId)
  {
    await Groups.AddToGroupAsync(Context.ConnectionId, $"project_{projectId}");
  }

  public async Task LeaveProject(int projectId)
  {
    await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"project_{projectId}");
  }
}
