# Playwright E2E – Akeyless Static Secret (Task 5)

## Quick start (one click)

1. Copy `../.env.example` to `../.env` (repository root) and fill in `AKEYLESS_ACCESS_ID`, `AKEYLESS_ACCESS_KEY`
   and `CANDIDATE_PATH`. Never commit `.env`.
2. Run the launcher. It installs dependencies and the Chromium browser, runs the tests and opens the HTML report:

| OS | Command |
| --- | --- |
| Windows | double-click `run-tests.cmd` (or run it from any terminal) |
| macOS / Linux | `./run-tests.sh` |
| Any OS | `npm install && npm test && npm run report` |

If `.env` does not exist yet, the launcher creates it from the template and stops so you can fill it in.
Prerequisite: Node.js 20+ (includes npm).

> PowerShell blocks `npm.ps1` on some machines. Use `run-tests.cmd`, `npm.cmd`, or run once:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## What is tested

One spec file per Feature (names follow the CodeceptJS style). **Every test is independent**: it builds its own
secret with a unique name (`PlaywrightSecret-<timestamp>-<id>`) under `CANDIDATE_PATH`, so files run in parallel
workers, and a failing test never affects another. After each test the `createdSecretsTracker` fixture deletes the
secrets that test created through the API (`delete-item`), even when the test failed.

| Spec file | Test (what it checks) | How |
| --- | --- | --- |
| `create-static-secret.spec.ts` | User creates a static secret in the UI; it is listed in the folder and stores the typed value | UI + API |
| `read-static-secret.spec.ts` | An existing secret is shown in the folder list | API precondition + UI |
| `read-static-secret.spec.ts` | The secret value can be read through the API and matches the created value (written to the log, masked) | API |
| `console-navigation.spec.ts` | Each left-menu section (`ConsoleSection`) opens its page: one test per section | UI |
| `role-permissions.spec.ts` | The access role is granted delete permission on the candidate folder | API (`set-role-rule`) |
| `delete-static-secret.spec.ts` | A deleted secret no longer exists in the API and is not listed in the folder | API precondition + API + UI |
| `delete-permission.spec.ts` | A brand-new key whose role has `delete` can delete a secret | API (new role + key, then `delete-item`) |
| `delete-permission.spec.ts` | A brand-new key with only read + list is refused (401/403) when deleting; the secret stays | API |

Every test also has a plain-language `description` annotation, shown in the HTML report.
Run one file: `npx playwright test tests/delete-static-secret.spec.ts`.
Run one test by title: `npx playwright test -g "fetch the secret value"`.

### Permissions needed

The API key's Access Role needs these capabilities in the **item rule** on `CANDIDATE_PATH/*`:
`read, list, create, update` and, for the delete test and cleanup, `delete`.
- The permissions test edits the role `ACCESS_ROLE_NAME` (default `<CANDIDATE_PATH>/avishai-role`). It is idempotent:
  if `delete` is already granted it only verifies it. If the key may not edit its own role (401), only that test fails;
  the other tests are independent and still run.
- A `delete` in a *role rule* does not count. It must be the *item rule*.
- `delete-permission.spec.ts` builds a temporary role + key for each test, so it needs an extra identity that may create
  and edit roles and keys: `ROLE_ADMIN_ACCESS_ID` / `ROLE_ADMIN_ACCESS_KEY` in `.env` (skipped when not set). The normal
  test key cannot do it: it can create a role and a key, but `set-role-rule` and every delete return 401. The temporary
  role + key are deleted after each test by the `createdIdentitiesTracker` fixture.

### Log of the secret value ("fetch the value" test)

Masked by default (`valu***(26 chars)`). Set `LOG_SECRET_VALUES=true` to print it. It is a random throw-away test value,
never the access key.

## Authentication

| `LOGIN_MODE` | What happens | Use it for |
| --- | --- | --- |
| `api-key` (default) | Console "Access Key" tab with `AKEYLESS_ACCESS_ID` / `AKEYLESS_ACCESS_KEY` | CI and normal runs |
| `github` | Signs in to GitHub, then opens the Akeyless OIDC link (`GITHUB_USERNAME`, `GITHUB_PASSWORD`, `GITHUB_OIDC_ACCESS_ID`) | The GitHub OIDC flow from the assignment |
| `manual` | Opens the console and waits up to 5 minutes while you sign in by hand | Debugging (headed only) |

PowerShell example: `$env:LOGIN_MODE = 'github'; npm run test:headed`.
In VS Code / Cursor use the launch configs in `.vscode/launch.json`.

### Why API key is the default (limitations of the other modes)

- The "Access Key" tab is a plain form: no redirect, no 2FA, no CAPTCHA. It is fast and deterministic.
- GitHub login: GitHub may ask for 2FA, device verification or an "Authorize" step, and has bot detection and rate limits.
  It is not suitable for unattended CI.
