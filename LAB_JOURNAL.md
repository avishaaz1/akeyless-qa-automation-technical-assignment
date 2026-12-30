# Lab journal

Dated record of decisions, failures, root causes and lessons. Secret values, Access IDs, Access Keys, passwords, tokens and session IDs are not stored here.

## Task 1 – Akeyless Console (UI) Walkthrough
- **Status:** Completed
- **Workspace Path:** `/Candidate GitHub Access/login/avishaaz1/`
- **Access Method:** Authenticated via GitHub (`Akeyless GitHub Authentication`)

### Key Concepts Covered
1. **Authentication Methods (`Users & Auth Methods`):**
   - Mechanisms for users and machines/workloads to prove their identity to Akeyless (e.g., API Key, GitHub OIDC, AWS IAM, Azure AD, K8s, LDAP, SAML).
   - Used in Task 2 to create an API Key (`p-xxxxxxxx`) for CLI access.
2. **Access Roles (`Access Roles`):**
   - RBAC layer defining **what** an authenticated identity can do (**Permissions:** `Read`, `List`, `Create`, `Update`, `Delete`) and **where** (**Path/Rules**).
   - Associated with Auth Methods to enforce Least Privilege.
3. **Secret & Item Types (`Items`):**
   - **Static Secret:** Fixed key-value or file secrets (e.g., `MySecret`).
   - **Dynamic Secret:** Just-in-time (JIT), temporary credentials generated on demand with automatic expiration (used in Tasks 3–4 for PostgreSQL).
   - **Rotated Secret:** Automatically rotated credentials for long-lived accounts.
   - **Certificates & Keys:** Encryption Keys (DFC), SSH Cert Issuers, PKI Cert Issuers.

## Task 2 – Static Secret & CLI (Least Privilege)
- **Status:** Completed
- **Secret Path:** `/Candidate GitHub Access/login/avishaaz1/MySecret`
- **Auth Method:** API Key (`p-xxxxxxxx`). The Access Key is stored only in local `.env`.
- **Access Role (original Task 2):** `my-cli-role` with `Read` + `List` permissions only on `MySecret`. Later split into `task2-readonly-role`; see the 2026-12-30 Task 2 role-split note.

### Verification Results
1. **Positive Test (Read via CLI):**
   - Command: `akeyless get-secret-value --name "/Candidate GitHub Access/login/avishaaz1/MySecret"`
   - Result: Passed — retrieved the expected value (redacted).
2. **Negative Test (Delete without permission – Least Privilege):**
   - Command: `akeyless delete-item --name "/Candidate GitHub Access/login/avishaaz1/MySecret"`
   - Result: Blocked as expected — `401 Unauthorized` (`UnauthorizedAccess`), confirming the Access Role enforces `Read + List` only and does not allow deletion.
   - Audit Log: the blocked attempt is logged and traceable.

### Troubleshooting & Notes
- Downloaded the Akeyless CLI binary from the official S3 URL after a PowerShell download returned 404.
- Kept the CLI binary outside the Git repository.

## Repo setup – 2026-12-21
- **Status:** Completed
- **Remote:** `avishaaz1/akeyless-qa-automation-technical-assignmen` (the GitHub name is missing the final `t` in "assignment").
- `.env` stays on disk only. `.gitignore` excludes it, Playwright reports, and auth-state files.
- The access id in this journal is the placeholder `p-xxxxxxxx`; the real id remains in `.env`.

## Task 3 – Akeyless Gateway + PostgreSQL (Docker Compose) – 2026-12-21
- **Status:** Completed (containers up; Gateway-to-Akeyless authentication is checked in Task 4)
- **Compose file:** `docker/docker-compose.yml`

### Versions
- `postgres:16-alpine`
- Historical Task 3 image (2026-12-21): `akeyless/base@sha256:583af9ca4965a767d95c244db18b72ecc0a74fe9a6231fe2d5b3e6e1cea9943e` (image built 2026-11-17). That digest belonged to the earlier `akeyless/base` experiment and was set through `GATEWAY_IMAGE_TAG`. It is not the image in the current compose file. Task 4 moved the Gateway to `akeyless/gateway`; on 2026-12-30 compose was pinned to the RepoDigest of the local `akeyless/gateway:latest` image already used by the lab.

