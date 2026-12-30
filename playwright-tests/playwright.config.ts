import { defineConfig, devices } from "@playwright/test";
import { EnvKey, Timeout } from "./src/config/enums";
import { getConsoleUrl } from "./src/config/env";
import { firstDefined } from "./src/config/envReader";

const isCi = Boolean(firstDefined([EnvKey.CI]));

export default defineConfig({
  testDir: "./tests",
  outputDir: "test-results",
  // Validates .env once before any test starts.
  globalSetup: "./src/setup/globalSetup.ts",

  // Timeouts: the console is a heavy SPA. The values (and how they were measured) live in the Timeout enum.
  timeout: Timeout.TEST,
  expect: { timeout: Timeout.ELEMENT },

  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  // Every UI test signs in. With 4 workers the console sometimes answered "Authentication failed." to a valid
  // key (throttling of simultaneous sign-ins), so two workers is the tested, stable setting. Override: --workers=N.
  workers: 2,

  // html: report in playwright-report/ (npm run report). list: live progress in the terminal.
  reporter: [["html", { open: "never" }], ["list"]],

  use: {
    baseURL: getConsoleUrl(),
    // The Akeyless console exposes stable hooks as data-test="..." (not the default data-testid).
    testIdAttribute: "data-test",
    // HEADED=true npm test  (or: npm run test:headed). Headless by default, e.g. in CI.
    headless: firstDefined([EnvKey.HEADED]) !== "true",
    actionTimeout: Timeout.ACTION,
    navigationTimeout: Timeout.NAVIGATION,
    // Diagnostics only when something fails. Test data is random throw-away values (see README),
    // and the login step runs with tracing paused (see src/fixtures/akeylessFixtures.ts).
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
