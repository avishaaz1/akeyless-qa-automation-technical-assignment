# Project overview (English)

This document explains the repository to someone who did not build it: what it contains, how it is organised, what was
done from the first task to the last, and, most importantly, **why** things were done this way. Details and dated
hurdles are in [`LAB_JOURNAL.md`](../LAB_JOURNAL.md); day-to-day rules for the test code are in
[`playwright-tests/CONTRIBUTING.md`](../playwright-tests/CONTRIBUTING.md).

---

## 1. What the project is

A hands-on assignment for an Automation & QA role at Akeyless (a secrets-management platform). It has five tasks,
each building on the previous one:

| Task | What | Where |
| --- | --- | --- |
| 1 | Walk through the Akeyless console: auth methods, access roles, item types | `LAB_JOURNAL.md` |
| 2 | Create a static secret and read it with the CLI under a **least-privilege** role (read + list only); prove delete is refused | `LAB_JOURNAL.md` |
| 3 | Run an Akeyless **Gateway** and a **PostgreSQL** database locally with Docker Compose | `docker/` |
| 4 | Create a Postgres **Target** and a **Dynamic Secret**, then a script (SDK) that gets temporary DB credentials and logs in with them | `dynamic-secret-demo/` |
| 5 | A Playwright (TypeScript) end-to-end suite that works with static secrets in the SaaS console | `playwright-tests/` |

## 2. Repository layout and why it is split this way

```
docker/                 Task 3-4  Docker Compose: Postgres + Gateway
dynamic-secret-demo/    Task 4    standalone script (Akeyless SDK + pg)
playwright-tests/       Task 5    the test project
  src/config/             enums, .env reading, identities (who calls the API)
  src/api/                REST client + one class per API area (items)
  src/pages/              Page Objects: one class per console screen
  src/flows/              business flows shared by tests (sign in, create / delete a secret)
  src/test-data/          test data model and cleanup tracker
  src/fixtures/           Playwright fixtures (wiring)
  src/utils/              logger with redaction, name generator
  tests/                  specs: one Feature per file
  scripts/                manual cleanup of leftover test data
docs/                   this document
LAB_JOURNAL.md          dated decisions and hurdles (the "why" history)
.env / .env.example     configuration (the real .env is never committed)
```

**Why separate folders per task?** Each task has different prerequisites. Task 4 needs Docker and a dedicated
least-privilege key; Task 5 must run anywhere with only the console key. We even tried running the Task 4 script as part
of the Playwright run and reverted it, to keep Task 5 free of Docker dependencies.

**Why one shared `.env` at the root?** One place for configuration, one `.env.example` that documents every
variable, and one `.gitignore` rule that keeps secrets out of git.

## 3. What was done, from start to finish

1. **Tasks 1-2 (console and CLI).** Learned the model: *Auth Method* (who you are) + *Access Role* (what you may do, on
   which path) + *Items* (secrets, keys, certificates). Created a static secret, a read+list role and an API key, and
   proved with the CLI that reading works and deleting returns 401. This is the base for everything else:
   every later problem about "401" is a permissions question, not a bug.
2. **Task 3 (Docker).** `docker-compose.yml` with `postgres:16-alpine` (healthcheck `pg_isready`) and the Gateway
   image `akeyless/gateway:latest@sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`.
   That digest is the RepoDigest of the local `akeyless/gateway:latest` image already used by this lab.
   The Gateway waits for the DB to be healthy (`depends_on: service_healthy`).
   Secrets come only from `.env`.
3. **Task 4 (dynamic secret).** Target `lab-postgres-target`, dynamic secret with a 5-minute TTL, a dedicated Gateway
   identity, and a dedicated script identity (`SCRIPT_ACCESS_ID/KEY`). The Gateway allow-list grants that script
   identity only `dynamic_secret`. The script authenticates -> asks the **Gateway** (port 8081) for a temporary user ->
   connects to Postgres -> runs `SELECT current_user`. Optional check that the user is revoked after the TTL.
4. **Task 5 (Playwright)** evolved in steps:
   1. First version: one test, API-key login, create a secret in the UI, verify, delete.
   2. Found that Playwright records `Fill "<key>"` in traces -> built the "secret never reaches the report" mechanism.
   3. Added GitHub/OIDC login and a manual login mode.
   4. Split into scenarios, then into **independent spec files** (see Q&A 6).
   5. Per-test cleanup through the API, plus a cleanup script for leftovers.
   6. Added explicit waits/assertions pattern, enums, identities, Prettier and team conventions.
   7. Tried Allure, removed it (see Q&A 14).

## 4. How a Task 5 test works (the layers)