### Commands
```
docker compose -f docker/docker-compose.yml --env-file .env config --images
docker compose -f docker/docker-compose.yml --env-file .env up -d
docker compose -f docker/docker-compose.yml --env-file .env ps
docker exec lab-postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose -f docker/docker-compose.yml --env-file .env down
```

### Decisions
- Postgres has a `pg_isready` healthcheck. The Gateway uses `depends_on: condition: service_healthy`, so it starts only after the DB accepts connections.
- Both services share the `akeyless-lab` network. The Gateway reaches the DB at `postgres:5432`.
- Secrets come only from `.env` (`${VAR:?msg}` fails fast when one is missing). The Gateway later used a dedicated `GATEWAY_ACCESS_ID/KEY` identity.
- Ports: 8000, 8080, 8081, 18888 (Gateway) and 5432 (Postgres).
- Default teardown keeps volumes. `down -v` is used only when a clean database is explicitly requested.

### Hurdles
1. `--env-file ../.env` only works from `docker/`. Run from the repo root it pointed outside the repository. Fix: run from the root with `-f docker/docker-compose.yml --env-file .env`. The current one-click command is `node scripts/project.mjs docker-up`.
2. Docker Desktop on Windows needs WSL 2. `docker` commands failed with a `dockerDesktopLinuxEngine` pipe error until WSL 2 was installed and the machine was restarted.
3. Image pin validation: `GATEWAY_IMAGE_TAG` must contain only the digest. `docker compose config --images` is the check that the resolved image is the intended one.

### Evidence (redacted)
- `ps`: `lab-postgres` Up (healthy); `lab-akeyless-gateway` Up.
- `pg_isready`: `/run/postgresql:5432 - accepting connections`.
- Gateway log (filtered for errors): `supervisord started`, `READY`, no errors or auth failures.
- Ports 8000, 8080, 8081, 18888 and 5432 reachable from the host.
- No secret values were printed or stored in this journal.

## Task 4 – Target + Dynamic Secret + SDK script – 2026-12-23
- **Status:** Completed. A Postgres Target and Dynamic Secret exist, and the SDK script fetches temporary DB credentials and logs in with them.
- **Script:** `dynamic-secret-demo/src/index.ts` (Akeyless JS SDK `akeyless` + `pg`).

### Flow
1. Local Gateway + Postgres via Docker Compose (Task 3), Gateway registered as `avishai-local-gw` (Healthy).
2. Target `lab-postgres-target` (host `postgres`, port 5432, DB `demo_db`), created from the console.
3. Dynamic Secret `dynamicSecretAvishai` (PostgreSQL, TTL 5 min) on that Target through the Gateway (CLI: `dynamic-secret create postgresql`).
4. Machine auth: dedicated script API Key from `.env`. The script authenticates, requests the dynamic secret from the Gateway, connects to Postgres with the returned temporary user and runs `SELECT current_user`.
5. Optional expiry check (`VERIFY_EXPIRY=true`): wait for the TTL, then confirm the login is rejected.

### Reproducible commands (placeholders for secrets)
Target, executed in the console: **Targets → New → PostgreSQL**, name `lab-postgres-target`, location `/Candidate GitHub Access/login/avishaaz1`, host `postgres`, port `5432`, DB `demo_db`, username/password from `POSTGRES_USER` / `POSTGRES_PASSWORD`, Gateway `avishai-local-gw`. A CLI target-create command is an equivalent only; it was not the command that was run.

Dynamic Secret, created with the CLI through Gateway URL `http://localhost:8000`, TTL `5m`:
- name `/Candidate GitHub Access/login/avishaaz1/dynamicSecretAvishai`
- target `/Candidate GitHub Access/login/avishaaz1/lab-postgres-target`
- creation SQL: `CREATE ROLE "{{name}}" WITH LOGIN PASSWORD '{{password}}'; GRANT CONNECT ON DATABASE demo_db TO "{{name}}";`
- revocation SQL: `DROP OWNED BY "{{name}}"; DROP ROLE IF EXISTS "{{name}}";`

