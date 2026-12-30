import { expect, type Locator, type Page } from "@playwright/test";
import { ConsoleSection, Timeout } from "../config/enums";
import { BasePage } from "./BasePage";

// The URL each section opens (checked against the live console). If Akeyless renames a route,
// this is the only place to edit.
const SECTION_URL: Record<ConsoleSection, RegExp> = {
  [ConsoleSection.HOME]: /\/home/,
  [ConsoleSection.ITEMS]: /\/items/,
  [ConsoleSection.USERS_AND_AUTH_METHODS]: /\/auth-methods/,
  [ConsoleSection.ACCESS_ROLES]: /\/access-roles/,
  [ConsoleSection.TARGETS]: /\/targets/,
  [ConsoleSection.GATEWAYS]: /\/gateways/,
};

// Left navigation of the console: opening one of the main areas (ConsoleSection enum).
export class ConsoleNavigationPage extends BasePage {
  // ---- Locators (all selectors of this page live here; if the console UI changes, edit this block) ----
  private readonly navigation: Locator;

  constructor(page: Page) {
    super(page);
    this.navigation = page.getByRole("navigation");
  }

  // The menu link of one section, for example ConsoleSection.ACCESS_ROLES.
  private sectionLink(section: ConsoleSection): Locator {
    return this.navigation.getByRole("link", { name: section, exact: true });
  }

  // ---- Actions ----

  // Clicks a section in the left menu. Afterwards the browser must be on that section's URL.
  async openSection(section: ConsoleSection): Promise<void> {
    // 1. The link appears in the menu, is enabled, and is clicked.
    await this.clickWhenReady(this.sectionLink(section), `"${section}" menu link`);
    // 2. The browser moved to the section.
    await this.expectUrl(SECTION_URL[section]);
  }

  // Least-privilege check: this section must not appear in the left menu.
  async expectSectionAbsent(section: ConsoleSection): Promise<void> {
    await this.waitForElementWithAssert(this.navigation, Timeout.PAGE_LOAD, "Left navigation");
    await expect(this.sectionLink(section), `"${section}" menu link should be absent`).toHaveCount(0);
  }
}
