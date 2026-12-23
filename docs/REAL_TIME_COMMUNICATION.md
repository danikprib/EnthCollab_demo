# Real-Time Communication with SignalR

## 1. Overview

EnthCollab uses ASP.NET Core SignalR to provide real-time communication between connected users.

The current implementation uses SignalR primarily for one-to-one chat messaging. Messages are persisted through the REST API and then broadcast to connected participants.

SignalR complements the HTTP API: HTTP requests handle operations that require server-side validation and database persistence, while SignalR distributes events to connected clients.

## 2. Technology stack

| Technology | Purpose |
|---|---|
| ASP.NET Core SignalR | Server-side real-time communication |
| `@microsoft/signalr` | Angular SignalR client library |
| ASP.NET Core Web API | Chat operations and message persistence |
| Entity Framework Core | Database persistence |
| JWT Bearer authentication | Authenticated hub connections |

## 3. Hub endpoint

The backend registers SignalR and maps the collaboration hub to:

```text
/hubs/collab
```

The hub is implemented in:

```text
backend/EnthCollab.Api/Hubs/CollabHub.cs
```

The hub uses the `[Authorize]` attribute, requiring an authenticated connection.

The backend's JWT Bearer configuration supports receiving an access token through the `access_token` query parameter for this hub endpoint.

## 4. SignalR groups

The hub organises connected clients into groups.

### User groups

When a client connects, the hub retrieves the authenticated user's ID and adds the connection to:

```text
user_{userId}
```

This allows the backend to send notifications to all active connections belonging to a particular user.

### Chat groups

A client can request to join a chat group through:

```csharp
JoinChat(int chatId)
```

Before adding the connection, the hub checks whether the authenticated user is one of the chat participants.

The group name is:

```text
chat_{chatId}
```

A connection can leave the group through:

```csharp
LeaveChat(int chatId)
```

### Project groups

The hub also provides:

```csharp
JoinProject(int projectId)
LeaveProject(int projectId)
```

These methods add and remove connections from:

```text
project_{projectId}
```

The supplied implementation does not show a membership or visibility check in `JoinProject`. Project-group membership should therefore not be treated as an authorisation boundary without additional server-side checks.

## 5. Chat message flow

The chat implementation separates message persistence from real-time delivery.

The message flow is:

1. A user opens a conversation in the Angular application.
2. The frontend retrieves the conversation and its existing messages through the REST API.
3. The frontend joins the corresponding SignalR chat group.
4. The user submits a new message.
5. The frontend sends an HTTP POST request to the chat API.
6. The backend validates the operation and persists the message.
7. The backend updates the conversation's last-message timestamp.
8. The backend broadcasts the saved message to the chat group.
9. The backend notifies both participants that their chat lists may have changed.
10. Connected clients update their local interface when they receive the events.

This approach ensures that a real-time notification represents a message that has already been saved by the backend.

## 6. Server-side events

The chat controller uses `IHubContext<CollabHub>` to publish SignalR events.

### `ReceiveMessage`

The event is sent to:

```text
chat_{chatId}
```

It contains the saved message DTO.

Connected clients use this event to append the incoming message to the current conversation.

### `ChatListUpdated`

The event is sent to the user groups of both participants:

```text
user_{user1Id}
user_{user2Id}
```

The frontend uses this notification as a signal to reload the chat list and display updated conversation information.

## 7. Angular integration

The frontend includes the SignalR client package:

```text
@microsoft/signalr
```

The chat interface uses a shared service named:

```text
ChatSignalrService
```

The chat-list component:

- Loads the user's chats through HTTP.
- Initiates a SignalR connection.
- Subscribes to chat-list update notifications.
- Reloads the chat list when a notification is received.

The individual chat component:

- Loads chat details and existing messages through HTTP.
- Joins the corresponding chat group.
- Subscribes to the message event stream.
- Adds received messages to its local signal state.
- Leaves the chat group when navigating away or destroying the component.

The component also checks for duplicate message IDs before appending a message. This prevents a message received through SignalR and the HTTP response from appearing twice in the local message list.

## 8. Chat validation and limits

The chat controller enforces application-level restrictions.

| Restriction | Limit |
|---|---:|
| Active chats per user | 50 |
| Messages per chat | 500 |
| Message content length | 1,000 characters |

The backend checks that users are participants in a conversation before allowing protected chat operations.

The hub also verifies chat membership before allowing a connection to join a chat group.

## 9. Persistence and delivery responsibilities

SignalR is not used as the database.

The responsibilities are divided as follows:

| Responsibility | Mechanism |
|---|---|
| Retrieve chat history | REST API |
| Create a conversation | REST API |
| Persist a message | REST API and EF Core |
| Retrieve existing messages | REST API |
| Deliver a new message to connected clients | SignalR |
| Notify participants of chat-list changes | SignalR |

This design allows users to retrieve previous messages even if they were disconnected when the messages were sent.

## 10. Scope and limitations

The current implementation demonstrates real-time communication through private messaging.

Although the hub also contains project-group join and leave methods, the supplied code does not establish a separate real-time analytics dashboard or analytics event pipeline.

The feature should therefore be described as **real-time communication using SignalR**, rather than real-time analytics.

Potential improvements include:

- Verifying project access before allowing project-group membership.
- Adding and testing reconnection behavior.
- Adding automated tests for message delivery between two authenticated users.
- Handling stale connections and connection failures in the UI.
- Adding read receipts or typing indicators if required by the product scope.