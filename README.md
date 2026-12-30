# Akeyless Automation & QA Assignment

## Repository layout

| Folder | Task | Purpose |
| --- | --- | --- |
| `docker/` | 3 & 4 | Akeyless Gateway + Postgres via Docker Compose |
| `dynamic-secret-demo/` | 4 | Node.js/TypeScript script that requests a dynamic secret |
| `playwright-tests/` | 5 | Playwright (TypeScript) UI tests, Page Object Model |

## Prerequisites

- Docker Desktop (Compose v2)
- Node.js 20+
- An Akeyless account with an API key (access id + access key)

## Setup

1. Copy `.env.example` to `.env` (repo root) and fill in your values. Never commit `.env`.
2. Install dependencies per project:
   - `cd dynamic-secret-demo && npm install`
   - `cd playwright-tests && npm install && npx playwright install`

## Environment variables

See `.env.example` for the full list (names and placeholders only).

## Task 3 & 4: Gateway + database

```
cd docker
docker compose --env-file ../.env up -d
docker compose ps
```

Teardown: `docker compose down -v`

## Task 4: dynamic secret demo

Requires the Gateway + Postgres running, and `DYNAMIC_SECRET_NAME`, `AKEYLESS_GATEWAY_API_URL` and the API key set in `.env`.

```
cd dynamic-secret-demo
npm start                                   # authenticate, fetch temp DB user, connect
$env:VERIFY_EXPIRY = 'true'; npm start      # also wait for the TTL and confirm the user is revoked
```

## Task 5: Playwright tests

```
cd playwright-tests
npm test              # headless
npm run test:headed   # headed
npm run report        # open the HTML report
```

## Notes

Design decisions, versions, and hurdles are tracked in `LAB_JOURNAL.md`.

Project overview for hand-over (what was built, why, and the expected questions with answers):
[English](docs/PROJECT_OVERVIEW.en.md) | [עברית](docs/PROJECT_OVERVIEW.he.md).
