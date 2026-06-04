# Jira Project Assistant

Forge Remote + Custom UI application for finding risky Jira issues and fixing common project hygiene problems.

## What is implemented

- Jira project page Custom UI built with React, TypeScript, MUI, and TanStack Query.
- Forge Remote Express backend using Jira REST API v3.
- Project dropdown, issue statistics, issue table, problem highlighting, and `Fix` actions.
- Fix dialogs:
  - unassigned issue -> assign to an active project member;
  - low priority with close due date -> raise priority to `Medium` or `High`.
- `Auto-assign unassigned` with confirmation dialog, optimistic progress, and
  partial failure reporting.
- `Team` tab with assigned issue count, recent updates, and activity score.
- Optimistic frontend updates with rollback on mutation errors.
- Dockerfile and docker-compose for the backend.

## Requirements

- Node.js 22
- npm
- Docker Desktop
- Atlassian Forge CLI
- Free Jira Cloud site with a project

## Environment

Copy `.env.example` to `.env` and fill values:

```env
PORT=4000
# Optional fallback for direct local API testing only
JIRA_BASE_URL=https://your-domain.atlassian.net
JIRA_EMAIL=you@example.com
JIRA_API_TOKEN=your-api-token
ENABLE_LOCAL_API_AUTH=false
BACKEND_API_TOKEN=replace-with-random-local-token
FORGE_APP_ID=ari:cloud:ecosystem::app/your-forge-app-id
```

Forge Custom UI requests are authenticated with the Forge Invocation Token. The
remote backend validates that token using `FORGE_APP_ID`, reads the
`x-forge-oauth-user` token supplied by Forge, and calls Jira REST API v3 with the
permissions of the current Jira user.

`JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, and `BACKEND_API_TOKEN` are an
optional fallback for direct local `/api` testing. Set
`ENABLE_LOCAL_API_AUTH=true` only while testing locally. Do not enable the local
bearer token on a publicly accessible remote backend.

## Local development

```bash
npm install
npm run dev:backend
npm run dev:frontend
```

For Forge, build the frontend and deploy/install the app:

```bash
npm run build --workspace @jira-project-assistant/frontend
forge register
forge deploy
forge install
```

Set `remotes[0].baseUrl` in `manifest.yml` to the public URL of the backend, for example an HTTPS tunnel to `localhost:4000`.

## Docker

```bash
docker compose up --build
```

Backend health check:

```bash
curl http://localhost:4000/health
```

Direct local API calls need the local bearer token:

```bash
export ENABLE_LOCAL_API_AUTH=true
curl -H "Authorization: Bearer $BACKEND_API_TOKEN" http://localhost:4000/api/projects
```

## Scripts

```bash
npm run typecheck
npm run test
npm run lint
npm run build
```

## Architecture

- `apps/frontend`: Forge Custom UI, React functional components, MUI, TanStack Query state/cache.
- `apps/backend`: Express remote backend, Jira REST API v3 client, project/team/issue services.
- `manifest.yml`: Jira project page module, Custom UI resource, remote endpoint config.
- `Dockerfile` and `docker-compose.yml`: backend container runtime.

The backend reads Jira through `/rest/api/3/search/jql`, project search,
assignable users, priorities, and issue update endpoints. Forge requests use the
user OAuth token and `apiBaseUrl` delivered by Forge Remote, so Jira permissions
are enforced for the user who opened the app. Risk detection is kept in domain
logic so it is testable without Jira.

## Verification

Current automated suite:

- Frontend: 28 Vitest tests.
- Backend: 64 Vitest tests.
- Full `typecheck`, `test`, `lint`, and `build` pass.
- Docker backend image builds successfully with `docker compose build backend`.

Vite may warn that the MUI bundle chunk is larger than 500 KB. That is acceptable for this test assignment; production polishing could add route-level code splitting.

## Manual acceptance checklist

1. Open the `Jira Project Assistant` project page and select a Jira project.
2. Confirm unassigned issues are highlighted as critical and low-priority issues near their due date are highlighted as warnings.
3. Use `Fix` on an unassigned issue, select an active project member, and confirm the assignee updates immediately.
4. Use `Fix` on a low-priority due-date risk and raise its priority to `Medium` or `High`.
5. Use `Auto-assign unassigned`, confirm the dialog, and verify remaining unassigned issues receive active project members.
6. Open the `Team` tab and confirm assigned counts and activity values update.