```
spec (tests/)            reads like a scenario: steps + assertions, no selectors, no HTTP
   |
   +-- fixtures          give the test what it needs: signed-in page, page objects, API clients, tracker
   |
   +-- flows/            "create a secret in the UI", "create via API", "delete what was tracked"
   |
   +-- pages/            Page Objects: locators in one block, actions with waits and assertions
   |
   +-- api/              ItemsApi -> AkeylessHttpClient.call(ApiEndpoint.X, body)
   |
   +-- config/           enums (all fixed names), .env reading, identities
```

Example: *"user creates a static secret in the UI"*
1. Fixture `authenticatedPage` signs in (API-key mode by default).
2. The test builds a unique secret (`PlaywrightSecret-<timestamp>-<id>`) and **registers it in the tracker first**.
3. `ItemsPage.openFolder` -> `openNewItemForm(NewItemOption.STATIC_SECRET)` -> `CreateStaticSecretPage` fills and saves.
4. Assertions: row visible in the folder list (UI) and the stored value equals the typed value (API).
5. After the test, the tracker fixture deletes the secret through the API, even if the test failed.

### Key design elements

- **`src/config/enums.ts`** is the single home of every fixed name: `EnvKey`, `LoginMode`, `AccessIdentity`,
  `ApiEndpoint`, `NewItemOption`, `ConsoleSection`. Members are `UPPER_SNAKE_CASE`.
- **Identities** (`AccessIdentity` + `config/identities.ts`): one API key per party (default, read-only, script,
  gateway). A test acts as another party with `apiClientFor(AccessIdentity.READ_ONLY)`.
- **Waits and assertions** (`BasePage`): `clickWhenReady` (appears -> enabled -> click), `fillAndVerify`,
  `waitForElementWithAssert(locator, timeout, description)`. No sleeps.
- **Selectors**: only inside page objects. Order: `getByRole`/`getByLabel`, then `data-test`.
- **Diagnostics**: screenshot, video and trace are kept only for failed tests; HTML report with a description
  annotation per test.

## 5. How to run

```
# From the repository root, after filling .env:
node scripts/project.mjs setup
node scripts/project.mjs doctor
node scripts/project.mjs run-all --no-report
```

`run-all` order: tool checks, `.env` name checks, dependency checks, Docker start if needed, cleanup, Playwright suite, Dynamic Secret demo.
Expected results: Playwright **11 passed, 0 failed, 0 skipped**; the demo authenticates with the script identity, receives a temporary Postgres user with TTL 5 minutes, and connects to Postgres.
Commands must be run from the repository root. A shell `LOGIN_MODE` that conflicts with `.env` is reported and the command stops.
`GITHUB_PASSWORD` is required only when `LOGIN_MODE=github`.

```
# Playwright-only:
cd playwright-tests
npm test                         # headless
npm run test:headed              # visible browser
npm run report                   # HTML report
npm run cleanup:dry-run          # list leftover test secrets;   npm run cleanup  deletes them
npm run format / typecheck
```

## 6. Security model

- No credentials in code, logs, traces or git. `.env`, `playwright-report/`, `test-results/` are git-ignored.
- Passwords/keys are typed through a one-time page function, not `fill()`, because Playwright writes `fill("<value>")`
  into traces and reports. Scanned traces and the HTML report for the key and the GitHub password: 0 matches.
- The logger redacts registered values and `t-...` tokens. Secret values are masked in logs by default.
- Different identities for different jobs (human, script, gateway, tests): least privilege.
  Playwright uses `AKEYLESS_*` (`deleteTestKey` + `playwright-test-role`). Task 2 uses `TASK2_*`
  (`avishai-api-key` + `task2-readonly-role`). The Gateway uses `GATEWAY_*`. The Dynamic Secret demo uses
  `SCRIPT_*`, and Compose grants that Access ID only `dynamic_secret`.

## 7. Questions you will be asked (and the answers)

**1. Why is API key the default login, and not GitHub OIDC?**
The console's "Access Key" tab is a plain form: no redirect, no 2FA, no CAPTCHA, so it is fast and deterministic and
works in CI. GitHub login can ask for 2FA/device verification and has bot detection. It is still implemented
(`LOGIN_MODE=github`) because the assignment mentions it. Its OIDC link has a one-time `state`, so it is built per run.

**2. Why not use the console's own "Github" tab?**
It looks for an Akeyless *user* linked to the GitHub e-mail; for an identity that exists only as an auth method it ends
on a sign-up page. So the test signs in at github.com and then opens the OIDC login link of the auth method.

**3. Why use the API in a UI test?**
The UI is what we test; the API is how we prepare and verify cheaply. Creating a precondition through the API takes a
second instead of a minute of UI clicks, and it is the only reliable way to clean up. The UI is still used for the
behavior under test (create, list), and API verifies the stored value.

