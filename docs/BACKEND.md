# Backend Development

## 1. Overview

The EnthCollab backend is implemented using ASP.NET Core 10 and C#. It exposes REST API endpoints used by the Angular frontend and provides the application's business logic, authentication, persistence, real-time communication, and AI integration.

The backend uses Entity Framework Core to communicate with PostgreSQL through the Npgsql provider.

## 2. Technology stack

| Technology | Purpose |
|---|---|
| C# / .NET 10 | Backend programming platform |
| ASP.NET Core Web API | HTTP API and application hosting |
| Entity Framework Core 10 | Object-relational mapping and migrations |
| Npgsql | PostgreSQL database provider |
| JWT Bearer | API authentication |
| BCrypt.Net-Next | Password hashing |
| ASP.NET Core SignalR | Real-time communication |
| Google.GenAI | Gemini API integration |
| Swashbuckle / OpenAPI | API documentation |
| ASP.NET Core rate limiting | Request-rate control |

## 3. Solution structure

The backend is separated into two main projects:

```text
backend/
├── EnthCollab.Api/
│   ├── Controllers/
│   ├── Hubs/
│   ├── ...
│   └── EnthCollab.Api.csproj
└── EnthCollab.Data/
```

### EnthCollab.Api

The API project is responsible for:

- Configuring and hosting the ASP.NET Core application.
- Exposing REST controllers.
- Configuring authentication and authorisation.
- Registering application services.
- Configuring SignalR.
- Configuring request rate limiting.
- Integrating the AI assistant.
- Applying database migrations during application startup.

### EnthCollab.Data

The Data project contains the database-related implementation, including the Entity Framework Core context and migrations.

This separation keeps database persistence concerns distinct from the HTTP hosting layer.

## 4. Application configuration

The backend uses ASP.NET Core configuration providers.

Important settings include:

| Setting | Purpose |
|---|---|
| `ConnectionStrings:DefaultConnection` | PostgreSQL connection |
| `Jwt:Key` | JWT signing key |
| `Jwt:Issuer` | Expected token issuer |
| `Jwt:Audience` | Expected token audience |
| `AllowedOrigins` | Permitted frontend origins for CORS |
| `SeedUser:Email` | Optional initial E2E user email |
| `SeedUser:Password` | Optional initial E2E user password |
| `PORT` | Hosting port supplied by the deployment platform |

Sensitive configuration values should be supplied through environment variables, user secrets, or the hosting platform's secret configuration. They should not be committed to source control.

## 5. Authentication and authorisation

The API uses JWT Bearer authentication.

JWT validation checks:

- Token issuer.
- Token audience.
- Token lifetime.
- Token signing key.

Protected controllers and SignalR hubs use the `[Authorize]` attribute to require an authenticated user.

The authentication system also supports password hashing through BCrypt. Passwords are stored as hashes rather than plaintext values.

The SignalR hub obtains the authenticated user's ID from the current connection context.

For SignalR connections, the JWT Bearer authentication configuration also supports receiving an access token through the `access_token` query parameter for the `/hubs/collab` endpoint. This is relevant because browser-based WebSocket connections use a different token transport mechanism from ordinary HTTP requests.

## 6. REST API

The backend exposes controllers for application functionality.

The chat controller, for example, provides operations to:

- Retrieve a user's chats.
- Start a one-to-one conversation.
- Retrieve a conversation and its messages.
- Send a message.
- Delete a conversation from the user's active chat list.

Chat operations validate the authenticated user's relationship to the conversation.

The implementation enforces limits including:

- Up to 50 active chats per user.
- Up to 500 messages per chat.
- Up to 1,000 characters per message.

Messages are persisted using Entity Framework Core before real-time notifications are sent.

## 7. Data access and migrations

The API configures its database context using Npgsql and the `ConnectionStrings:DefaultConnection` configuration value.

Entity Framework Core provides:

- Mapping between C# entities and relational database tables.
- Query execution and change tracking.
- Relationship management.
- Schema migrations.

At application startup, the backend executes:

```csharp
await db.Database.MigrateAsync();
```

This applies pending migrations to the configured database.

Migrations should be maintained in source control so that the database schema can be reproduced across development, CI, and deployment environments.

## 8. Real-time communication

The backend registers SignalR and maps the collaboration hub at:

```text
/hubs/collab
```

The hub is authenticated and uses SignalR groups to organise connections.

The current implementation supports:

- User-specific groups.
- Chat-specific groups.
- Joining and leaving chat groups.
- Joining and leaving project groups.

The chat controller uses `IHubContext<CollabHub>` to publish events after successfully persisting messages.

The events include:

- `ReceiveMessage` — delivers a newly saved message to the chat group.
- `ChatListUpdated` — notifies both participants that their chat list may need refreshing.

See [Real-time Communication](REAL_TIME_COMMUNICATION.md) for further details.

## 9. AI assistant integration

The backend integrates with Google's Gemini API through the `Google.GenAI` package.

The application registers an agent service, a prompt-input guard, and a Gemini client through dependency injection.

The AI assistant is designed to provide project-planning recommendations within the EnthCollab domain.

Requests to the AI chat functionality are rate-limited to 15 requests per minute. The limiter uses the authenticated user's identifier when available and an IP-based key otherwise.

The AI assistant does not independently modify project records. Recommendations are returned to the frontend for the user to review.

See [AI Assistant](AI_ASSISTANT.md) for its scope and integration.

## 10. Middleware and cross-cutting concerns

The backend configures:

- Global exception handling using ASP.NET Core Problem Details.
- CORS using configured allowed origins.
- Authentication and authorisation middleware.
- Request rate limiting.
- Controller routing.
- SignalR endpoint routing.

Swagger and Swagger UI are enabled in the Development environment. HTTPS redirection is also configured for Development.

## 11. Containerisation

The repository contains one root Dockerfile for the backend.

It uses a multi-stage build:

1. A .NET 10 SDK image restores dependencies and publishes the API.
2. An ASP.NET 10 runtime image receives the published output and runs the application.

The final container exposes port 8080 by default and configures ASP.NET Core to listen on that port. When the deployment platform supplies `PORT`, the application uses that value.

## 12. Limitations and future improvements

Potential improvements include:

- Adding dedicated automated backend unit and integration tests.
- Expanding API validation and authorisation tests.
- Reviewing project-group access checks in the SignalR hub.
- Introducing structured logging and monitoring.
- Separating migration execution from application startup if deployment requirements make that preferable.
- Adding health-check endpoints and deployment health verification.

The supplied CI workflow does not currently execute a `dotnet test` command, so backend automated test execution should not be claimed as part of the existing pipeline.