import { expect, type Locator, type Page } from "@playwright/test";
import { NewItemOption, Timeout } from "../config/enums";
import { BasePage } from "./BasePage";

// Each wheel step moves about 5 rows, less than the ~9 rows rendered, so no row is skipped.
const SCROLL_STEP_PX = 300;
const MAX_SCROLL_STEPS = 30;
// Searching a long folder takes time (Timeout.LIST_SEARCH), especially with several tests in parallel.
// Keep the folder small: leftover test secrets make this slower (see README, cleanup).

// The "type" column of a list row shows the same label as the matching New-menu entry.
const SECRET_TYPES_PATTERN = new RegExp(
  [NewItemOption.STATIC_SECRET, NewItemOption.DYNAMIC_SECRET, NewItemOption.ROTATED_SECRET].join("|")
);

// "Items" area of the console: opening a folder, checking its list, and starting item creation.
// Which item type to create is chosen with the NewItemOption enum. Each creation form has its own page
// object (today: CreateStaticSecretPage).
export class ItemsPage extends BasePage {
  // ---- Locators (all selectors of this page live here; if the console UI changes, edit this block) ----
  private readonly newItemButton: Locator;
  private readonly itemsTable: Locator;
  private readonly emptyFolderHeading: Locator;
  // The header row ("Sort by ... Type") is also a row, so look for the first row that is an item.
  private readonly firstItemRow: Locator;

  constructor(page: Page) {
    super(page);
    // data-test hook: the text "New" collides with the "What's new" link.
    this.newItemButton = page.getByTestId("new-item-button");
    this.itemsTable = page.getByRole("table");
    this.emptyFolderHeading = page.getByRole("heading", { name: "This folder is empty" });
    this.firstItemRow = page.getByRole("row", { name: SECRET_TYPES_PATTERN }).first();
  }

  // An entry of the "New" menu, for example NewItemOption.STATIC_SECRET.
  private newMenuEntry(option: NewItemOption): Locator {
    return this.page.getByRole("button", { name: option, exact: true });
  }

  // A list row shows the secret name followed by its type. Takes the name, so it is a method, not a field.
  private secretRow(secretName: string): Locator {
    return this.page.getByRole("row", { name: new RegExp(`${secretName}\\s+${NewItemOption.STATIC_SECRET}`) });
  }

  // ---- Actions ----

  // Opens a folder directly. The console builds folder URLs as /items/folder/<base64 of "/path/to/folder/">,
  // which is faster and more stable than clicking through every folder level.
  async openFolder(folderPath: string): Promise<void> {
    const encodedPath = encodeURIComponent(Buffer.from(`${folderPath}/`).toString("base64"));
    await this.goto(`/items/folder/${encodedPath}`);
    // The URL is the folder page, and the toolbar is rendered.
    await this.expectUrl(/\/items\/folder\//);
    await this.waitForElementWithAssert(this.newItemButton, Timeout.PAGE_LOAD, "Items toolbar (New button)");
  }

  // Opens the "New" menu of the current folder and clicks one of its entries. Works for every item type
  // in the NewItemOption enum; afterwards the browser must be on a creation form (/items/create/...).
  async openNewItemForm(option: NewItemOption): Promise<void> {
    // 1. Open the "New" menu.
    await this.clickWhenReady(this.newItemButton, "New button");
    // 2. The menu shows the item types; pick the requested one.
    await this.clickWhenReady(this.newMenuEntry(option), `"${option}" menu entry`);
    // 3. The browser moved to a creation form.
    await this.expectUrl(/\/items\/create\//);
  }

  // Opens the "Create Static Secret" form (New > Static Secret).
  async openCreateStaticSecretForm(): Promise<void> {
    await this.openNewItemForm(NewItemOption.STATIC_SECRET);
    await this.expectUrl(/\/items\/create\/static-secret/);
  }

  // The folder list is virtualized: only ~9 rows exist in the DOM, the rest appear while scrolling.
  // So "is it listed?" means "scroll the list down until the row shows up".
  async expectSecretListed(secretName: string): Promise<void> {
    const row = this.secretRow(secretName);
    await this.waitForElementWithAssert(this.firstItemRow, Timeout.PAGE_LOAD, "Folder list (first row)");

    await expect(async () => {
      if (!(await row.isVisible())) {
        await this.scrollListDown();
      }
      await expect(row).toBeVisible({ timeout: Timeout.RETRY_PROBE });
    }, `Secret row "${secretName}" should appear while scrolling the list`).toPass({
      timeout: Timeout.LIST_SEARCH,
    });
  }

  // Scrolls through the whole list (bounded) and makes sure the row never shows up.
  // Best effort: the API check (ItemsApi.itemExists) is the authoritative one.
  // After the last secret is deleted the folder is empty: either the "This folder is empty" heading
  // or an empty table with no item rows. Do not scroll in that state: the empty-layer overlay
  // intercepts hover on the table.
  async expectSecretNotListed(secretName: string): Promise<void> {
    const row = this.secretRow(secretName);
    await expect(
      this.itemsTable.or(this.emptyFolderHeading),
      "Folder list or empty-folder message should be visible"
    ).toBeVisible({ timeout: Timeout.PAGE_LOAD });

    if ((await this.emptyFolderHeading.isVisible()) || !(await this.firstItemRow.isVisible())) {
      await expect(row, `Secret "${secretName}" should not be listed in an empty folder`).toHaveCount(0);
      return;
    }

    for (let step = 0; step < MAX_SCROLL_STEPS; step++) {
      await expect(row).toHaveCount(0);
      await this.scrollListDown();
    }
  }

  private async scrollListDown(): Promise<void> {
    await this.itemsTable.hover();
    await this.page.mouse.wheel(0, SCROLL_STEP_PX);
  }
}
