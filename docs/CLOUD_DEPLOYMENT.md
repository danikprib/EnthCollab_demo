# Cloud Deployment

## 1. Overview

EnthCollab is deployed using Render.

The production environment consists of three separately configured services:

1. An ASP.NET Core backend Web Service.
2. An Angular frontend Static Site.
3. A managed PostgreSQL database.

The services are configured through the Render dashboard. The repository does not contain a `render.yaml` file or a separate Render-specific deployment manifest.

The backend is containerised using the root Dockerfile. The frontend is deployed as a static site.

## 2. Deployment architecture

```text
                 Users
                   |
                   v
          Angular Frontend
             Render
            Static Site
                   |
             HTTPS / API
                   |
                   v
          ASP.NET Core API
             Render
            Web Service
                   |
                   v
             PostgreSQL
               Render

          ASP.NET Core API
                  |
                  v
            Google Gemini
               API
```

The frontend and backend are deployed independently. The frontend communicates with the backend using the API URL configured in its production Angular environment.

The backend connects to the Render PostgreSQL service through its connection-string configuration.

## 3. Render services

### 3.1 Backend Web Service

The backend is deployed as a Render Web Service.

It uses the root Dockerfile:

```text
Dockerfile
```

The Dockerfile builds and publishes the ASP.NET Core API.

The backend service is responsible for:

- Exposing the REST API.
- Authenticating and authorising requests.
- Accessing PostgreSQL.
- Handling SignalR connections.
- Integrating with the Gemini API.

### 3.2 Frontend Static Site

The Angular application is deployed as a Render Static Site.

The static site serves the production frontend build.

The Angular production configuration uses file replacement to select:

```text
src/environments/environment.prod.ts
```

The production environment must contain the correct backend API URL.

Because the frontend is a static application, backend credentials and Gemini API keys must not be placed in its environment configuration.

### 3.3 PostgreSQL database

The database is deployed as a separate Render PostgreSQL service.

The backend connects to it using:

```text
ConnectionStrings:DefaultConnection
```

The connection string must be configured in the backend Web Service environment.

Database credentials should not be exposed in the frontend or committed to the repository.

## 4. Backend Dockerfile

The root Dockerfile uses a multi-stage build.

### Build stage

The first stage uses:

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
```

It:

1. Sets the working directory.
2. Copies the API and Data project files.
3. Restores NuGet dependencies.
4. Copies the backend source.
5. Publishes the API in Release configuration.

The published application is written to:

```text
/app/publish
```

### Runtime stage

The second stage uses:

```dockerfile
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
```

It copies the published output from the build stage.

The container configures:

```dockerfile
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
```

The application is started using:

```dockerfile
ENTRYPOINT ["dotnet", "EnthCollab.Api.dll"]
```

This separates the build environment from the smaller runtime image.

## 5. Port configuration

The backend checks whether the hosting environment provides a `PORT` environment variable.

When it exists, the application configures its listening address using that port:

```csharp
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
```

This allows the application to use the port assigned by Render instead of relying exclusively on the Dockerfile's default port.

## 6. Production configuration

The backend requires production configuration for:

| Setting | Purpose |
|---|---|
| `ConnectionStrings__DefaultConnection` | Render PostgreSQL connection |
| `Jwt__Key` | JWT signing key |
| `Jwt__Issuer` | JWT issuer |
| `Jwt__Audience` | JWT audience |
| `AllowedOrigins` | Permitted frontend origin |
| Gemini API credential | AI assistant integration |
| `PORT` | Hosting port supplied by Render |

ASP.NET Core supports mapping environment variables to nested configuration keys using double underscores.

For example:

```text
ConnectionStrings__DefaultConnection
```

maps to:

```text
ConnectionStrings:DefaultConnection
```

The production CORS configuration must include the deployed frontend origin. Otherwise, browsers may block frontend requests to the backend.

## 7. Database migrations

The backend applies pending EF Core migrations during startup:

```csharp
await db.Database.MigrateAsync();
```

This means the deployed API attempts to bring the configured database schema up to date when the application starts.

Migrations must be included in the backend deployment and compatible with the target PostgreSQL database.

For production systems with multiple backend instances or stricter deployment controls, migration execution may be better handled as a separate deployment step. The current implementation performs it during API startup.

## 8. Deployment workflow

The deployed architecture uses separately configured Render services.

At a high level, the deployment process is:

1. Configure the PostgreSQL service.
2. Configure the backend Web Service to build from the repository's root Dockerfile.
3. Configure the backend environment variables and database connection.
4. Configure the Angular Static Site to build the frontend production application.
5. Configure the frontend production API URL.
6. Configure the backend CORS allowlist to include the deployed frontend origin.
7. Deploy the services and verify that the frontend can communicate with the API.

The repository does not contain a Render deployment manifest, so service configuration is maintained in Render rather than described by a version-controlled `render.yaml`.

## 9. CI and deployment separation

GitHub Actions and Render have separate responsibilities in the current setup.

GitHub Actions runs the CI workflow defined in:

```text
.github/workflows/ci.yml
```

It validates the application and runs frontend and browser-based tests.

The supplied workflow does not include a Render deployment action or deployment job.

Render hosts the deployed application services independently of that workflow.

## 10. Limitations and operational considerations

The following areas should be considered when maintaining the deployment:

- Ensure the frontend uses the correct production API URL.
- Ensure the backend CORS allowlist includes the frontend's deployed origin.
- Keep database credentials, JWT signing keys, and Gemini API credentials in backend environment configuration.
- Verify that database migrations complete successfully after deployment.
- Verify the backend's assigned listening port.
- Check backend logs when investigating startup or database connection failures.
- Confirm that the PostgreSQL service has an appropriate backup and retention configuration.
- Verify the deployed SignalR endpoint and WebSocket connectivity.

## 11. Summary

The production deployment separates the frontend, backend, and database into three Render services.

The backend is containerised using a multi-stage .NET 10 Dockerfile, the Angular frontend is hosted as a static site, and PostgreSQL provides persistent storage.

This approach keeps application hosting responsibilities separate while allowing the frontend and backend to be deployed and configured independently.