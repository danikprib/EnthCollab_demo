# AI Assistant

## 1. Overview

EnthCollab includes an AI-powered project assistant that helps users turn an initial technology or hobby project idea into a more structured project proposal.

The assistant is intended to support project planning and collaboration. It can provide suggestions related to project scope, suitable specialist roles, and relevant technical tags.

The AI assistant is integrated into the ASP.NET Core backend and uses Google's Gemini API.

## 2. Technology stack

| Technology | Purpose |
|---|---|
| Google Gemini | Large language model provider |
| `Google.GenAI` | .NET SDK for Gemini integration |
| ASP.NET Core | AI assistant API hosting |
| C# | Agent service implementation |
| Dependency injection | Registration of agent-related services |
| ASP.NET Core rate limiting | Request-frequency control |

The backend project references the `Google.GenAI` package.

## 3. Architecture

The AI functionality is implemented on the server side.

The backend registers the following components:

- `IAgentService` and its `AgentService` implementation.
- `IPromptInputGuard` and its `PromptInputGuard` implementation.
- `GeminiClient`.

The general request flow is:

```text
User
 |
 v
Angular Frontend
 |
 | AI assistant request
 v
ASP.NET Core API
 |
 v
Prompt Input Guard
 |
 v
Agent Service
 |
 v
Gemini Client
 |
 v
Google Gemini API
 |
 v
Generated Recommendation
 |
 v
ASP.NET Core API
 |
 v
Angular Frontend
```

The frontend presents the response to the user. The backend remains responsible for integrating with the external AI provider.

## 4. Functional scope

The assistant is focused on project planning within EnthCollab.

Its intended use cases include:

- Helping a user develop a rough project idea into a clearer proposal.
- Evaluating a project's technical requirements and technology stack.
- Suggesting specialist roles that could contribute to the project.
- Suggesting relevant project tags.
- Providing structured recommendations that can be reviewed by the user.

The assistant is designed to support the user rather than replace the platform's normal project-management operations.

## 5. Suggested changes and user control

The assistant can return recommendations that the frontend presents for review.

For example, suggested project tags can be represented as structured JSON data and displayed with controls that allow the user to apply selected changes.

This creates a human-in-the-loop workflow:

1. The user requests a recommendation.
2. The backend sends the request to the AI service.
3. The assistant generates a response.
4. The frontend displays the proposed changes.
5. The user decides whether to apply them.

The assistant does not independently create or edit project records.

## 6. Input handling and request limits

The backend registers a prompt-input guard to participate in handling AI requests.

The AI chat endpoint is protected by a fixed-window rate limiter.

The configured limit is:

```text
15 requests per minute
```

The limiter uses the authenticated user's ID where available and an IP-based key otherwise.

This helps restrict excessive requests to the external AI service.

## 7. Limitations

The assistant is deliberately restricted to the EnthCollab project-planning domain.

It is not intended to:

- Create or edit projects autonomously.
- Apply for tickets on behalf of a user.
- Send messages to other users.
- Browse the internet.
- Act as a general-purpose assistant for unrelated topics.
- Guarantee project estimates or hazard lists.

AI-generated recommendations may be incomplete or incorrect. Users should evaluate suggestions before applying them to their projects.

## 8. Security and configuration

The Gemini API credential must be configured on the backend.

It must not be embedded in Angular frontend code or committed to the repository.

The backend should validate and constrain user input before sending it to the external model.

The AI request rate limiter helps control usage and reduce abuse.

## 9. Benefits to the application

The assistant adds project-planning support to the normal collaboration workflow.

Instead of requiring users to independently determine every technical role or tag, the application can provide an initial set of suggestions based on the project description.

This can help users structure project ideas and make projects easier for potential contributors to understand and discover.

## 10. Limitations of the current documentation

This document describes the confirmed integration architecture and functional scope.

Exact prompt templates, model configuration, response schemas, conversation persistence behavior, and detailed input-guard rules should be documented from the current `AgentService`, `PromptInputGuard`, and Gemini client implementation. They are intentionally not specified here without those source files.