- The console's own "Github" tab looks for an Akeyless *user* linked to the GitHub e-mail. For an identity that exists only
  as an auth method it ends on the sign-up page. The OIDC link logs in through the auth method instead.
- The OIDC link has a one-time `state`: it cannot be saved or reused. The test builds a fresh link per run.
- An API key can be scoped to one folder with a dedicated Access Role, rotated, and stored as a CI secret.
  The same key serves the API client used for verification and cleanup.
- The console session is not reused through `storageState`: login runs in each test.

## Cleanup (Task 5d)

1. Every test creates its own unique name (`PlaywrightSecret-<timestamp>-<id>`) and the `createdSecretsTracker` fixture
   deletes it after the test, passed or failed (the delete test also deletes it on purpose).
2. If a run was interrupted or `delete` was not permitted, leftovers can be removed with:

```
npm run cleanup:dry-run   # only list PlaywrightSecret-* items in CANDIDATE_PATH
npm run cleanup           # delete them (exit code 1 if some deletion failed)
```

## Commands

```
npm test              # headless
npm run test:headed   # headed browser
npm run report        # open the Playwright HTML report (playwright-report/)
npm run typecheck     # TypeScript check
npm run cleanup       # delete leftover test secrets
```

Parameterize the name and path: `SECRET_NAME` (name prefix) and `CANDIDATE_PATH` (folder) in `.env`.

## How failures are diagnosed

- HTML report: `npm run report` (steps, errors, annotations such as `cleanup-failed`).
- Trace on failure: `npx playwright show-trace test-results/<test-folder>/trace.zip` (DOM snapshots, network, console).
  Force one for every test with `npx playwright test --trace on`.
- On failure Playwright keeps, per failed test, in `test-results/<test-folder>/`: `test-failed-1.png` (screenshot of the
  page at the moment of failure), `trace.zip` (open with `npx playwright show-trace <path>`: timeline, DOM snapshots,
  network, console), `video.webm` and `error-context.md`. Passed tests keep nothing. The same files are attached in
  the HTML report. API-only tests (e.g. role permissions) have no browser page, so they have a trace of
  the API calls but no screenshot; the error message shows the operation and HTTP status.
- Console output uses the prefix `[akeyless-e2e]`. API errors show the operation and HTTP status, never the request body.
- A `401` from `delete-item` / `set-role-rule` is a permissions problem of the key (see "Permissions needed"), not a test bug.

## Keeping secrets out of logs, traces and reports

- Playwright records `fill("<value>")` in the step title. So the key and the GitHub password are never passed to `fill`:
  `BasePage.typeSecretWithoutReporting` sets the value through a one-time exposed function.
- Tracing is also paused during login (`runWithTracingPaused` in `flows/signIn.ts`) as a second layer.
- The logger redacts registered secrets and `t-...` tokens. Error messages list variable *names* only.
- Verified by scanning every `trace.zip`, and the HTML report for the key and the GitHub password: 0 matches.

## Structure

```
run-tests.cmd / run-tests.sh   one-click launchers
playwright.config.ts           browser, timeouts, trace/screenshot/video, reporters
tests/
  create-static-secret.spec.ts   create in the UI, verify in UI and API
  read-static-secret.spec.ts     list in the UI, fetch the value
  delete-static-secret.spec.ts   delete, verify in API and UI
  console-navigation.spec.ts     every left-menu section opens (one test per ConsoleSection)
  role-permissions.spec.ts       grant delete on the candidate folder
  delete-permission.spec.ts      a new key with / without delete: deletion works / is refused
src/
  config/enums.ts              ALL fixed names and waiting times: EnvKey, LoginMode, AccessIdentity, Timeout, ApiEndpoint, RoleCapability, RuleType, NewItemOption, ConsoleSection
  config/envReader.ts          loads .env, firstDefined / required helpers
  config/identities.ts         which .env keys belong to which identity (default, read-only, script, gateway, role-admin)
  config/env.ts                read and validate .env into one TestEnv object
  setup/globalSetup.ts         fail fast with a clear message when .env is incomplete
  utils/logger.ts              logger with redaction, masked value logging
  utils/nameGenerator.ts       unique names, throw-away values
  api/akeylessHttpClient.ts    low-level REST client (auth, POST JSON, API errors)
  api/itemsApi.ts              secret value, create, exists, delete, list
  api/rolesApi.ts              create / delete roles, connect to a key, read and set role rules (permissions)
  api/authMethodsApi.ts        create an API-key auth method (returns its credentials once), delete it
  pages/BasePage.ts            shared UI helpers: waitForElementWithAssert, typeSecretWithoutReporting
  pages/LoginPage.ts           Akeyless sign-in page: api-key, GitHub OIDC and manual login
  pages/GitHubLoginPage.ts     github.com sign-in page (used by the GitHub OIDC login)
  pages/ConsoleNavigationPage.ts   left menu: open a section (Home, Items, Access Roles, ...)
  pages/ItemsPage.ts           folder list: open, create button, secret listed / not listed
  pages/CreateStaticSecretPage.ts   the "create static secret" form
  flows/secretFlows.ts         reusable flows: create in UI, create via API, delete tracked
  flows/signIn.ts              chooses the login mode
  flows/temporaryIdentityFlows.ts   build a temporary role + key with chosen permissions; delete them afterwards
  test-data/secretData.ts      TestSecret model and builders
  test-data/createdSecretsTracker.ts   remembers what was created, for cleanup
  test-data/createdIdentitiesTracker.ts   remembers temporary roles + keys, for cleanup
  fixtures/akeylessFixtures.ts Playwright fixtures wiring everything together
scripts/cleanupTestSecrets.ts  manual cleanup of leftovers
```