SDK fetch: `dynamic-secret-demo` reads `SCRIPT_ACCESS_ID/KEY`, `DYNAMIC_SECRET_NAME` and `AKEYLESS_GATEWAY_API_URL` (`http://localhost:8081`), then connects to Postgres on `localhost:5432` and runs `SELECT current_user`. Expiry: `$env:VERIFY_EXPIRY = 'true'; npm start`. Cleanup: Gateway revokes the temporary user after the TTL; lab teardown is `docker compose down` (volumes kept); the Target and Dynamic Secret stay in Akeyless until deleted in the console. Passwords and tokens are not recorded here.

### Decisions
- Gateway image changed to `akeyless/gateway:latest` with a dedicated Gateway identity (`GATEWAY_ACCESS_ID/KEY`). The old `akeyless/base` image and the console wizard command (no identity) left the Gateway "Inactive" with `cluster admin is invalid`. On 2026-12-30 the same local image was pinned by RepoDigest.
- `ALLOWED_ACCESS_PERMISSIONS` (JSON) lets the script identity use the Gateway. Without it: `NotAllowedForThisGateway`. The Access ID comes from `.env`.
- Dynamic secrets are requested from the Gateway API v2 on port 8081, not the SaaS API and not the console port 8000 (8000 answers 404 to API calls).
- Separate identities for separate jobs: Gateway identity vs. script identity vs. Playwright test identity vs. human (console) user.

### Hurdles
1. Local console login failed with "Authentication failed": the sign-in page opens on the Email tab, Access ID/Key belong on the **Access Key** tab.
2. "You are not authorized to create Items at this location": permissions are per object type (Items, Targets, Roles) and come from Access Roles. The API key started with read/list only on Items. Fixed by editing the Role.
3. `403 missing read/list permissions on target ... for access id <gateway>`: the Gateway's own identity must read the Target, so the Role needed a **Targets** rule and an association with the Gateway key.
4. `invalid input syntax for type timestamp: "{{expiration}}"`: `{{expiration}}` is not substituted for PostgreSQL. TTL enforcement is done by the Gateway through the revocation statement.
5. Revocation failed with "role cannot be dropped because some objects depend on it": needs `DROP OWNED BY "{{name}}"` before `DROP ROLE`.
6. `syntax error at or near "-"`: Windows PowerShell 5.1 strips double quotes when calling native programs, so `"{{name}}"` reached SQL unquoted. Fix: escape the quotes before calling the CLI.

### Evidence (redacted)
- Script output: `1. Authenticated`, `2. Got temporary DB user tmp_Candidate_GitH_<access-id>_<suffix> (TTL 5 min)`, `3. Connected to Postgres as: <same user>`.
- Passwords and tokens are never printed.

## Task 5 – Playwright E2E for Static Secret – 2026-12-23

**Flow:** API-key login (console "Access Key" tab) -> open candidate folder -> create Static Secret with unique name -> assert it is listed in the UI -> assert via REST API that it exists and the value matches -> teardown deletes it via API (fixture, runs even on failure).

**Decisions**
- Login per test (API Key, not OIDC/SSO): no 2FA/CAPTCHA, scoped and rotatable key. `storageState` reuse was tried and dropped: the console session is not restored from it.
- Structure: POM (`pages/`), reusable flows + `CreatedSecretsTracker`, fixtures with guaranteed cleanup, small REST client for verification and teardown.
- The console exposes `data-test` hooks, so `testIdAttribute: "data-test"`; used only for the toolbar "New" button (text collides with "What's new"). Everything else is role/label based.
- Folder opened by deep link `/items/folder/<base64 path>` instead of clicking through folders.
- Secret values are compared as booleans so assertion failures never print them.

