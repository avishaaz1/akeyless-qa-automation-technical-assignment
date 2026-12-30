# Akeyless Automation & QA Assignment

## Repository layout

| Folder | Task | Purpose |
| --- | --- | --- |
| `docker/` | 3 & 4 | Akeyless Gateway + Postgres via Docker Compose |
| `dynamic-secret-demo/` | 4 | Node.js/TypeScript script that requests a dynamic secret |
| `playwright-tests/` | 5 | Playwright (TypeScript) UI tests, Page Object Model |

## Prerequisites

- Git
- Docker Desktop (Compose v2) for Tasks 3-4
- Node.js 20+
- An Akeyless account with the identities listed in `.env.example`

## Fresh clone

```
git clone <repository-url>
cd akeyless-qa-automation-technical-assignment
copy .env.example .env          # Windows
# cp .env.example .env          # macOS / Linux
```

Fill in `.env`. Never commit `.env`. Every value in `.env.example` is a fake placeholder.

Required for the complete Playwright suite, with no skipped tests:

| Variable group | Identity |
| --- | --- |
| `AKEYLESS_ACCESS_ID` / `AKEYLESS_ACCESS_KEY` | Playwright test identity |
| `TASK2_ACCESS_ID` / `TASK2_ACCESS_KEY` | Task 2 read-only identity |
| `CANDIDATE_PATH` | Folder the Playwright key may use |

`TASK2_*` is required for the complete suite. Without it, the Task 2 negative test is skipped.

Also needed for Tasks 3-4: `GATEWAY_ACCESS_ID` / `GATEWAY_ACCESS_KEY` (Gateway identity), `SCRIPT_ACCESS_ID` / `SCRIPT_ACCESS_KEY` (Task 4 script identity), and the Postgres variables.

## Task 5: Playwright tests from a fresh clone

```
cd playwright-tests
npm install
npx playwright install chromium
npm run cleanup
npm test
npm run report
```

- `npm install` also installs Chromium through the `postinstall` script. `npx playwright install chromium` is the explicit browser install.
- `npm run cleanup` deletes leftover `PlaywrightSecret-*` items in `CANDIDATE_PATH`.
- `npm test` runs the full headless suite (`LOGIN_MODE=api-key` by default).
- `npm run report` opens the HTML report in `playwright-report/`.

On Windows PowerShell use `npm.cmd` if `npm.ps1` is blocked. Headed run: `npm run test:headed`.

## Task 3 & 4: Gateway + database

The Gateway image is pinned in `docker/docker-compose.yml` to
`akeyless/gateway:latest@sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`.
That digest is the RepoDigest of the local `akeyless/gateway:latest` image already used by this lab.

```
cd docker
docker compose --env-file ../.env up -d
docker compose ps
```

Teardown: `docker compose down -v`

## Task 4: dynamic secret demo

Requires the Gateway + Postgres running. Secrets stay in `.env`; the commands below use placeholders only.

### 1. Target (created in the console)

These are the UI steps that were executed:

1. Open **Targets** → **New** → **PostgreSQL**.
2. Set Name `lab-postgres-target`, Location `/Candidate GitHub Access/login/avishaaz1`.
3. Host `postgres`, port `5432`, database `demo_db`.
4. Username and password: the values of `POSTGRES_USER` and `POSTGRES_PASSWORD` from `.env`. Do not paste the password.
5. Attach Gateway `avishai-local-gw` and save.

CLI equivalent (not the command that was run): create a PostgreSQL target with the same host, port, database and Gateway.

### 2. Dynamic Secret (created with the CLI)

The Dynamic Secret was created with `akeyless dynamic-secret create postgresql`. After the hurdles recorded in `LAB_JOURNAL.md` (`{{expiration}}` is not substituted; revoke needs `DROP OWNED BY` before `DROP ROLE`), the working statements below were saved on the same item.

```
akeyless dynamic-secret create postgresql
  --name "/Candidate GitHub Access/login/avishaaz1/dynamicSecretAvishai"
  --target-name "/Candidate GitHub Access/login/avishaaz1/lab-postgres-target"
  --gateway-url "http://localhost:8000"
  --user-ttl "5m"
  --postgresql-statements "<creation-sql>"
  --postgresql-revoke-statement "<revocation-sql>"
```

Creation statement (`<creation-sql>`):

```sql
CREATE ROLE "{{name}}" WITH LOGIN PASSWORD '{{password}}';
GRANT CONNECT ON DATABASE demo_db TO "{{name}}";
```

Revocation statement (`<revocation-sql>`):

```sql
DROP OWNED BY "{{name}}";
DROP ROLE IF EXISTS "{{name}}";
```

TTL: `5m`. Expiry is enforced by the Gateway through the revocation statement. On Windows PowerShell 5.1, escape the double quotes in the SQL (`"` → `\"`) so `"{{name}}"` reaches the CLI intact.

The Gateway identity must be able to read the Target. The Gateway configuration URL used at creation is `http://localhost:8000`.

### 3. SDK fetch, Postgres login, expiry

The script authenticates with `SCRIPT_ACCESS_ID` / `SCRIPT_ACCESS_KEY`, requests the secret from the Gateway API at `AKEYLESS_GATEWAY_API_URL` (`http://localhost:8081`), then connects to Postgres on `localhost:5432` and runs `SELECT current_user`. Port `8000` is the Gateway console/configuration port; the SDK fetch uses `8081`.

```
cd dynamic-secret-demo
npm install
npm start                                   # authenticate, fetch temp DB user, connect
$env:VERIFY_EXPIRY = 'true'; npm start      # poll until login is rejected after the TTL
```

Set `DYNAMIC_SECRET_NAME=/Candidate GitHub Access/login/avishaaz1/dynamicSecretAvishai` in `.env`.

### 4. Cleanup

- Temporary DB users are revoked by the Gateway after the TTL. `VERIFY_EXPIRY=true` checks that login is rejected.
- Stop the lab with `docker compose down -v` from `docker/`.
- The Target and Dynamic Secret remain in Akeyless until they are deleted in the console.

## Notes

Design decisions, versions, and hurdles are tracked in `LAB_JOURNAL.md`.

Project overview for hand-over (what was built, why, and the expected questions with answers):
[English](docs/PROJECT_OVERVIEW.en.md).