Where does a change go, and the rules every engineer follows (enums for every fixed name, selectors only in page objects,
naming, what every test contains): see [CONTRIBUTING.md](CONTRIBUTING.md).

### Growing the project

- **A new fixed name** (env key, endpoint, permission, menu option) is first added to `src/config/enums.ts`.
- **A new API call**: add the `ApiEndpoint` member, then a method in an `*Api` class. All calls go through
  `AkeylessHttpClient.call(endpoint, body)`, so authentication and error handling are never repeated.
- **A new party** (another key): add an `AccessIdentity` + its row in `config/identities.ts`; a test then does
  `apiClientFor(AccessIdentity.READ_ONLY)` to act as that party (example: the negative test in `role-permissions.spec.ts`,
  skipped until `READONLY_ACCESS_ID` / `READONLY_ACCESS_KEY` are set).
- **A new console option** to click: `ItemsPage.openNewItemForm(NewItemOption.X)` works for every entry of the "New" menu.
- **Same code style for everyone**: Prettier (`npm run format`, `npm run format:check`), `.editorconfig`, and CONTRIBUTING.md.

## Selector and wait strategy

- **One place per screen.** Every selector lives in the `// ---- Locators ----` block at the top of its Page Object
  (the only place that calls `getByRole` / `getByTestId`). Specs, flows and fixtures never contain a selector.
  When the console UI changes, edit that one block; every test using the page is fixed at once.
  A new screen means a new class in `pages/`.
- Selectors, in order: `getByRole` / `getByLabel`, then `data-test` (`getByTestId`, configured as `data-test`).
  The only test id used is `new-item-button`. No CSS paths or XPath.
- No `waitForTimeout`. Every wait is either a web-first assertion or `waitForElementWithAssert(locator, timeoutMs, description)`,
  which takes the locator, the maximum wait and a description for the error message.
- **Waiting times are never typed as numbers in code.** They are the `Timeout` enum in `src/config/enums.ts`
  (`ELEMENT` 30 s, `PAGE_LOAD` 45 s, `LOGIN` 60 s, `LIST_SEARCH` 60 s, `TEST` 180 s ...). They were chosen from measurements
  of the live console (sign-in about 16 s with one worker and about 20 s with four, opening a folder 9-17 s, the "New"
  form 6-10 s) at roughly twice the slowest value; with the previous 15 s a cold start failed in 4 of 6 parallel runs.
  The measurements are written next to the enum. If the console gets slower or faster, re-measure and change the numbers there only.
- UI steps follow one pattern (`BasePage`): `clickWhenReady` = the element appears -> it is enabled -> it is clicked;
  `fillAndVerify` = the field appears -> it is filled -> it holds the typed value. After a click that navigates, the page
  object asserts the new URL (`expectUrl`) or the next element. Secret fields are only checked for "not empty".
- The folder table is virtualized (about 9 rows in the DOM), so `ItemsPage` scrolls the table with the mouse wheel inside
  `expect(...).toPass` until the row appears.

## Extending to a Regression suite

- **CRUD**: add `updateSecretValue` and `deleteSecretViaUi` to `ItemsPage` and flows in `secretFlows.ts`. Each test creates
  its own item, so tests stay independent and can run in parallel .
- **Negative / RBAC**: add a second, read-only API key (`READONLY_ACCESS_ID/KEY`) and assert that `createStaticSecret` /
  `deleteItem` return **401/403**. With an invalid key assert **401** from `auth`. These are fast API tests with no browser.
- **More item types**: new page objects for JSON / key-value secrets and dynamic secrets, reusing the same fixtures and flows.
- **CI**: `CI=true` enables one retry; publish `playwright-report/` as an artifact; pass the key as a CI secret.

