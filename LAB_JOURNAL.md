## Task 1 – Akeyless Console (UI) Walkthrough
- **Status:** Completed
- **Workspace Path:** `/Candidate GitHub Access/login/avishaaz1/`
- **Access Method:** Authenticated via GitHub (`Akeyless GitHub Authentication`)

### Key Concepts Covered (Ready for Demo)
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
- **Auth Method:** API Key (`p-xxxxxxxx`, Access Key stored locally in `.env` – `<REDACTED>`)
- **Access Role:** `my-cli-role` with `Read` + `List` permissions only on `MySecret`

### Verification Results
1. **Positive Test (Read via CLI):**
   - Command: `akeyless get-secret-value --name "/Candidate GitHub Access/login/avishaaz1/MySecret"`
   - Result: Passed — retrieved expected value (`<REDACTED>`).
2. **Negative Test (Delete without permission – Least Privilege):**
   - Command: `akeyless delete-item --name "/Candidate GitHub Access/login/avishaaz1/MySecret"`
   - Result: Blocked as expected — `401 Unauthorized` (`UnauthorizedAccess`), confirming the Access Role enforces `Read + List` only and does not allow deletion.
   - Audit Log: Verified the blocked attempt is logged and traceable by `session_id` (`<redacted-session-id>`).

### Troubleshooting & Notes
- Downloaded `akeyless.exe` directly via `curl.exe` from the official S3 binary URL (`.exe` suffix) after PowerShell `iwr` returned 404.
- Moved binary to `C:\Users\rafia\.akeyless\bin\akeyless.exe` to keep the Git repository clean.

## Repo setup – 2026-12-21
- **Status:** Completed
- **Remote:** `avishaaz1/akeyless-qa-automation-technical-assignmen` (the GitHub name is missing the final `t` in "assignment").
- `.env` stays on disk only. `.gitignore` excludes it, Playwright reports, and auth-state files.
- Local history was rewritten before the first push so the access key is not in the published commits. The access id in this journal is the placeholder `p-xxxxxxxx`; the real id remains in `.env`.

## Task 3 – Akeyless Gateway + PostgreSQL (Docker Compose) – 2026-12-21
- **Status:** Completed (containers up; Gateway-to-Akeyless authentication is checked in Task 4)
- **Compose file:** `docker/docker-compose.yml`

### Versions
- `postgres:16-alpine`
- Historical Task 3 image (2026-12-21): `akeyless/base@sha256:583af9ca4965a767d95c244db18b72ecc0a74fe9a6231fe2d5b3e6e1cea9943e` (image built 2026-11-17). That digest belonged to the earlier `akeyless/base` experiment and was set through `GATEWAY_IMAGE_TAG`. It is not the image in the current compose file. Task 4 moved the Gateway to `akeyless/gateway`; on 2026-12-30 compose was pinned to the RepoDigest of the local `akeyless/gateway:latest` image already used by the lab.

### Commands
```powershell
docker compose -f docker/docker-compose.yml --env-file .env config --images   # validate + resolved images
docker compose -f docker/docker-compose.yml --env-file .env up -d
docker compose -f docker/docker-compose.yml --env-file .env ps
docker exec lab-postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose -f docker/docker-compose.yml --env-file .env down -v           # teardown
```

### Decisions
- Postgres has a `pg_isready` healthcheck. The Gateway uses `depends_on: condition: service_healthy`, so it starts only after the DB accepts connections.
- Both services share the `akeyless-lab` network. The Gateway reaches the DB at `postgres:5432`.
- Secrets come only from `.env` (`${VAR:?msg}` fails fast when one is missing). `AKEYLESS_ACCESS_ID/KEY` are mapped to the `ADMIN_ACCESS_ID/KEY` names the Gateway expects, so credentials are not duplicated.
- Ports: 8000, 8080, 8081, 18888 (Gateway) and 5432 (Postgres).

