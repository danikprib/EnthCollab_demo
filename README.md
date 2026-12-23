# EnthCollab

EnthCollab is a web application designed to help hobbyists and developers organise personal and collaborative technology projects. It provides a central place to publish projects, discover opportunities to contribute, manage project tasks, communicate with other users, and receive AI-assisted project-planning suggestions.

The application combines an Angular frontend, an ASP.NET Core Web API, and a PostgreSQL database. It also integrates SignalR for real-time communication and Google's Gemini API for AI-assisted project planning.

## Features

- **User accounts and authentication** — account registration, login, and token-based authentication.
- **Project management** — create and manage projects, describe their goals, assign visibility and status, and organise them using tags.
- **Tickets and contributions** — break projects into smaller tasks that other users can discover and take on.
- **Project discovery** — browse projects and find opportunities matching technical interests.
- **Likes** — express interest in projects.
- **Private messaging** — communicate with other users through one-to-one chats, with messages delivered in real time using SignalR.
- **AI project assistant** — receive suggestions for project planning, suitable specialist roles, and relevant technical tags.
- **Responsive interface** — Angular standalone components styled with Tailwind CSS.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | Angular 21, TypeScript, Tailwind CSS, RxJS |
| Backend | ASP.NET Core 10, C# |
| Database | PostgreSQL, Entity Framework Core 10, Npgsql |
| Authentication | JWT Bearer authentication, BCrypt password hashing |
| Real-time communication | ASP.NET Core SignalR, `@microsoft/signalr` |
| AI integration | Google Gemini API, `Google.GenAI` |
| API documentation | Swagger / OpenAPI |
| Frontend quality checks | ESLint, Prettier, Angular unit tests |
| End-to-end testing | Playwright |
| CI | GitHub Actions |
| Cloud hosting | Render |

## Architecture

The application follows a client-server architecture.

```text
                    User
                     |
                     v
            Angular Frontend
              (Render Static Site)
                     |
             HTTP / REST API
                     |
          +----------+-----------+
          |                      |
          v                      v
    ASP.NET Core API       SignalR Hub
    (Render Web Service)   /hubs/collab
          |                      |
          +----------+-----------+
                     |
             Entity Framework Core
                     |
                     v
              PostgreSQL
             (Render Database)

          ASP.NET Core API
                 |
                 v
          Google Gemini API
          (AI assistant)
```

The Angular application communicates with the backend through HTTP endpoints. SignalR provides an additional connection for real-time events, particularly chat messages and chat-list updates. The backend uses Entity Framework Core and Npgsql to access PostgreSQL.

The AI assistant is implemented on the backend and integrates with Google's Gemini API.

## Repository structure

```text
EnthCollab/
├── .github/
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── EnthCollab.Api/
│   │   ├── Controllers/
│   │   ├── Hubs/
│   │   ├── ...
│   │   └── EnthCollab.Api.csproj
│   └── EnthCollab.Data/
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── environments/
│   │   └── ...
│   ├── angular.json
│   └── package.json
├── playwright/
│   ├── tests/
│   ├── playwright.config.ts
│   └── package.json
├── docs/
│   ├── FRONTEND.md
│   ├── BACKEND.md
│   ├── DATABASE.md
│   ├── CI_CD_TESTING.md
│   ├── REAL_TIME_COMMUNICATION.md
│   ├── AI_ASSISTANT.md
│   └── CLOUD_DEPLOYMENT.md
└── Dockerfile
```

## Documentation by project criterion

The following documents describe the implementation and technical decisions for each project area.

| Criterion | Documentation |
|---|---|
| Frontend development | [Frontend](docs/FRONTEND.md) |
| Backend development | [Backend](docs/BACKEND.md) |
| Database design and implementation | [Database](docs/DATABASE.md) |
| CI/CD and automated testing | [CI/CD and Testing](docs/CI_CD_TESTING.md) |
| Real-time communication | [Real-time Communication](docs/REAL_TIME_COMMUNICATION.md) |
| AI assistant | [AI Assistant](docs/AI_ASSISTANT.md) |
| Cloud deployment | [Cloud Deployment](docs/CLOUD_DEPLOYMENT.md) |

## Running the application locally