**Hurdles**
1. `Fill "<key>"` is recorded as the step title in traces and the HTML report. Pausing the trace chunk during login was not enough (the runner's own `test.trace` still had it). Fix: pass the key to the page through a one-time `exposeFunction` and set the field in `evaluate`. Verified by scanning trace and report: 0 matches.
2. Cleanup returned 401: the API key lacked **delete** on Items (create/update worked). Needs "Delete" on the Items rule of the Access Role. Cleanup failures are logged and annotated, not hidden.
3. Leftover test secrets remained in the candidate folder until delete was granted. Later cleanup runs removed them; the final dry-run found 0 leftovers.
4. `getByRole("button", { name: "New" })` was ambiguous with "What's new" -> `getByTestId("new-item-button")`.

### Update 2026-12-24 – Task 5 split into scenarios, GitHub/OIDC login

**Decisions**
- Spec is now a Feature with 5 scenarios (create in UI, list in UI, fetch value to log, grant delete, delete). `mode: "default"` keeps order but does not skip later scenarios after a failure (unlike `serial`).
- After a failure Playwright restarts the worker, so module state is lost. The suite secret's name/value were derived from a run id stored in `process.env.TEST_RUN_ID`. This shared-secret design was later removed when tests became independent.
- GitHub login: console "Github" tab ended on the sign-up page because that identity existed as an auth method, not as an Akeyless user. Working path: sign in at github.com/login, then open `auth.akeyless.io/oidc-login?access_id=<OIDC auth method>&redirect_uri=<console>/login-oidc`. The link has a one-time `state`, so it is built per run; the access id lives in `.env`.
- Secret value in the log: masked by default, `LOG_SECRET_VALUES=true` prints the (random, throw-away) value.

**Hurdles**
1. Folder list is virtualized (~9 DOM rows). With 14+ items the new row was not in the DOM; the "Filter by name" box did not help. Fix: scroll the list with the mouse wheel until the row appears.
2. `delete` had been added as a *role-rule* on a mistyped path (`MySecrect1/*`), not in the *item-rule* for the folder, so `delete-item` returned 401. The key also cannot call `set-role-rule` on its own role (401). Lesson: item operations need the item-rule on the exact path.
3. Playwright 1.66 needs `chromium-1260`; the pinned version is `1.66.1` to avoid a mismatch with the installed browser.

### Update 2026-12-24 (2) – Task 5 refactor, cleanup script, one-click run

**Decisions**
- Split into small, named modules: `api/` (http client, items), `pages/` (Base, Login, Items, CreateStaticSecret), flows and test data, `scripts/cleanupTestSecrets.ts`. Each file has English purpose comments; no duplicated error handling.
- `npm run cleanup` / `cleanup:dry-run` is the documented cleanup path (Task 5d) for runs that were interrupted or lacked delete rights.
- Folder-local launchers `playwright-tests/run-tests.cmd` / `run-tests.sh` create `.env` from the template on first run, install, run tests, open the report. Project-wide setup later moved to the repository root.

**Verification**
- Re-scanned all 5 `trace.zip` (run with `--trace on`) and `playwright-report/` for the Access Key and the GitHub password after the refactor: 0 matches.
- Run result (api-key mode): scenarios 1-3 pass; 4 (`set-role-rule`) and 5 (`delete-item`) fail with 401 until **Delete** is added to the item-rule on `/Candidate GitHub Access/login/avishaaz1/*`.
- Sample log line: `Value of PlaywrightSecret-<run id>: valu***(26 chars)`.

### Update 2026-12-24 (3) – Allure report, per-scenario cleanup, locators in one place

**Decisions**
- Added `allure-playwright` 3.16.0 (reporter) and `allure` 3.34.1 (CLI, runs on Node, no Java). Playwright HTML report was kept.
- Cleanup ran after every scenario (`afterEach`, API `delete-item`); the next scenario re-created the secret in its precondition.
- Locators: each page object has a "Locators" block at the top and no selector is used outside `pages/`. The GitHub sign-in selectors moved to their own `GitHubLoginPage`.

**Verification**
- Allure results and report scanned for the Access Key and the GitHub password: 0 matches.
- Run result unchanged after the refactor: 1-3 pass, 4-5 fail with 401 (Delete not yet granted in the item-rule).

### Update 2026-12-24 (4) – Task 5 split into independent spec files

**Decisions**
- One spec file per feature: `create-static-secret`, `read-static-secret`, `delete-static-secret`, `role-permissions`. Each test builds its own uniquely named secret, so there is no shared state, no ordering, and the files run in parallel workers (run time ~3.6 min -> ~1.8 min).
- Because tests no longer share a secret, the run-id machinery (`TEST_RUN_ID`, suite name/value, `ensureSecretExists`) was removed. Preconditions use `createSecretViaApi`; cleanup is the `createdSecretsTracker` fixture (runs after every test, passed or failed).
- Failure diagnostics were already on: screenshot, trace and video are kept for failed tests only.

**Verification**
- Run (api-key mode): create, read x2 pass; role-permissions (`set-role-rule`) and delete fail with 401 until Delete is granted in the item-rule.

### Update 2026-12-24 (5) – Allure removed

**Decision:** Allure was tried (see update 3) and removed again. The built-in Playwright HTML report already covers the assignment ("HTML report"): steps, errors, screenshot, video and an embedded trace viewer, with no extra dependencies or build step.

### Update 2026-12-24 (6) – Task 4 stays a separate script

**Decision:** running the Task 4 dynamic-secret script as part of the Playwright run was tried and reverted. Task 4 (`dynamic-secret-demo`, `npm start`) needs the local Docker lab and its own least-privilege key, while Task 5 should run anywhere with only the console key.

### Update 2026-12-24 (7) – Test names, descriptions, explicit waits/asserts

**Decisions**
- Test titles now state the behavior under test. Each test has a comment block and a `description` annotation.
- Every UI interaction follows one pattern in `BasePage`: `clickWhenReady` and `fillAndVerify`. No sleeps.

**Hurdle**
- One parallel run failed to find the new row: the folder had 25+ leftover test secrets (delete was not granted yet), so scrolling the virtualized list was slow under 3 parallel logins. Mitigation: list search timeout 60 s, test timeout 120 s. Real fix: grant Delete, run cleanup, keep the folder small. Final cleanup dry-run found 0 leftovers.

### Update 2026-12-26 – Enums, identities, team conventions

**Decisions**
- `src/config/enums.ts` is the single home of every fixed name.
- API access: all calls go through `AkeylessHttpClient.call(ApiEndpoint.X, body)`.
- Different keys for different parties: `AccessIdentity` + `config/identities.ts`. First use: negative test "a read-only identity is refused when it tries to create a secret".
- One style for everyone: Prettier, `.editorconfig`, and `playwright-tests/CONTRIBUTING.md`.

**Hurdle**
- `env.ts` and `identities.ts` needed the same helpers; importing each other would be circular, so the helpers and the `.env` loading moved to `envReader.ts`.

**Verification:** typecheck and format check pass; suite result unchanged (create/read pass, role-permissions and delete fail with 401 until Delete is granted, the read-only test is skipped).

### Update 2026-12-27 – Enum members upper-case, hand-over documents
- All enum members in `src/config/enums.ts` renamed to `UPPER_SNAKE_CASE` (values unchanged).
- Added `docs/PROJECT_OVERVIEW.en.md`. A Hebrew overview was planned; the 2026-12-30 documentation note records that the broken links were removed and the Hebrew overview was not created.

### Update 2026-12-27 - Folder split: common/ replaced by flows/ and test-data/
- `src/common/` was a vague name that overlapped with `utils/`. Split by responsibility: `src/flows/`, `src/test-data/`, `src/utils/`.
- Imports, README, CONTRIBUTING and the overview document updated. Typecheck and format check pass.

### Update 2026-12-27 - Coding standards and maintainability rules
- `.cursor/rules/akeyless-assignment.mdc` and `playwright-tests/CONTRIBUTING.md` record the repository map, file-edit rules, locator rules, banned methods, reuse table and naming conventions.
- Why: one source of truth keeps the project maintainable and reviewable.

### Update 2026-12-27 - ConsoleSection put to use: left-menu navigation tests
- Added `pages/ConsoleNavigationPage.ts` and `tests/console-navigation.spec.ts`. Routes were read from the live console: /home, /items, /auth-methods, /access-roles, /targets, /gateways.
- Hurdle: with 4 parallel workers the console sometimes did not render the sign-in page in time. `BasePage.goto` now waits for `domcontentloaded`; readiness is still proven by element assertions.
- Delete permission was still missing at this date: `delete-item` and `set-role-rule` returned 401.

### Update 2026-12-28 - Waiting times in an enum, delete-permission tests, probe findings
- **Waiting times:** measured the live console. Values now live in the `Timeout` enum in `src/config/enums.ts`.
- **Hurdle:** with 4 workers the console sometimes answered "Authentication failed." to a valid key. `LoginPage` now waits for the menu or that message and fails at once; default workers set to 2.
- **Delete permission test:** temporary role/key helpers were added, then later removed as redundant with the core delete test and the Task 2 negative test.
- **Probe finding:** the then-available keys could create a role and an API-key auth method and associate them, but `set-role-rule` and every delete returned 401. The probe API keys and Access Roles could not be deleted through the API with those keys. During final cleanup they were removed in the Akeyless console.

### Update 2026-12-30 - Recheck of delete permission
- Rechecked delete. The default test key still authenticated, but the item-rule on the candidate folder was still `read, list, update, create` (no `delete`).
- Run (api-key mode): `delete-static-secret` failed with HTTP 401 on `delete-item`; `role-permissions` failed with HTTP 401 on `set-role-rule`.
- `npm run cleanup:dry-run` listed 41 leftover `PlaywrightSecret-*` items. Those leftovers were later removed after delete was granted. The final dry-run found 0 leftovers.

### Update 2026-12-30 - Tests and cleanup moved to deleteTestKey
- New folder for the delete-capable key: `CANDIDATE_PATH=/Candidate GitHub Access/login/avishaaz1/deleteTestKey`.
- `ItemsPage.expectSecretNotListed` now accepts an empty folder (no item rows).
- Run with the key then in `.env`: create + read passed under the new path. Delete still HTTP 401. Live role dump: item-rule was still `/Candidate GitHub Access/login/avishaaz1/*` = `read,list,update,create`. The new `delete` capability was on a **role-rule** for `/.../deleteTestKey/*`, which does not allow `delete-item`. Cleanup dry-run found 4 leftovers in `deleteTestKey`. Those leftovers were later removed; the final dry-run found 0 leftovers.

### Update 2026-12-30 - Suite pointed at playwright-tests and playwright-test-role
- Console (manual, not changed in code): dedicated Playwright auth method, new role `playwright-test-role` with item-rule `/Candidate GitHub Access/login/avishaaz1/playwright-tests/*` (recursive; create/read/update/delete/list). Task 2/3 identities were left unchanged at that moment.
- Code/config: `CANDIDATE_PATH` default now `/.../playwright-tests`; `ACCESS_ROLE_NAME` now `/.../playwright-test-role`. `LOGIN_MODE` set to `api-key`.
- Cleanup and the full suite were run only after `.env` held the dedicated Playwright identity.

### Update 2026-12-30 - Cleanup and full suite with the dedicated Playwright identity
- `.env` names verified once each: `AKEYLESS_ACCESS_ID/KEY`, `GATEWAY_ACCESS_ID/KEY`, `TASK2_ACCESS_ID/KEY`. No `GITHUB_PASSWORD`. The read-only fixture accepts `TASK2_*` (aliases `READONLY_*`).
- `npm run cleanup`: found 4 leftovers under `/.../playwright-tests`, deleted 4, failed 0. After the suite, cleanup found 0 leftovers.
- Full suite (`LOGIN_MODE=api-key`, 5.5m): 7 passed, 5 failed, 2 skipped.
- Passed: Home, Items, Gateways navigation; create; read list; read value; delete.
- Failed: navigation to Users & Auth Methods, Access Roles, Targets (those links are not in the least-privilege sidebar). Role-permissions: `Role not found: playwright-test-role` (`list-roles` does not return that role to this key). Read-only negative test: create was not refused.
- Skipped: both `delete-permission` tests (`ROLE_ADMIN_*` not set).
- Lesson: a least-privilege suite must assert the permissions the identity actually has, and the Task 2 identity must be a true read-only key.

### Update 2026-12-30 - Task 2 role split and least-privilege suite
- Console (manual, not changed in code): created `task2-readonly-role` with one Items rule, Read + List only on `/Candidate GitHub Access/login/avishaaz1/MySecret`. Associated `avishai-api-key` with `task2-readonly-role` and removed it from `avishai-role`. `gateway-lab-key` remains on `avishai-role`, which is now Gateway-only. No extra permissions were granted to make tests pass.
- Suite design: in `api-key` mode, navigation asserts that Home, Items and Gateways open and that Users & Auth Methods, Access Roles and Targets are absent. Admin navigation remains only for `github` / `manual` modes. The role-permissions file no longer calls `list-roles`. Delete is verified by the create and delete tests. The optional `delete-permission` tests and the unused ROLE_ADMIN helpers were removed.
- Intermediate full runs after that design change still failed on console sign-in throttling and on the empty-folder UI check. `ItemsPage.expectSecretNotListed` now treats both the "This folder is empty" heading and an empty table (no item rows) as not listed.
- Cleanup before the passing run: found 0 leftovers under `/.../playwright-tests`. After the suite, cleanup again found 0 leftovers.
- Full suite (`LOGIN_MODE=api-key`, 2026-12-30, 3.8m): **11 passed, 0 failed, 0 skipped**.
- Passed: permitted navigation (Home, Items, Gateways); admin sections absent; create; read list; read value; delete; Task 2 read-only create refused.
- Redacted sample output saved in `docs/playwright-suite-run-2026-12-30.md`. The HTML report stays local. A scan of that report found none of the Access ID / Access Key values from `.env`.

### Update 2026-12-30 - Documentation and Gateway digest pin
- `.env.example` lists `GATEWAY_ACCESS_ID/KEY` and uses clearly fake placeholders. Variable groups: `AKEYLESS_*` Playwright test identity, `GATEWAY_*` Gateway identity, `TASK2_*` Task 2 read-only identity.
- `docker image inspect akeyless/gateway:latest` reported RepoDigest `sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`. The running lab container already used that same image id. `docker/docker-compose.yml` is pinned to that digest.
- Broken Hebrew overview links were removed from `README.md` and `docs/PROJECT_OVERVIEW.en.md`. The Hebrew overview file was not created.
- Root README describes a fresh-clone Playwright run, including `TASK2_*` as required for a complete suite with no skipped tests.

### Update 2026-12-30 - One-click project setup
- Added `scripts/project.mjs` as the cross-platform entry point (`setup`, `doctor`, `run-all`, test/cleanup/docker/demo commands) plus root wrappers `setup.cmd` / `setup.sh` and `run-all.cmd` / `run-all.sh`.
- Setup copies `.env.example` to `.env` only when `.env` is missing, never overwrites an existing `.env`, and reports incomplete variable names only. `--tests-only` skips Docker and the demo.
- `doctor` is read-only. `docker-down` keeps volumes unless `--volumes` is passed. Cleanup stays scoped to `CANDIDATE_PATH`.
- VS Code launch and task entries were added in `.vscode/`. Setup does not create Akeyless identities, roles, the Target or the Dynamic Secret.

### Update 2026-12-30 - Final identity model and verification
- Key rotation was completed. Current Access IDs and Access Keys live only in the local `.env`. This journal keeps placeholders only.
- Final identity model:
  - Playwright: `AKEYLESS_ACCESS_ID/KEY` (`deleteTestKey` + `playwright-test-role` on `/.../playwright-tests`).
  - Task 2: `TASK2_ACCESS_ID/KEY` (`avishai-api-key` + `task2-readonly-role`, Read + List on `MySecret` only).
  - Gateway: `GATEWAY_ACCESS_ID/KEY` (`gateway-lab-key` on Gateway-only `avishai-role`).
  - Dynamic Secret demo: dedicated `SCRIPT_ACCESS_ID/KEY`.
- `docker/docker-compose.yml` grants `ALLOWED_ACCESS_PERMISSIONS` to `SCRIPT_ACCESS_ID` with only `dynamic_secret`. The Playwright test identity is not on that allow-list and does not receive Gateway admin rights.
- Probe API keys and Access Roles were removed in the Akeyless console during final cleanup.
- `doctor` passed fully.
- `run-all --no-report` passed: tools, env, dependencies, docker-up, cleanup, test, demo.
- Dynamic Secret demo with the dedicated script identity: authenticated, received a temporary Postgres user with TTL 5 minutes, and connected to Postgres successfully.
- Playwright cleanup dry-run found 0 leftovers.
- Full Playwright suite (`LOGIN_MODE=api-key`, 2026-12-30, 3.3m): **11 passed, 0 failed, 0 skipped**. See [run results](docs/playwright-suite-run-2026-12-30.md).
- One-click commands must run from the repository root. A shell `LOGIN_MODE` that conflicts with `.env` is reported. `GITHUB_PASSWORD` is required only for `LOGIN_MODE=github`. `docker-up` requires `SCRIPT_ACCESS_ID` because Compose interpolates that Access ID into the Gateway allow-list.