### Hurdles
1. `--env-file ../.env` only works from `docker/`. Run from the repo root it pointed to `Avishai\.env`, which does not exist. Fix: run from the root with `-f docker/docker-compose.yml --env-file .env`.
2. Docker Desktop on Windows needs WSL 2. `docker` commands failed with a `dockerDesktopLinuxEngine` pipe error until `wsl --install` was run as Administrator and the PC was restarted.
3. Ubuntu first-run rejected a username with uppercase letters (lowercase, digits, `_` and `-` only).
4. When pinning the image, a whole terminal output line was pasted into `GATEWAY_IMAGE_TAG` and corrupted the value. Fixed by using only the digest, then re-checked with `config --images`.

### Evidence (redacted)
- `ps`: `lab-postgres` Up (healthy); `lab-akeyless-gateway` Up.
- `pg_isready`: `/run/postgresql:5432 - accepting connections`.
- Gateway log (filtered for errors): `supervisord started`, `READY`, no errors or auth failures.
- Ports 8000, 8080, 8081, 18888 and 5432 reachable from the host.
- No secret values were printed or stored in this journal.

### Open items
- Confirm the official Gateway health endpoint and the `ADMIN_ACCESS_*` variable names against the Akeyless docs.
- Update (Task 4): the Gateway image/variables changed, see the Task 4 section below.

## Task 4 – Target + Dynamic Secret + SDK script – 2026-12-23
- **Status:** Completed. A Postgres Target and Dynamic Secret exist, and the SDK script fetches temporary DB credentials and logs in with them.
- **Script:** `dynamic-secret-demo/src/index.ts` (Akeyless JS SDK `akeyless` + `pg`).

### Flow (what I built, in order)
1. Local Gateway + Postgres via Docker Compose (Task 3), Gateway registered as `avishai-local-gw` (Healthy).
2. Target `lab-postgres-target` (host `postgres`, port 5432, DB `demo_db`), created from the console.
3. Dynamic Secret `dynamicSecretAvishai` (PostgreSQL, TTL 5 min) on that Target through the Gateway (CLI: `dynamic-secret create postgresql`).
4. Machine auth: API Key (Access ID + Key from `.env`). The script authenticates, requests the dynamic secret from the Gateway, connects to Postgres with the returned temporary user and runs `SELECT current_user`.
5. Optional expiry check (`VERIFY_EXPIRY=true`): wait for the TTL, then confirm the login is rejected.

### Reproducible commands (placeholders for secrets)
Target, executed in the console: **Targets → New → PostgreSQL**, name `lab-postgres-target`, location `/Candidate GitHub Access/login/avishaaz1`, host `postgres`, port `5432`, DB `demo_db`, username/password from `POSTGRES_USER` / `POSTGRES_PASSWORD`, Gateway `avishai-local-gw`. A CLI target-create command is an equivalent only; it was not the command that was run.

Dynamic Secret, created with the CLI through Gateway URL `http://localhost:8000`, TTL `5m`:
- name `/Candidate GitHub Access/login/avishaaz1/dynamicSecretAvishai`
- target `/Candidate GitHub Access/login/avishaaz1/lab-postgres-target`
- creation SQL: `CREATE ROLE "{{name}}" WITH LOGIN PASSWORD '{{password}}'; GRANT CONNECT ON DATABASE demo_db TO "{{name}}";`
- revocation SQL: `DROP OWNED BY "{{name}}"; DROP ROLE IF EXISTS "{{name}}";`

SDK fetch: `dynamic-secret-demo` reads `SCRIPT_ACCESS_ID/KEY`, `DYNAMIC_SECRET_NAME` and `AKEYLESS_GATEWAY_API_URL` (`http://localhost:8081`), then connects to Postgres on `localhost:5432` and runs `SELECT current_user`. Expiry: `$env:VERIFY_EXPIRY = 'true'; npm start`. Cleanup: Gateway revokes the temporary user after the TTL; lab teardown is `docker compose down -v`; the Target and Dynamic Secret stay in Akeyless until deleted in the console. Passwords and tokens are not recorded here.

### Decisions
- Gateway image changed to `akeyless/gateway:latest` with a dedicated Gateway identity (`GATEWAY_ACCESS_ID/KEY`). The old `akeyless/base` image and the console wizard command (no identity) left the Gateway "Inactive" with `cluster admin is invalid`. On 2026-12-30 the same local image was pinned by RepoDigest; see the 2026-12-30 pre-commit note below.
- `ALLOWED_ACCESS_PERMISSIONS` (JSON) lets the script's API key manage the Gateway. Without it: `NotAllowedForThisGateway`. The Access ID comes from `.env`, no hardcoded value.
- Dynamic secrets are requested from the Gateway API v2 on port 8081, not the SaaS API and not the console port 8000 (8000 answers 404 to API calls).
- Separate identities for separate jobs: Gateway identity vs. script identity vs. human (console) user.

