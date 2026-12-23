# CI/CD and Automated Testing

## 1. Overview

EnthCollab uses GitHub Actions to automate frontend quality checks and browser-based smoke testing.

The CI workflow is defined in:

```text
.github/workflows/ci.yml
```

The workflow runs when code is pushed to `main` or when a pull request targets `main`.

Its purpose is to detect common integration and application issues before changes are merged into the main branch.

The current workflow performs validation and testing. It does not contain a deployment step for Render.

## 2. Pipeline triggers

The workflow is triggered by:

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
```

This means the pipeline runs for:

- Pushes directly to `main`.
- Pull requests targeting `main`.

The workflow uses read-only repository content permissions.

## 3. CI environment

The pipeline runs on GitHub-hosted Ubuntu runners.

It provisions the following environment:

| Component | Version |
|---|---|
| Operating system | `ubuntu-latest` |
| .NET SDK | 10.0.x |
| Node.js | 22 |
| PostgreSQL | 16 |
| Playwright browser | Chromium |

PostgreSQL is started as a GitHub Actions service container. The workflow waits for the database health check before starting the API.

## 4. Pipeline execution

The current workflow contains one job named `e2e`.

### Step 1: Checkout source code

The workflow checks out the repository using `actions/checkout`.

### Step 2: Configure .NET

The .NET 10 SDK is installed using `actions/setup-dotnet`.

### Step 3: Start the backend and prepare the database

The workflow supplies the API with:

- Development environment configuration.
- A local PostgreSQL connection string.
- Optional E2E user credentials.
- JWT issuer, audience, and signing-key configuration.
- A local API listening address.

The API is started as a background process.

During startup, the application calls:

```csharp
await db.Database.MigrateAsync();
```

This applies pending EF Core migrations.

The workflow also supplies optional E2E user settings. The application can create the configured user if it does not already exist.

The workflow waits for the Swagger JSON endpoint or `/health` to respond before continuing.

### Step 4: Configure Node.js

Node.js 22 is installed using `actions/setup-node`.

The npm cache is enabled and uses the frontend lockfile as its dependency-cache key.

### Step 5: Install frontend dependencies and run checks

The workflow runs:

```bash
npm ci
npm run lint
npm run format:check
npm test -- --no-watch
```

These commands:

- Install the exact dependency versions recorded in the lockfile.
- Run ESLint checks.
- Verify Prettier formatting.
- Execute Angular unit tests without watch mode.

### Step 6: Start the Angular application

The workflow starts the frontend using the Angular `ci` configuration:

```bash
npx ng serve --configuration ci --host 127.0.0.1 --port 4200
```

The CI environment file replacement allows the frontend to use CI-specific configuration.

The workflow waits for the development server to become available.

### Step 7: Execute Playwright smoke tests

The workflow installs Playwright dependencies and Chromium:

```bash
npm ci
npx playwright install --with-deps chromium
```

It then runs:

```bash
npx playwright test --project=chromium --grep @smoke
```

Only tests tagged with `@smoke` are executed in the CI workflow.

### Step 8: Upload test artifacts

The workflow attempts to upload:

```text
playwright/playwright-report/
```

The artifact is named `playwright-report` and configured to be retained for 14 days.

The upload step uses `if: always()` so that it is attempted even if an earlier pipeline step fails.

## 5. Playwright configuration

The Playwright configuration is located at:

```text
playwright/playwright.config.ts
```

Important configuration settings include:

| Setting | Configuration |
|---|---|
| Test directory | `./tests` |
| Parallel execution | Enabled |
| CI retries | 2 |
| Local retries | 0 |
| CI workers | 1 |
| CI `test.only` protection | Enabled |
| Base URL | `BASE_URL` or `http://127.0.0.1:4200` |
| Trace | Captured on first retry |

The configuration defines three browser projects:

- Chromium — Desktop Chrome.
- Firefox — Desktop Firefox.
- WebKit — Desktop Safari.

The Playwright `webServer` configuration can start the Angular development server automatically when one is not already running. It uses `reuseExistingServer: true`, allowing the CI workflow's already-running frontend server to be reused.

Although all three browser projects are configured, the GitHub Actions workflow explicitly runs only Chromium.

## 6. Current smoke tests

The test suite is located in:

```text
playwright/tests/
```

It currently contains two smoke tests.

### Application shell test

The application-shell test verifies that:

- The application header is visible.
- The application logo is visible.
- The footer is visible.
- No browser console errors are recorded.
- No uncaught page errors are recorded.

### Home page test

The home-page test verifies that:

- The browser can navigate to the root URL.
- The resulting URL corresponds to the home page.
- The page body is not empty.

These tests provide basic confidence that the frontend starts and renders without obvious browser-side failures.

They do not currently verify complete user workflows such as registration, login, project creation, ticket management, or chat messaging.

## 7. Frontend unit testing

Angular's unit-test builder is configured in `angular.json`.

The npm test script invokes the Angular CLI test command:

```bash
npm test
```

The CI workflow runs the tests with:

```bash
npm test -- --no-watch
```

The unit-test framework is Vitest, as declared in the frontend development dependencies.

## 8. CI limitations and recommended improvements

Several improvements would make the pipeline more comprehensive.

### Backend tests

The current workflow does not execute:

```bash
dotnet test
```

Therefore, the current CI pipeline should not be described as running backend unit or integration tests.

A dedicated backend test project and a corresponding CI step would improve coverage.

### Playwright report generation

The current Playwright configuration specifies:

```ts
reporter: 'null'
```

However, the GitHub Actions workflow attempts to upload `playwright/playwright-report/`.

These settings should be aligned. If an HTML report is desired, configure the HTML reporter and retain the output directory expected by the artifact-upload step.

### Broader browser coverage

Firefox and WebKit are configured locally but are not included in the current CI execution.

They could be added to a separate cross-browser job or scheduled workflow.

### Broader E2E coverage

Additional tests could cover:

- User registration and login.
- Project creation and editing.
- Project discovery and filtering.
- Ticket creation and status changes.
- Starting and deleting chats.
- Sending and receiving messages between two users.
- AI assistant request validation and error handling.

### Deployment automation

The current GitHub Actions workflow does not deploy the application to Render.

Render deployment is configured separately through its service configuration and repository integration. It should not be represented as a GitHub Actions deployment stage unless such a workflow is added.

## 9. Summary

The existing CI pipeline automates frontend static checks, Angular unit tests, application startup, and Chromium-based Playwright smoke tests against a temporary PostgreSQL-backed API environment.

This provides a repeatable validation process for changes targeting the main branch while leaving cloud deployment as a separate Render responsibility.