### Prerequisites

- .NET 10 SDK
- Node.js 22 or compatible version
- npm
- PostgreSQL
- Git

### 1. Configure the backend

Configure the database connection string and required application settings.

The backend reads its database connection from:

```text
ConnectionStrings:DefaultConnection
```

Authentication requires JWT configuration, including a signing key, issuer, and audience. The AI assistant also requires the appropriate Google Gemini API configuration.

Use local development configuration or .NET User Secrets for sensitive values. Do not commit credentials or API keys to the repository.

### 2. Apply database migrations

From the repository root, apply the Entity Framework Core migrations using the API project as the startup project and the Data project as the migrations project:

```powershell
dotnet ef database update --project backend/EnthCollab.Data/EnthCollab.Data.csproj --startup-project backend/EnthCollab.Api/EnthCollab.Api.csproj
```

This assumes the migrations and `DbContext` are located in `EnthCollab.Data`. If the current migration configuration differs, use the actual migrations assembly configured by the project.

### 3. Start the backend

```powershell
dotnet run --project backend/EnthCollab.Api/EnthCollab.Api.csproj
```

In the Development environment, Swagger UI is available through the API's Swagger endpoint.

### 4. Start the frontend

Open another terminal:

```powershell
cd frontend
npm ci
npm start
```

The Angular development server normally runs at:

```text
http://localhost:4200
```

The frontend API URL is selected through the Angular environment configuration.

## Automated checks

The frontend provides scripts for linting, formatting, unit tests, and production builds:

```powershell
EnthCollab is a web application designed to help hobbyists and developers organise personal and collaborative technology projects. It provides a central place to publish projects, discover opportunities to contribute, manage project tasks, communicate with other users, and receive AI-assisted project-planning suggestions.

The application combines an Angular frontend, an ASP.NET Core Web API, and a PostgreSQL database. It also integrates SignalR for real-time communication and Google's Gemini API for AI-assisted project planning.

## Features

- **User accounts and authentication** — account registration, login, and token-based authentication.
- **Project management** — create and manage projects, describe their goals, assign visibility and status, and organise them using tags.
- **Tickets and contributions** — break projects into smaller tasks that other users can discover and take on.
- **Project discovery** — browse projects and find opportunities matching technical interests.
- **Likes** — express interest in projects.
- **Private messaging** — communicate with other users through one-to-one chats, with messages delivered in real time using SignalR.
- **AI project assistant** — receive suggestions for project planning, suitable specialist roles, and relevant technical tags.
- **Responsive interface** — Angular standalone components styled with Tailwind CSS.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | Angular 21, TypeScript, Tailwind CSS, RxJS |
| Backend | ASP.NET Core 10, C# |
| Database | PostgreSQL, Entity Framework Core 10, Npgsql |
| Authentication | JWT Bearer authentication, BCrypt password hashing |
| Real-time communication | ASP.NET Core SignalR, `@microsoft/signalr` |
| AI integration | Google Gemini API, `Google.GenAI` |
| API documentation | Swagger / OpenAPI |
| Frontend quality checks | ESLint, Prettier, Angular unit tests |
| End-to-end testing | Playwright |
| CI | GitHub Actions |
| Cloud hosting | Render |

## Architecture

The application follows a client-server architecture.

```text
                    User
                     |
                     v
            Angular Frontend
              (Render Static Site)
                     |
             HTTP / REST API
                     |
          +----------+-----------+
          |                      |
          v                      v
    ASP.NET Core API       SignalR Hub
    (Render Web Service)   /hubs/collab
          |                      |
          +----------+-----------+
                     |
             Entity Framework Core
                     |
                     v
              PostgreSQL
             (Render Database)

          ASP.NET Core API
                 |
                 v
          Google Gemini API
          (AI assistant)