### Hurdles
1. Local console login failed with "Authentication failed": the sign-in page opens on the Email tab, Access ID/Key belong on the **Access Key** tab.
2. "You are not authorized to create Items at this location": permissions are per object type (Items, Targets, Roles) and come from Access Roles. The API key started with read/list only on Items. Fixed by editing the Role.
3. `403 missing read/list permissions on target ... for access id <gateway>`: the Gateway's own identity must read the Target, so the Role needed a **Targets** rule and an association with the Gateway key.
4. `invalid input syntax for type timestamp: "{{expiration}}"`: `{{expiration}}` is not substituted for PostgreSQL. TTL enforcement is done by the Gateway through the revocation statement.
5. Revocation failed with "role cannot be dropped because some objects depend on it": needs `DROP OWNED BY "{{name}}"` before `DROP ROLE`.
6. `syntax error at or near "-"`: Windows PowerShell 5.1 strips double quotes when calling native programs, so `"{{name}}"` reached SQL unquoted. Fix: `.Replace('"','\"')`.
7. The Gateway key was pasted in chat: rotate it. Tokens (`t-...`) are secrets too.

### Evidence (redacted)
- Script output: `1. Authenticated`, `2. Got temporary DB user tmp_Candidate_GitH_<access-id>_<suffix> (TTL 5 min)`, `3. Connected to Postgres as: <same user>`.
- Passwords and tokens are never printed.

### Open items
- Rotate `gateway-lab-key`, remove leftover items at the end (needs `delete` in the Role).
- Optional AWS IAM auth (only if the script runs from AWS).


## Task 5 – Playwright E2E for Static Secret – 2026-12-23

**Flow:** API-key login (console "Access Key" tab) -> open candidate folder -> create Static Secret with unique name -> assert it is listed in the UI -> assert via REST API that it exists and the value matches -> teardown deletes it via API (fixture, runs even on failure).

**Decisions**
- Login per test (API Key, not OIDC/SSO): no 2FA/CAPTCHA, scoped and rotatable key. `storageState` reuse was tried and dropped: the console session is not restored from it.
- Structure: POM (`pages/`), reusable flows + `CreatedSecretsTracker` (`common/`), fixtures with guaranteed cleanup, small REST client for verification and teardown.
- The console exposes `data-test` hooks, so `testIdAttribute: "data-test"`; used only for the toolbar "New" button (text collides with "What's new"). Everything else is role/label based.
- Folder opened by deep link `/items/folder/<base64 path>` instead of clicking through folders.
- Secret values are compared as booleans so assertion failures never print them.

