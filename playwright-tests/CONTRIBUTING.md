# Team conventions

Goal: everyone writes tests the same way, so any engineer can open any file and know what to expect.
Before a commit run `npm run format` and `npm run typecheck` (format check: `npm run format:check`).
Project-wide setup and run commands live in the repository root (`scripts/project.mjs`, `setup.cmd` / `setup.sh`, `run-all.cmd` / `run-all.sh`). Run them from the repository root.

## 1. Where does code go?

| I want to... | I edit / add |
| --- | --- |
| use a new .env variable | `EnvKey` in `src/config/enums.ts` (+ `.env.example`), read it with `firstDefined` / `required` (`src/config/envReader.ts`) |
| act as another party (another API key) | `AccessIdentity` in `enums.ts` + one row in `src/config/identities.ts` + 2 `EnvKey`s + `.env.example` |
| call a new Akeyless API endpoint | `ApiEndpoint` in `enums.ts`, then a method in `src/api/itemsApi.ts` (or a new `*Api.ts` class for a new area) |
| click a new console option | `NewItemOption` (New menu) / `ConsoleSection` (left menu) in `enums.ts`, then a method in the matching page object (`ItemsPage`, `ConsoleNavigationPage`) |
| test a new screen | a new class in `src/pages/` extending `BasePage` |
| reuse a business flow in several tests | `src/flows/` (for example `secretFlows.ts`) |
| add a test | a `*.spec.ts` in `tests/`, one Feature per file |

### `utils/`, `flows/` or `test-data/`? (there is no `common/` or `helpers/` folder on purpose)

| Folder | Holds | Knows about Akeyless, pages or API? | Today |
| --- | --- | --- | --- |
| `src/utils/` | small generic tools that could live in any project | No | `logger.ts`, `nameGenerator.ts` |
| `src/flows/` | reusable multi-step actions (sign in, create / delete a secret) built from pages and API classes | Yes | `signIn.ts`, `secretFlows.ts` |
| `src/test-data/` | what the tests create and the bookkeeping around it | Yes (data only, no UI steps) | `secretData.ts`, `createdSecretsTracker.ts` |

Test: a sequence of steps goes in `flows/`; a data shape or its builder goes in `test-data/`; something with no knowledge of
this project goes in `utils/`. Do not add a catch-all `common/` or `helpers/` folder: put the code in one of these, or in the
page object / `*Api` class it belongs to.

## 2. Rules

1. **No raw strings for fixed names.** Env keys, API endpoints, capabilities, menu labels and identities come from
   `src/config/enums.ts`. Need a new one? Add it to the enum first.
2. **Selectors only in page objects**, in the `Locators` block at the top of the class. Order of preference:
   `getByRole` / `getByLabel` -> `data-test` (`getByTestId`) -> nothing else (no CSS paths, no XPath).
3. **No raw numbers for waiting times.** Every timeout is a member of the `Timeout` enum in `src/config/enums.ts`
   (measured values are documented next to it). Need a different wait? Add or adjust a member there.
4. **No sleeps.** Never `waitForTimeout`. Wait for an element with `waitForElementWithAssert` or a web-first
   `expect(...)`. Click with `clickWhenReady`, type with `fillAndVerify`. After a click that navigates, assert the URL or
   the next element.
5. **Secrets never reach logs, traces or reports.** Credentials come from `.env` only. Type secrets with
   `typeSecretWithoutReporting`, register values with `registerSensitive`, log with `logger` / `logTestValue`.
6. **Every test is independent.** It builds its own data (`buildRandomTestSecret`), registers it in the
   `createdSecretsTracker` fixture and never relies on another test.
7. **Specs read like a scenario.** A spec contains steps and assertions, no selectors and no HTTP details.

## 3. Naming

- Files: `<feature>-<what>.spec.ts` (`delete-static-secret.spec.ts`), page objects `PascalCasePage.ts`,
  API classes `camelCaseApi.ts`.
- Enum names are singular PascalCase (`ConsoleSection`), members UPPER_SNAKE_CASE (`ConsoleSection.ITEMS`, `EnvKey.ACCESS_ID`), values are
  exactly what the system expects (`"Items"`).
- Test titles say the behavior: `a deleted secret no longer exists in the API and is not listed in the folder`.
  Not `test1`, not a task number.
- Methods start with a verb: `openFolder`, `clickWhenReady`, `expectSecretListed`, `getSecretValue`.

## 4. Every test has

1. A comment block `What is checked:` (2 to 3 sentences).
2. A `description` annotation with the same idea (shown in the HTML report).
3. Numbered step comments (`// 1. Precondition`, `// 2. Action`, `// 3. Verify`) and `test.step(...)` for the main stages.
4. At least one explicit assertion for the thing the test is about (visible, enabled, URL, value, count).

## 5. Comments

English, short, explain the *purpose* or a trade-off (why), not what the next line obviously does.

## 6. Adding something new: the 4-step recipe (example: a Dynamic Secret form)

1. `NewItemOption.DYNAMIC_SECRET` already exists in `enums.ts`.
2. Add `src/pages/CreateDynamicSecretPage.ts` (locators block + `createDynamicSecret(...)`).
3. Add the API methods it needs to an `*Api` class (add the `ApiEndpoint` members first).
4. Add `tests/create-dynamic-secret.spec.ts` following section 4. Register new Akeyless items in the tracker so they are cleaned up.
