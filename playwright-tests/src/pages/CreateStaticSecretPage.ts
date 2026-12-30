import { expect, type Locator, type Page } from "@playwright/test";
import { Timeout } from "../config/enums";
import { BasePage } from "./BasePage";

// The "Create Static Secret" form (Generic secret, Text format).
// Open it with ItemsPage.openCreateStaticSecretForm().
export class CreateStaticSecretPage extends BasePage {
  // ---- Locators (all selectors of this page live here) ----
  private readonly nameInput: Locator;
  private readonly locationInput: Locator;
  private readonly valueInput: Locator;
  private readonly finishButton: Locator;

  constructor(page: Page) {
    super(page);
    this.nameInput = page.getByRole("textbox", { name: "Name", exact: true });
    this.locationInput = page.getByRole("combobox", { name: "Location" });
    this.valueInput = page.getByRole("textbox", { name: "Value", exact: true });
    this.finishButton = page.getByRole("button", { name: "Finish" });
  }

  // ---- Actions ----

  // Fills the form and saves the secret.
  async createStaticSecret(folderPath: string, secretName: string, secretValue: string): Promise<void> {
    // 1. The form must be pre-filled with the folder we came from.
    await this.waitForElementWithAssert(this.nameInput, Timeout.ELEMENT, "Secret name field");
    await expect(this.locationInput, "Location should be the folder we came from").toHaveValue(`${folderPath}/`);

    // 2. Fill name and value; each field must hold what was typed.
    await this.fillAndVerify(this.nameInput, secretName, "Secret name field", Timeout.ELEMENT);
    await this.fillAndVerify(this.valueInput, secretValue, "Secret value field", Timeout.ELEMENT);

    // 3. Finish. clickWhenReady waits until the button is visible and enabled (required fields are valid).
    await this.clickWhenReady(this.finishButton, "Finish button", Timeout.ELEMENT);

    // 4. The creation form closes when the item was saved.
    await expect(this.page, "The create form should close after saving").not.toHaveURL(
      /\/items\/create\/static-secret/
    );
  }
}