```

The Angular application communicates with the backend through HTTP endpoints. SignalR provides an additional connection for real-time events, particularly chat messages and chat-list updates. The backend uses Entity Framework Core and Npgsql to access PostgreSQL.

The AI assistant is implemented on the backend and integrates with Google's Gemini API.

## Repository structure

```text
EnthCollab/
├── .github/
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── EnthCollab.Api/
│   │   ├── Controllers/
│   │   ├── Hubs/
│   │   ├── ...
│   │   └── EnthCollab.Api.csproj
│   └── EnthCollab.Data/
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── environments/
│   │   └── ...
│   ├── angular.json
│   └── package.json
├── playwright/
│   ├── tests/
│   ├── playwright.config.ts
│   └── package.json
├── docs/
│   ├── FRONTEND.md
│   ├── BACKEND.md
│   ├── DATABASE.md
│   ├── CI_CD_TESTING.md
│   ├── REAL_TIME_COMMUNICATION.md
│   ├── AI_ASSISTANT.md
│   └── CLOUD_DEPLOYMENT.md
└── Dockerfile
```

## Documentation by project criterion

The following documents describe the implementation and technical decisions for each project area.

| Criterion | Documentation |
|---|---|
| Frontend development | [Frontend](docs/FRONTEND.md) |
| Backend development | [Backend](docs/BACKEND.md) |
| Database design and implementation | [Database](docs/DATABASE.md) |
| CI/CD and automated testing | [CI/CD and Testing](docs/CI_CD_TESTING.md) |
| Real-time communication | [Real-time Communication](docs/REAL_TIME_COMMUNICATION.md) |
| AI assistant | [AI Assistant](docs/AI_ASSISTANT.md) |
| Cloud deployment | [Cloud Deployment](docs/CLOUD_DEPLOYMENT.md) |

## Running the application locally

### Prerequisites

- .NET 10 SDK
- Node.js 22 or compatible version
- npm
- PostgreSQL
- Git

### 1. Configure the backend

Configure the database connection string and required application settings.

The backend reads its database connection from:

```text
ConnectionStrings:DefaultConnection
```

Authentication requires JWT configuration, including a signing key, issuer, and audience. The AI assistant also requires the appropriate Google Gemini API configuration.

Use local development configuration or .NET User Secrets for sensitive values. Do not commit credentials or API keys to the repository.

### 2. Apply database migrations

From the repository root, apply the Entity Framework Core migrations using the API project as the startup project and the Data project as the migrations project:

```powershell
dotnet ef database update --project backend/EnthCollab.Data/EnthCollab.Data.csproj --startup-project backend/EnthCollab.Api/EnthCollab.Api.csproj
```

This assumes the migrations and `DbContext` are located in `EnthCollab.Data`. If the current migration configuration differs, use the actual migrations assembly configured by the project.

### 3. Start the backend

```powershell
dotnet run --project backend/EnthCollab.Api/EnthCollab.Api.csproj
```

In the Development environment, Swagger UI is available through the API's Swagger endpoint.

### 4. Start the frontend

Open another terminal:

```powershell
cd frontend
npm ci
npm start
```

The Angular development server normally runs at:

```text
http://localhost:4200
```

The frontend API URL is selected through the Angular environment configuration.

## Automated checks

The frontend provides scripts for linting, formatting, unit tests, and production builds:

```powershell
cd frontend

npm run lint
npm run format:check
npm test -- --no-watch
npm run build
```

Playwright tests are maintained separately:

```powershell
cd playwright
npm ci
npx playwright install
npx playwright test
```

The GitHub Actions workflow runs the CI smoke-test suite on pushes and pull requests targeting `main`.

See [CI/CD and Testing](docs/CI_CD_TESTING.md) for the pipeline details.

## Cloud deployment

The deployed application uses three Render services:

1. **Web Service** — runs the ASP.NET Core backend using the repository's root Dockerfile.
2. **Static Site** — hosts the Angular frontend.
3. **PostgreSQL** — provides the production relational database.

The backend Dockerfile uses a multi-stage .NET 10 build. The application listens on the port supplied through Render's `PORT` environment variable when present.

See [Cloud Deployment](docs/CLOUD_DEPLOYMENT.md) for the deployment architecture and configuration requirements.

## Project scope

EnthCollab is intended to support hobby and technology projects by combining project organisation, task-based contribution, communication, and AI-assisted planning.

The AI assistant provides recommendations; it does not autonomously modify project data or perform actions on behalf of users. Project creation, task management, messaging, and other application operations remain controlled by the user through the application's normal interfaces.