**4. Why Page Objects and fixtures?**
When the console UI changes, there is one place to fix (the Locators block of one page). Fixtures remove repeated setup
and guarantee teardown. Specs stay readable like a scenario.

**5. Why `data-test` only for the "New" button?**
Selector order is role/label first (accessible, close to what a user sees), `data-test` only when the text is
ambiguous: "New" collides with the "What's new" link.

**6. Why is every test independent, and not one shared secret in order?**
The first version shared one secret across five ordered scenarios. It worked but was fragile: a failure had to be
absorbed by "ensure it exists" logic, a restarted worker lost its state (we needed a run id in an environment variable),
and files could not run in parallel. Independent tests, each with its own unique secret, removed all of that, run in
parallel (about 2x faster), and a failure never affects another test.

**7. Why not `test.describe.configure({ mode: "serial" })`?**
Serial mode skips the remaining tests after the first failure. We wanted the opposite: every test reports its own result.

**8. Why does the folder list use scrolling?**
The console list is virtualized: only about 9 rows exist in the DOM. "Is it listed?" therefore means "scroll until the row
appears", with a bounded retry (`expect(...).toPass`). The authoritative "does it exist" check is the API.

**9. Why open the folder by URL instead of clicking through folders?**
The console builds folder URLs as `/items/folder/<base64 of the path>`. It is faster and not affected by animations or
tree state. We still assert that the URL and the toolbar are right.

**10. Why does a secret never go through `fill()`?**
`fill("<value>")` is recorded in traces and reports. `typeSecretWithoutReporting` hands the value to the page via a
one-time function. Login tracing is also paused as a second layer.

**11. Why enums, and why `UPPER_SNAKE_CASE`?**
Fixed names (env variables, endpoints, permissions, menu labels) in one file means no typos, one place to add support
for something new, and autocomplete for everybody. Upper snake case marks them as constants and matches the style of the
environment variables they represent.

**12. Why a separate API class per area and a generic `call`?**
Authentication, JSON, errors are written once in `AkeylessHttpClient`. A new endpoint is an enum member plus one method.

**13. Why unique names and a cleanup script?**
Unique names mean runs never collide, even in parallel. Deleting is done by the tracker fixture after each test; the
script `npm run cleanup` removes leftovers from interrupted runs or runs where delete was not permitted.

**14. Why Playwright's HTML report and not Allure?**
Allure was tried and removed: the built-in report already shows steps, errors, screenshot, video and an embedded trace
viewer, with no extra dependencies or build step. Fewer moving parts for whoever runs it.

**15. Why is the Task 4 script separate from the Playwright suite?**
It needs Docker and its own least-privilege key. We tried making it a Playwright test and reverted, so Task 5 runs on
any machine with only the console key.

**16. Why a dedicated Gateway identity, script identity and test identity?**
Least privilege and traceability: each party can do only its job, and the audit log shows who did what. One leaked key
has a small blast radius.

**17. Why pin versions and the Gateway image digest?**
Reproducibility. Playwright is pinned (browser build must match). The Gateway image is pinned to the RepoDigest of
the local `akeyless/gateway:latest` image already used by this lab:
`akeyless/gateway:latest@sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`.

**18. Why Docker Compose with a healthcheck?**
The Gateway needs the database to accept connections; `pg_isready` plus `depends_on: service_healthy` makes startup
order reliable instead of "sleep and hope".

**19. Why does the log show `valu***(26 chars)` for the secret value?**
The rules forbid logging secret payloads. The value is a random throw-away test value, so `LOG_SECRET_VALUES=true`
can reveal it deliberately, never the access key.

**20. Why Prettier and CONTRIBUTING.md?**
Same style and same rules for every engineer: reviews are about logic, not formatting.

## 8. Known limitations (be honest about them)

- **Least-privilege console.** The Playwright api-key identity sees Home, Items and Gateways only. Admin sidebar
  sections are asserted as absent. The key cannot list its own Access Role.
- **Many leftover secrets** make the virtualized list slow to scroll; keep the folder small.
- **GitHub login** is not suitable for unattended CI (2FA, bot detection).
- Keys that were exposed during development were rotated. Current values live only in the local `.env`.
- The read-only negative test uses `TASK2_ACCESS_ID/KEY` (`avishai-api-key` + `task2-readonly-role`).

## 9. How to extend

- New console option -> add to `NewItemOption`, a page object for its form, a spec.
- New API call -> `ApiEndpoint` member + method in an `*Api` class.
- New party -> `AccessIdentity` + row in `identities.ts` + two `EnvKey`s.
- Regression suite -> CRUD plus negative tests (read-only identity, invalid key -> 401, missing permissions -> 401/403),
  run in CI with `CI=true` (retries, 2 workers), publish `playwright-report/` as an artifact.
