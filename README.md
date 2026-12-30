# Akeyless Automation & QA Assignment

Hands-on assignment for an Automation & QA role at Akeyless. It covers console and CLI least privilege, a local Gateway + PostgreSQL lab, a Dynamic Secret demo, and a Playwright suite for static secrets.

## What this project demonstrates

- Least-privilege identities: each key can do only its job.
- Static secret create, read, and delete in the Akeyless console, verified through the API.
- A local Gateway that issues a temporary PostgreSQL user with a 5-minute TTL.
- Repeatable setup from the repository root, with secrets kept in `.env`.

## Architecture and identity map

| Variable group | Placeholder identity | Used for |
| --- | --- | --- |
| `AKEYLESS_ACCESS_ID` / `AKEYLESS_ACCESS_KEY` | `<playwright-access-id>` / `<playwright-access-key>` | Playwright suite (`deleteTestKey` + `playwright-test-role`) |
| `TASK2_ACCESS_ID` / `TASK2_ACCESS_KEY` | `<task2-access-id>` / `<task2-access-key>` | Task 2 read-only checks (`avishai-api-key` + `task2-readonly-role`) |
| `GATEWAY_ACCESS_ID` / `GATEWAY_ACCESS_KEY` | `<gateway-access-id>` / `<gateway-access-key>` | Local Gateway (`gateway-lab-key`) |
| `SCRIPT_ACCESS_ID` / `SCRIPT_ACCESS_KEY` | `<script-access-id>` / `<script-access-key>` | Dynamic Secret demo |

`docker/docker-compose.yml` grants the script Access ID only `dynamic_secret`. The Playwright identity is not on that allow-list.

## Prerequisites

- Git
- Node.js 20+
- Docker Desktop with Compose v2, and Docker Desktop must be running for Tasks 3-4
- An Akeyless account with the identities above already created
- A filled `.env` at the repository root (copy from `.env.example`; never commit `.env`)

Setup does **not** create Akeyless identities, roles, the Postgres target, or the dynamic secret.

## Quick start from a fresh clone

Run every command from the repository root. Docker Desktop must be running.

1. Clone and enter the repository:

```
git clone <repository-url>
cd akeyless-qa-automation-technical-assignment
```

2. Run setup:

| OS | Command |
| --- | --- |
| Windows | `setup.cmd` |
| macOS / Linux | `./setup.sh` |
| Any OS | `node scripts/project.mjs setup` |

3. On a fresh clone, the first setup creates `.env` from `.env.example` and then stops on purpose so you can fill in the placeholders. That stop is expected, not a failed install. Setup never overwrites an existing `.env`.
4. After `.env` is filled, run setup again. The second setup installs dependencies, starts Docker, and typechecks.
5. Check the environment:

| OS | Command |
| --- | --- |
| Any OS | `node scripts/project.mjs doctor` |

6. Run the full flow:

| OS | Command |
| --- | --- |
| Windows | `run-all.cmd` |
| macOS / Linux | `./run-all.sh` |
| Any OS | `node scripts/project.mjs run-all` |

Use `node scripts/project.mjs run-all --no-report` to skip opening the HTML report.
Use `node scripts/project.mjs setup --tests-only` for the Playwright suite without Docker or the demo.

## Commands

| Command | What it does | Changes anything? |
| --- | --- | --- |
| `node scripts/project.mjs setup` | Checks tools, creates `.env` if missing, installs dependencies, starts Docker, typechecks | Yes |
| `node scripts/project.mjs doctor` | Read-only checks of tools, `.env` names, Docker, and reachability | No |
| `node scripts/project.mjs run-all` | Checks the environment, starts Docker if needed, cleanup, full suite, then the demo | Yes |
| `node scripts/project.mjs test` | Full Playwright suite, headless | Yes (creates and deletes test secrets) |
| `node scripts/project.mjs test-headed` | Full Playwright suite, headed | Yes |
| `node scripts/project.mjs report` | Opens the local Playwright HTML report at `http://localhost:9323/` | No |
| `node scripts/project.mjs cleanup` | Deletes leftover `PlaywrightSecret-*` items in `CANDIDATE_PATH` | Yes |
| `node scripts/project.mjs cleanup-dry-run` | Lists leftover `PlaywrightSecret-*` items without deleting | No |
| `node scripts/project.mjs docker-up` | Starts PostgreSQL and the Gateway | Yes |
| `node scripts/project.mjs docker-down` | Stops lab containers and keeps volumes | Yes |
| `node scripts/project.mjs docker-ps` | Shows lab container status | No |
| `node scripts/project.mjs demo` | Fetches a dynamic secret and logs in to Postgres | Yes (creates a temporary DB user) |
| `node scripts/project.mjs demo-verify-expiry` | Runs the demo and waits until the temporary user is revoked | Yes |

`node scripts/project.mjs docker-down --volumes` deletes Compose volumes. Use it only when you want a clean database.

## Expected successful results

`run-all` order: tools, env, dependencies, Docker if needed, cleanup, Playwright suite, Dynamic Secret demo.