**Hurdles**
1. `Fill "<key>"` is recorded as the step title in traces and the HTML report. Pausing the trace chunk during login was NOT enough (the runner's own `test.trace` still had it). Fix: pass the key to the page through a one-time `exposeFunction` and set the field in `evaluate`. Verified by scanning trace and report: 0 matches.
2. Cleanup returned 401: the API key lacked **delete** on Items (create/update worked). Needs "Delete" on the Items rule of the Access Role. Cleanup failures are logged and annotated, not hidden.
3. Leftover test secrets (`PwProbe-*`, `PlaywrightSecret-*`) remain in the candidate folder until delete is granted; remove them manually.
4. `getByRole("button", { name: "New" })` was ambiguous with "What's new" -> `getByTestId("new-item-button")`.

### Update 2026-12-24 – Task 5 split into scenarios, GitHub/OIDC login

**Decisions**
- Spec is now a Feature with 5 scenarios (create in UI, list in UI, fetch value to log, grant delete, delete). `mode: "default"` keeps order but does not skip later scenarios after a failure (unlike `serial`).
- After a failure Playwright restarts the worker, so module state is lost. The suite secret's name/value are derived from a run id stored in `process.env.TEST_RUN_ID` (created in the config), and each scenario calls `ensureSecretExists`.
- GitHub login: console "Github" tab ended on the sign-up page (no Akeyless *user* for that e-mail). Working path: sign in at github.com/login, then open `auth.akeyless.io/oidc-login?access_id=<OIDC auth method>&redirect_uri=<console>/login-oidc`. The link has a one-time `state`, so it is built per run; the access id lives in `.env`.
- Secret value in the log: masked by default, `LOG_SECRET_VALUES=true` prints the (random, throw-away) value.

**Hurdles**
1. Folder list is virtualized (~9 DOM rows). With 14+ items the new row was not in the DOM; the "Filter by name" box did not help. Fix: scroll the list with the mouse wheel until the row appears.
2. `delete` had been added as a *role-rule* on a mistyped path (`MySecrect1/*`), not in the *item-rule* for the folder, so `delete-item` returned 401. The key also cannot call `set-role-rule` on its own role (401).
3. Playwright 1.66 needs `chromium-1260`; the pinned version is `1.66.1` to avoid a mismatch with the installed browser.
4. Leftover secrets (`PwProbe-*`, `PlaywrightSecret-*`) stay in the folder until delete is granted.

### Update 2026-12-24 (2) – Task 5 refactor, cleanup script, one-click run

**Decisions**
- Split into small, named modules: `api/` (http client, items, roles), `pages/` (Base, Login, Items, CreateStaticSecret), `common/` (secret data, flows, tracker, signIn), `scripts/cleanupTestSecrets.ts`. Each file has English purpose comments; no duplicated error handling.
- `npm run cleanup` / `cleanup:dry-run` is the documented cleanup path (Task 5d) for runs that were interrupted or lacked delete rights.
- One click: `run-tests.cmd` / `run-tests.sh` create `.env` from the template on first run, install, run tests, open the report.

**Verification**
- Re-scanned all 5 `trace.zip` (run with `--trace on`) and `playwright-report/` for the Access Key and the GitHub password after the refactor: 0 matches.
- Run result (api-key mode): scenarios 1-3 pass; 4 (`set-role-rule`) and 5 (`delete-item`) fail with 401 until **Delete** is added to the item-rule on `/Candidate GitHub Access/login/avishaaz1/*`. After that run `npm run cleanup`.
- Sample log line: `Value of PlaywrightSecret-<run id>: valu***(26 chars)`.
- HTML report: `playwright-tests/playwright-report/` (`npm run report`).

### Update 2026-12-24 (3) – Allure report, per-scenario cleanup, locators in one place

**Decisions**
- Added `allure-playwright` 3.16.0 (reporter) and `allure` 3.34.1 (CLI, runs on Node, no Java). `npm run allure:show` builds and opens the report. Versions pinned; `allure-results/` is cleared in `globalSetup`, both folders are git-ignored. Playwright HTML report is kept.
- Cleanup now runs after EVERY scenario (`afterEach`, API `delete-item`); the next scenario re-creates the secret in its precondition. `afterAll` retries whatever failed to delete.
- Locators: each page object has a "Locators" block at the top and no selector is used outside `pages/`. The GitHub sign-in selectors moved to their own `GitHubLoginPage`, so a GitHub UI change does not touch the Akeyless login page. Shared UI text ("Static Secret") is one constant.

**Verification**
- Allure results and report scanned for the Access Key and the GitHub password: 0 matches.
- Run result unchanged after the refactor: 1-3 pass, 4-5 fail with 401 (Delete not yet granted in the item-rule).

### Update 2026-12-24 (4) – Task 5 split into independent spec files

**Decisions**
- One spec file per feature: `create-static-secret`, `read-static-secret`, `delete-static-secret`, `role-permissions`. Each test builds its own uniquely named secret, so there is no shared state, no ordering, and the files run in parallel workers (run time ~3.6 min -> ~1.8 min).
- Because tests no longer share a secret, the run-id machinery (`TEST_RUN_ID`, suite name/value, `ensureSecretExists`) was removed. Preconditions use `createSecretViaApi`; cleanup is the `createdSecretsTracker` fixture (runs after every test, passed or failed).
- Failure diagnostics were already on: screenshot, trace and video are kept for failed tests only (`test-results/`, HTML and Allure reports). API-only tests have no page, hence no screenshot.

**Verification**
- Run (api-key mode): create, read x2 pass; role-permissions (`set-role-rule`) and delete fail with 401 until Delete is granted in the item-rule. The failed delete test produced `test-failed-1.png`, `trace.zip`, `video.webm`.

### Update 2026-12-24 (5) – Allure removed

**Decision:** Allure was tried (see update 3) and removed again. The built-in Playwright HTML report already covers the assignment ("HTML report"): steps, errors, screenshot, video and an embedded trace viewer, with no extra dependencies or build step. Fewer moving parts for whoever runs the project. Removed: `allure-playwright`, `allure`, the three `allure:*` scripts, the reporter entry, the `allure-results` cleanup in `globalSetup`, and the git-ignore lines.

### Update 2026-12-24 (6) – Task 4 stays a separate script

**Decision:** running the Task 4 dynamic-secret script as part of the Playwright run was tried and reverted. Task 4 (`dynamic-secret-demo`, `npm start`) needs the local Docker lab and its own least-privilege key, while Task 5 should run anywhere with only the console key. Keeping them separate keeps each task independent and the Task 5 run free of Docker dependencies.
### Update 2026-12-24 (7) – Test names, descriptions, explicit waits/asserts

**Decisions**
- Test titles now state the behavior under test (e.g. "a deleted secret no longer exists in the API and is not listed in the folder"). Each test has a comment block and a `description` annotation (visible in the HTML report).
- Every UI interaction follows one pattern in `BasePage`: `clickWhenReady` (element appears -> enabled -> click) and `fillAndVerify` (appears -> fill -> field holds the value). Navigation clicks are followed by a URL or next-element assertion (`/items/folder/`, `/items/create/static-secret`, create form closes). Secret fields are only checked for "not empty". No sleeps anywhere (searched: no `waitForTimeout`/`setTimeout`).

**Hurdle**
- One parallel run failed to find the new row ("should appear while scrolling the list"): the folder has 25+ leftover test secrets (delete is not granted yet), so scrolling the virtualized list is slow under 3 parallel logins. Mitigation: list search timeout 60 s, test timeout 120 s. Real fix: grant Delete, run `npm run cleanup`, keep the folder small.

### Update 2026-12-26 – Enums, identities, team conventions

**Decisions**
- `src/config/enums.ts` is the single home of every fixed name: `EnvKey` (all .env variables), `LoginMode`, `AccessIdentity`, `ApiEndpoint`, `RoleCapability`, `RuleType`, `NewItemOption` (the 12 entries of the console "New" menu, read from the live UI) and `ConsoleSection` (left navigation). No raw strings for these anywhere else; to support something new, add the enum member first.
- API access: all calls go through `AkeylessHttpClient.call(ApiEndpoint.X, body)`; adding an endpoint = one enum member + one method in an `*Api` class.
- Different keys for different parties: `AccessIdentity` + `config/identities.ts` map each identity to its .env variables; the `apiClientFor(identity)` fixture gives a cached API connection per identity. First use: negative test "a read-only identity is refused when it tries to create a secret" (skipped until `READONLY_ACCESS_ID/KEY` are set).
- UI options: `ItemsPage.openNewItemForm(NewItemOption.X)` clicks any entry of the New menu (button appears -> enabled -> click -> URL is a creation form).
- One style for everyone: Prettier 3.10.3 (`npm run format` / `format:check`), `.editorconfig`, and `playwright-tests/CONTRIBUTING.md` (where code goes, rules, naming, what every test contains, recipe for adding a feature).

**Hurdle**
- `env.ts` and `identities.ts` needed the same helpers; importing each other would be circular, so the helpers and the `.env` loading moved to `envReader.ts`.

**Verification:** typecheck and format check pass; suite result unchanged (create/read pass, role-permissions and delete fail with 401 until Delete is granted, the read-only test is skipped).

### Update 2026-12-27 – Enum members upper-case, hand-over documents
- All enum members in `src/config/enums.ts` renamed to `UPPER_SNAKE_CASE` (values unchanged, so `.env` and API calls are not affected); usages, README and CONTRIBUTING updated; typecheck and a sanity run pass.
- Added `docs/PROJECT_OVERVIEW.en.md` and `docs/PROJECT_OVERVIEW.he.md`: project split, what was done from Task 1 to Task 5, the layers of the test project, security model, 20 "why" questions with answers, known limitations and how to extend. Linked from the root README. The Hebrew file is not in the current repository; the 2026-12-30 pre-commit note records that the broken links were removed and the Hebrew overview was not recreated.

### Update 2026-12-27 - Folder split: common/ replaced by flows/ and test-data/
- `src/common/` was a vague name that overlapped with `utils/`. Split by responsibility: `src/flows/` (signIn, secretFlows: multi-step actions), `src/test-data/` (secretData, createdSecretsTracker: data and bookkeeping), `src/utils/` stays for generic, project-independent tools (logger, nameGenerator). No `common/` or `helpers/` catch-all folder.
- Imports, README, CONTRIBUTING and the two overview documents updated. Typecheck and format check pass.


### Update 2026-12-27 - Project rules extended for humans and AI agents
- `.cursor/rules/akeyless-assignment.mdc` now contains: repository map and a where-does-this-code-go decision test, how to create/edit files (read first, reuse, edit instead of create, definition of done), what a good locator is, a table of banned methods with replacements, a reuse table of existing helpers (no duplicate methods), naming conventions and documentation duties.
- Why: the rules file is read on every request, so one source of truth keeps people and AI agents writing the same way; CONTRIBUTING.md stays the human-facing version.


### Update 2026-12-27 - ConsoleSection put to use: left-menu navigation tests
- `ConsoleSection` existed in enums.ts but nothing used it (it was added for future page objects). Added `pages/ConsoleNavigationPage.ts` (`openSection(section)`: link appears -> enabled -> click -> URL is the section's route; the route per section lives in one map in the page object) and `tests/console-navigation.spec.ts` (one test per section, so a broken section is reported by name). Routes were read from the live console: /home, /items, /auth-methods, /access-roles, /targets, /gateways.
- Hurdle: with 4 parallel workers the console sometimes did not render the sign-in page in time (page.goto waited for the `load` event, held back by third-party widgets). `BasePage.goto` now waits for `domcontentloaded`; readiness is still proven by element assertions. With 4 workers a few sign-ins can still time out when the console is slow; with 1 worker all 6 navigation tests pass.
- Delete permission is still missing: `delete-item` and `set-role-rule` return 401 for this key, so it must be granted in the console (role rule on the candidate folder), then run `npm run cleanup`.


### Update 2026-12-28 - Waiting times in an enum, delete-permission tests, probe findings
- **Waiting times:** measured the live console (6 runs, headless, API-key sign-in). 1 worker: sign-in 12-21 s (avg 16), open folder 7-10 s (avg 9.5), "New" form 5-7 s (avg 6), menu click ~1.6 s. 4 workers: sign-in ~20 s, folder ~17 s, "New" form 8-10 s, and with the old 15 s limit 4 of 6 cold-start runs failed just to show the sign-in page. Values (about 2x the slowest measurement) now live in the `Timeout` enum in `src/config/enums.ts` (ELEMENT 30 s, PAGE_LOAD 45 s, LOGIN 60 s, LIST_SEARCH 60 s, TEST 180 s, ...); no numeric timeout is left in pages, flows, specs or `playwright.config.ts`.
- **Hurdle:** with 4 workers the console sometimes answered "Authentication failed." to a valid key (screenshot of a failed run), so waiting longer does not help. `LoginPage` now waits for the menu OR that message and fails at once with a clear text; default workers set to 2.
- **Delete permission test:** added `AccessIdentity.ROLE_ADMIN` (`ROLE_ADMIN_ACCESS_ID/KEY`), `AuthMethodsApi`, role create/delete/associate methods, `flows/temporaryIdentityFlows.ts` (build role + key with chosen item rights, return an `ItemsApi` acting as that key; the key never leaves the function), `createdIdentitiesTracker` fixture (teardown deletes key then role) and `tests/delete-permission.spec.ts` (a new key WITH delete deletes a secret; a new key WITHOUT delete is refused and the secret stays). Both are skipped unless ROLE_ADMIN is configured.
- **Probe finding (important):** the normal test key and the gateway key can create a role and an API-key auth method and associate them, but `set-role-rule` (even on a brand-new role) and every delete (`delete-item`, `auth-method-delete`, `delete-role`) return 401. So the "new key with delete" scenario cannot be built with those keys; it needs a key allowed to edit/delete roles, or the permission granted in the console.
- **Leftovers from the probes (must be deleted in the console, nothing can delete them via API with the available keys):** roles `<CANDIDATE_PATH>/pw-probe-role-1798455263478`, `pw-probe-role-1798455265555` and `pw-probe2-role-1798455316450`; auth methods `pw-probe-key-1798455263478`, `pw-probe-key-1798455265555` and `pw-probe2-key-1798455316450`.


### Update 2026-12-30 - Recheck after a reported delete-capable API key
- Rechecked delete after the user said a key with delete was added. `.env` last write is still 2026-12-24; `ROLE_ADMIN_ACCESS_ID/KEY` are not set. The default test key still authenticates, but the item-rule on the candidate folder is still `read, list, update, create` (no `delete`).
- Run (api-key mode): `delete-static-secret` failed with HTTP 401 on `delete-item`; `role-permissions` failed with HTTP 401 on `set-role-rule`. `delete-permission` and the read-only test were skipped (optional identities not configured). Cleanup of the secret created by the failed delete test also returned 401.
- `npm run cleanup:dry-run` listed 41 leftover `PlaywrightSecret-*` items. Next step: put the new key in `.env` (never in chat), confirm the item-rule includes `delete`, then rerun the delete tests and `npm run cleanup`.
- Follow-up: credentials were pasted in chat. They were not copied into `.env`, code, logs or this journal. `.env` is still unchanged (last write 2026-12-24). The pasted key must be rotated; the replacement belongs only in `.env`. Delete was not retested with the pasted values.
- Recheck 2026-12-30 13:05: reran delete + role-permissions using only the key already in `.env`. Same result: item-rule still `read, list, update, create`; `delete-item` and `set-role-rule` still HTTP 401. Cleanup of the new test secret also failed with 401.


### Update 2026-12-30 - Tests and cleanup moved to deleteTestKey
- New folder for the delete-capable key: `CANDIDATE_PATH=/Candidate GitHub Access/login/avishaaz1/deleteTestKey`. Default path, `.env`, `.env.example` and README now use it. Secrets are created as `<CANDIDATE_PATH>/<name>`; cleanup lists/deletes only that folder. `ACCESS_ROLE_NAME` stays `/Candidate GitHub Access/login/avishaaz1/avishai-role` because the role itself did not move.
- `ItemsPage.expectSecretNotListed` now accepts an empty folder (no item rows), which is the normal state of `deleteTestKey` after a successful delete.
- Run with the key currently in `.env`: create + read passed under the new path. Delete still HTTP 401. Live role dump: item-rule is still `/Candidate GitHub Access/login/avishaaz1/*` = `read,list,update,create`. The new `delete` capability is on a **role-rule** for `/.../deleteTestKey/*`, which does not allow `delete-item`. Cleanup dry-run found 4 leftovers in `deleteTestKey`.


### Update 2026-12-30 - Suite pointed at playwright-tests and playwright-test-role
- Console (manual, not changed in code): dedicated Playwright auth method under `deleteTestKey`, new role `playwright-test-role` with item-rule `/Candidate GitHub Access/login/avishaaz1/playwright-tests/*` (recursive; create/read/update/delete/list). Task 2/3 identities were left unchanged.
- Code/config: `CANDIDATE_PATH` default and `.env` now `/.../playwright-tests`; `ACCESS_ROLE_NAME` now `/.../playwright-test-role`. Create, UI checks and cleanup all use `CANDIDATE_PATH`. `LOGIN_MODE` set to `api-key` (the file had a quoted `github` value).
- Blocker before the requested full run: `.env` on disk still authenticates as the previous default Access ID (fingerprint unchanged). The new test key is not in the saved file, so cleanup and the full suite were not run against the old identity. Save `.env` with the new key (never paste it), then rerun.


### Update 2026-12-30 - Cleanup and full suite with the dedicated Playwright identity
- `.env` names verified once each: `AKEYLESS_ACCESS_ID/KEY`, `GATEWAY_ACCESS_ID/KEY`, `TASK2_ACCESS_ID/KEY`. No `GITHUB_PASSWORD`. The read-only fixture now accepts `TASK2_*` (aliases `READONLY_*`).
- `npm run cleanup`: found 4 leftovers under `/.../playwright-tests`, deleted 4, failed 0. After the suite, cleanup found 0 leftovers.
- Full suite (`LOGIN_MODE=api-key`, 5.5m): 7 passed, 5 failed, 2 skipped.
- Passed: Home, Items, Gateways navigation; create; read list; read value; delete.
- Failed: navigation to Users & Auth Methods, Access Roles, Targets (those links are not in the least-privilege sidebar; visible links were Home, Items, Gateways). Role-permissions: `Role not found: playwright-test-role` (`list-roles` does not return that role to this key). Read-only negative test: create was not refused.
- Skipped: both `delete-permission` tests (`ROLE_ADMIN_*` not set).
- HTML report was not copied into the repo because the suite did not pass. No commit/push.


### Update 2026-12-30 - Task 2 role split and least-privilege suite
- Console (manual, not changed in code): created `task2-readonly-role` with one Items rule, Read + List only on `/Candidate GitHub Access/login/avishaaz1/MySecret`. Associated `avishai-api-key` with `task2-readonly-role` and removed it from `avishai-role`. `gateway-lab-key` remains on `avishai-role`, which is now Gateway-only. No extra permissions were granted to make tests pass.
- Suite design: in `api-key` mode, navigation asserts that Home, Items and Gateways open and that Users & Auth Methods, Access Roles and Targets are absent. Admin navigation remains only for `github` / `manual` modes. The role-permissions file no longer calls `list-roles` (this identity has no Access Roles read permission). Delete is verified by the create and delete tests. The optional `delete-permission` tests and the unused ROLE_ADMIN helpers were removed as redundant with the core delete test and the Task 2 negative test.
- Intermediate full runs after that design change still failed on console sign-in throttling and on the empty-folder UI check. `ItemsPage.expectSecretNotListed` now treats both the "This folder is empty" heading and an empty table (no item rows) as not listed, and does not scroll in that state.
- Cleanup before the passing run: found 0 leftovers under `/.../playwright-tests`. After the suite, cleanup again found 0 leftovers.
- Full suite (`LOGIN_MODE=api-key`, 2026-12-30, 3.8m): **11 passed, 0 failed, 0 skipped**.
- Passed: permitted navigation (Home, Items, Gateways); admin sections absent (Users & Auth Methods, Access Roles, Targets); create; read list; read value; delete; Task 2 read-only create refused.
- Redacted sample output saved in `docs/playwright-suite-run-2026-12-30.md`. The HTML report stays local (`playwright-report/` is gitignored). A scan of that report found none of the Access ID / Access Key values from `.env`. No commit/push.


### Update 2026-12-30 - Pre-commit documentation and Gateway digest pin
- `.env.example` now lists `GATEWAY_ACCESS_ID/KEY` and uses clearly fake placeholders. Variable groups are labeled: `AKEYLESS_*` Playwright test identity, `GATEWAY_*` Gateway identity, `TASK2_*` Task 2 read-only identity.
- `docker image inspect akeyless/gateway:latest` reported RepoDigest `sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`. The running lab container already used that same image id. `docker/docker-compose.yml` is pinned to `akeyless/gateway:latest@sha256:6ba4051c4476fc4bb0cd38c1cda60cf0a0b13085cc1ee229d5b711a61236e725`. The earlier Task 3 digest belonged to `akeyless/base` and is historical only.
- Broken Hebrew overview links were removed from `README.md` and `docs/PROJECT_OVERVIEW.en.md`. The Hebrew overview file was not created.
- Root README now describes a fresh-clone Playwright run, including `TASK2_*` as required for a complete suite with no skipped tests. Task 4 creation, SQL, TTL, Gateway ports, SDK fetch, expiry check and cleanup are documented with secret placeholders.
- Akeyless keys were not rotated in this change. No commit/push.
