import { ConsoleSection, LoginMode } from "../src/config/enums";
import { getEnv } from "../src/config/env";
import { test } from "../src/fixtures/akeylessFixtures";

// Feature: left-menu navigation under the signed-in identity.
// The api-key test identity is least privilege: it sees Home, Items and Gateways only.
// Admin sections are asserted as absent in that mode. GitHub / manual login may have a wider menu,
// so those modes still open the admin sections when the suite is run that way.
const API_KEY_VISIBLE_SECTIONS: ConsoleSection[] = [ConsoleSection.HOME, ConsoleSection.ITEMS, ConsoleSection.GATEWAYS];
const ADMIN_SECTIONS: ConsoleSection[] = [
  ConsoleSection.USERS_AND_AUTH_METHODS,
  ConsoleSection.ACCESS_ROLES,
  ConsoleSection.TARGETS,
];
const isApiKeyMode = getEnv().loginMode === LoginMode.API_KEY;

test.describe("Feature: Console navigation", () => {
  for (const section of API_KEY_VISIBLE_SECTIONS) {
    // What is checked:
    //   A section the signed-in identity is allowed to see is present in the left menu and opens its page.
    test(
      `the permitted "${section}" section opens from the left menu`,
      {
        annotation: {
          type: "description",
          description: `Sign in, click the permitted "${section}" section and check the browser is on that section's URL.`,
        },
      },
      async ({ consoleNavigationPage }) => {
        // 1. Precondition: sign-in lands on Home, so for Home we first move away to make the click meaningful.
        if (section === ConsoleSection.HOME) {
          await consoleNavigationPage.openSection(ConsoleSection.ITEMS);
        }

        // 2. Action + verify: click the permitted section (waits for the link, clicks, checks the URL).
        await consoleNavigationPage.openSection(section);
      }
    );
  }

  if (isApiKeyMode) {
    for (const section of ADMIN_SECTIONS) {
      // What is checked:
      //   The least-privilege api-key identity must not see admin sections in the left menu.
      test(
        `the admin "${section}" section is absent for the api-key test identity`,
        {
          annotation: {
            type: "description",
            description: `Sign in with the api-key test identity and check that "${section}" is not in the left menu.`,
          },
        },
        async ({ consoleNavigationPage }) => {
          // 1. The left menu is rendered after sign-in.
          // 2. The admin section is not listed.
          await consoleNavigationPage.expectSectionAbsent(section);
        }
      );
    }
  } else {
    for (const section of ADMIN_SECTIONS) {
      // What is checked:
      //   An identity that has admin console rights can open this section from the left menu.
      test(
        `the admin "${section}" section opens from the left menu`,
        {
          annotation: {
            type: "description",
            description: `Sign in with an admin-capable mode, click "${section}" and check the browser is on that section's URL.`,
          },
        },
        async ({ consoleNavigationPage }) => {
          // 1. Action + verify: click the admin section and check the URL.
          await consoleNavigationPage.openSection(section);
        }
      );
    }
  }
});