- `doctor`: all checks `OK`, exit code 0.
- Playwright (`LOGIN_MODE=api-key`): **11 passed, 0 failed, 0 skipped**.
- Cleanup dry-run: 0 leftover `PlaywrightSecret-*` items.
- Dynamic Secret demo: authenticated, received a temporary Postgres user with TTL 5 minutes, and connected to PostgreSQL.

Last verified run (2026-12-30): `doctor` passed fully; `run-all --no-report` passed; Playwright **11/11** in 3.3 minutes; the demo connected to PostgreSQL.

Latest verified run: 11/11 passed. See [run results](docs/playwright-suite-run-2026-12-30.md).

The saved run-results page is the committed record of that run. After a local suite, open the full HTML report with `node scripts/project.mjs report`, then go to `http://localhost:9323/`. Stop the report server with `Ctrl+C`.

## Repository map

| Path | Purpose |
| --- | --- |
| `scripts/project.mjs` | Cross-platform setup and run entry point |
| `setup.cmd` / `setup.sh` | Setup wrappers |
| `run-all.cmd` / `run-all.sh` | Full-flow wrappers |
| `docker/` | Gateway + Postgres Compose lab |
| `dynamic-secret-demo/` | Task 4 SDK script |
| `playwright-tests/` | Task 5 Playwright suite |
| `.env.example` | Placeholder configuration |
| `LAB_JOURNAL.md` | Dated decisions, failures, and lessons |
| `docs/PROJECT_OVERVIEW.en.md` | Hand-over overview |
| `docs/playwright-suite-run-2026-12-30.md` | Redacted latest verified run, plus the earlier 3.8-minute suite sample |

## Security notes

- Keep real values only in local `.env`. Never commit `.env`.
- Commands print `.env` variable **names** only, never values.
- `LOGIN_MODE=api-key` does not need `GITHUB_PASSWORD`. That password is required only for `LOGIN_MODE=github`.
- If the shell `LOGIN_MODE` differs from `.env`, setup, doctor, and `run-all` stop and report the conflict.
- Playwright types secrets through a one-time page function so traces and reports do not record the key.
- Task 4 uses its own script identity. Do not reuse the Playwright key for the demo.

## Troubleshooting

| Symptom | Likely cause | Exact fix |
| --- | --- | --- |
| `Run this command from the repository root` | Command started from another folder | `cd` to the repository root, then rerun |
| First setup stops after creating `.env` | Expected on a fresh clone: setup copies `.env.example` and waits for real values | Fill every required name in `.env`, then run `node scripts/project.mjs setup` again |
| Doctor lists incomplete names | `.env` is empty or still has placeholders such as `<playwright-access-id>` | Fill every required name in `.env`, then run `node scripts/project.mjs setup` again |
| `LOGIN_MODE conflict` | The shell `LOGIN_MODE` differs from `.env` | Unset the shell variable, or set it to the same value as `.env` |
| Docker / Compose check fails, or `docker-up` cannot start | Docker Desktop is not running | Start Docker Desktop, wait until it is ready, then run `node scripts/project.mjs docker-up` |
| Lab ports are not reachable | 5432, 8000, or 8081 is already in use, or the containers are down | Run `node scripts/project.mjs docker-ps`. Free the port or start the lab with `node scripts/project.mjs docker-up` |
| Doctor or `run-all` lists `SCRIPT_ACCESS_ID`, `SCRIPT_ACCESS_KEY`, `TASK2_ACCESS_ID`, or `TASK2_ACCESS_KEY` | Those names are missing or still placeholders | Fill the dedicated script identity and the Task 2 read-only identity in `.env` |
| Demo authenticates but cannot connect to PostgreSQL | Gateway is down, the SDK is pointed at port 8000, or the script identity lacks `dynamic_secret` | Start the lab, keep `AKEYLESS_GATEWAY_API_URL=http://localhost:8081`, and confirm Compose grants `SCRIPT_ACCESS_ID` only `dynamic_secret` |
| Playwright login fails or a test gets HTTP 401 | Wrong Playwright key, or the item-rule on `CANDIDATE_PATH/*` is missing create/read/update/delete/list | Use the Playwright identity in `AKEYLESS_*`, keep `LOGIN_MODE=api-key`, and confirm the item-rule (not a role-rule) |
| Leftover `PlaywrightSecret-*` items | A previous suite was interrupted | `node scripts/project.mjs cleanup-dry-run`, then `node scripts/project.mjs cleanup` |
| HTML report stays open / port 9323 busy | The Playwright report server is still running | Stop it with `Ctrl+C` in that terminal, then rerun `node scripts/project.mjs report` |
| `report` says no HTML report was found | The suite has not been run yet, so `playwright-report/` is missing | Run `node scripts/project.mjs run-all` or `node scripts/project.mjs test`, then `node scripts/project.mjs report` |

## Further reading

- Lab journal: [LAB_JOURNAL.md](LAB_JOURNAL.md)
- Project overview: [docs/PROJECT_OVERVIEW.en.md](docs/PROJECT_OVERVIEW.en.md)
- Playwright suite: [playwright-tests/README.md](playwright-tests/README.md)
- Playwright conventions: [playwright-tests/CONTRIBUTING.md](playwright-tests/CONTRIBUTING.md)
- Suite evidence: [docs/playwright-suite-run-2026-12-30.md](docs/playwright-suite-run-2026-12-30.md)
