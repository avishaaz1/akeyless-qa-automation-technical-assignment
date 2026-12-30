import { ConsoleSection } from "../src/config/enums";
import { test } from "../src/fixtures/akeylessFixtures";

// Feature: navigating the console through the left menu.
// No data is created, so no cleanup is needed. One test per section (from the ConsoleSection enum),
// so a broken section is reported by name and the others still run.
test.describe("Feature: Console navigation", () => {
  for (const section of Object.values(ConsoleSection)) {
    // What is checked:
    //   Clicking the section in the left menu moves the browser to that section's page.
    test(
      `the "${section}" section opens from the left menu`,
      {
        annotation: {
          type: "description",
          description: `Sign in, click "${section}" in the left menu and check the browser is on that section's URL.`,
        },
      },
      async ({ consoleNavigationPage }) => {
        // 1. Precondition: sign-in lands on Home, so for Home we first move away to make the click meaningful.
        if (section === ConsoleSection.HOME) {
          await consoleNavigationPage.openSection(ConsoleSection.ITEMS);
        }

        // 2. Action + verify: click the section in the left menu (waits for the link, clicks, checks the URL).
        await consoleNavigationPage.openSection(section);
      }
    );
  }
});
