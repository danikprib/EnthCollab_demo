# Database Design and Implementation

## 1. Overview

EnthCollab uses PostgreSQL as its relational database management system.

The database stores application data such as users, projects, tickets, tags, likes, authentication tokens, and chat information.

The backend accesses the database through Entity Framework Core 10 and the Npgsql PostgreSQL provider.

The database is designed as an OLTP (Online Transaction Processing) database. Its primary purpose is to support frequent application operations such as account management, project updates, ticket management, likes, and messaging.

## 2. Technology stack

| Technology | Purpose |
|---|---|
| PostgreSQL | Relational database management system |
| Entity Framework Core 10 | ORM and database migrations |
| Npgsql | PostgreSQL provider for EF Core |
| C# entities | Application-level data model |
| EF Core migrations | Version-controlled schema changes |

## 3. Main entities

The application data model includes the following principal entities.

### User

Represents an EnthCollab account.

Known attributes include:

- `Id` — primary key.
- `Username` — account username.
- `FirstName` and `LastName` — optional user details.
- `Email` — account email address.
- `PasswordHash` — stored password hash.
- `MemberSince` — account creation date.
- `Role` — application role, such as User or Admin.

A user can own projects, like projects, participate in chats, and have refresh tokens associated with their account.

### Project

Represents a project published on the platform.

Known attributes include:

- `Id` — primary key.
- `CreatedByUserId` — reference to the owner.
- `Name` — project name.
- `Status` — project lifecycle status.
- `Visibility` — public or private visibility.
- `Description` — project description.
- `Hazard` — project hazard or risk information.

Projects are associated with tags, tickets, and likes.

### Ticket

Represents a task or contribution opportunity within a project.

Known attributes include:

- `Id` — primary key.
- `Name` — ticket title.
- `Description` — task description.
- `Status` — ticket status.
- `Difficulty` — estimated difficulty.
- `ProjectId` — associated project.

Tickets can be associated with tags.

### Tag

Represents a reusable technical category used to classify projects and tickets.

Examples include:

- C#
- ASP.NET Core
- Angular
- PostgreSQL
- Embedded C
- ESP32
- Python
- Computer Vision
- PCB Design

Tags allow users to identify projects and tasks related to particular technologies or interests.

### ProjectLike

Represents a user's like on a project.

The relationship uses the user and project identifiers. The composite key prevents the same user from creating duplicate likes for the same project.

### RefreshToken

Represents a refresh-token record associated with a user.

The implementation stores a token hash rather than the original token value. The record includes creation, expiration, and revocation timestamps. Its active state is derived from these values.

### Chat and ChatMessage

The application also stores one-to-one conversations and their messages.

Chat records identify the two participants. Messages are associated with a chat and a sender. The chat controller updates the last-message timestamp and persists messages before broadcasting real-time events.

The exact table and column definitions should be taken from the current EF Core migrations and model snapshot.

## 4. Relationships

The known domain relationships include:

- A user can own multiple projects.
- A project belongs to its creating user.
- A project can contain multiple tickets.
- Projects and tags have a many-to-many relationship.
- Tickets and tags can have a many-to-many relationship.
- Users and projects have a many-to-many relationship through `ProjectLike`.
- A user can have multiple refresh-token records.
- A chat has two participating users.
- A chat can contain multiple messages.
- Each message belongs to one chat and has one sender.

Foreign keys maintain referential integrity between related records.

## 5. Enumerated values

The application uses enumerations for several domain states.

| Enumeration | Known values |
|---|---|
| `ProjectStatus` | `WIP`, `Finished`, `Cancelled`, `Frozen` |
| `ProjectVisibility` | `Public`, `Private` |
| `TicketStatus` | `Open`, `Taken`, `Done` |
| `TicketDifficulty` | `Easy`, `Medium`, `Hard`, `Advanced` |

These enums are stored as strings through Entity Framework Core conversions.

This makes the stored values more readable than numeric enum representations.

## 6. Data integrity

The database model uses relational constraints to protect data consistency.

Known constraints and indexes include:

- Primary keys for entity identity.
- Foreign keys for entity relationships.
- Unique indexes for user email addresses.
- Unique indexes for usernames.
- Unique indexes for tag names.
- Unique indexes for refresh-token hashes.
- A composite primary key for project likes.
- Check constraints for project status and visibility.
- Check constraints for ticket status and difficulty.
- Required fields and configured maximum lengths.

These constraints complement application-level validation. They help prevent invalid or duplicate records even when data is written through different application operations.

## 7. Authentication data protection

User passwords are hashed with BCrypt before being stored.

Refresh tokens are stored as SHA-256 hashes rather than as plaintext token values.

This reduces the impact of unauthorised database access because the database does not contain directly reusable password or refresh-token values.

Sensitive configuration, including database credentials and JWT signing keys, must be supplied outside source control.

## 8. Entity Framework Core migrations

Entity Framework Core migrations are used to version database schema changes.

Migrations are maintained with the backend source code and applied through the API's configured migrations assembly.

The application executes:

```csharp
await db.Database.MigrateAsync();
```

during startup.

For local development, migrations can also be applied using the EF Core CLI:

```powershell
dotnet ef database update --project backend/EnthCollab.Data/EnthCollab.Data.csproj --startup-project backend/EnthCollab.Api/EnthCollab.Api.csproj
```

The command assumes that `EnthCollab.Data` is the configured migrations project.

## 9. Seed data

The application supports optional E2E user creation through configuration.

When `SeedUser:Email` and `SeedUser:Password` are supplied, the API startup logic can create the configured user if it does not already exist. The password is hashed through the application's password-hashing implementation.

The CI workflow supplies these settings to create or prepare the E2E account.

This is distinct from general demonstration-data seeding: the supplied startup code establishes optional E2E user creation, not automatic population of every example project, ticket, and tag.

## 10. Transactions and consistency

Database changes are performed through Entity Framework Core.

Operations involving multiple related changes should be treated as a single logical unit of work. For example, sending a chat message persists the message and updates the chat's last-message timestamp before the backend publishes SignalR notifications.

The database remains the persistent source of truth; SignalR is used to notify connected clients about committed application changes.

## 11. Database deployment

The production database is hosted as a managed PostgreSQL service on Render.

The backend connects to it through its configured connection string. The database connection must be configured in the Render backend service environment.

Database credentials must not be stored in frontend environment files or committed to the repository.

## 12. Limitations and future improvements

Potential improvements include:

- Maintaining a formal data dictionary generated from the current migrations.
- Verifying all column lengths, nullability, and default values against the latest migration.
- Reviewing database roles and least-privilege permissions.
- Adding indexes based on actual query patterns.
- Adding automated integration tests for persistence and transaction behavior.
- Documenting backup and recovery procedures for the production database.

The descriptions in this document summarise the known model. For exact physical schema details, the current EF Core migrations and model snapshot are authoritative.