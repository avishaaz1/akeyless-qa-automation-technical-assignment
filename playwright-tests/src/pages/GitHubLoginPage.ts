import { expect, type Locator, type Page } from "@playwright/test";
import { Timeout } from "../config/enums";
import { BasePage } from "./BasePage";

// github.com's own sign-in page (not Akeyless). Used by LoginPage.loginWithGitHubOidc.
// If GitHub changes its page, this is the only file to touch.
export class GitHubLoginPage extends BasePage {
  // ---- Locators (all selectors of this page live here) ----
  private readonly usernameInput: Locator;
  private readonly passwordInput: Locator;
  private readonly signInButton: Locator;

  constructor(page: Page) {
    super(page);
    this.usernameInput = page.getByRole("textbox", { name: "Username or email address" });
    this.passwordInput = page.getByRole("textbox", { name: "Password", exact: true });
    // exact: GitHub also has a "Sign in with a passkey" button.
    this.signInButton = page.getByRole("button", { name: "Sign in", exact: true });
  }

  // ---- Actions ----

  // Signs in to GitHub and waits until we are past the login/session pages.
  async signIn(username: string, password: string): Promise<void> {
    // 1. Open GitHub's sign-in page and wait for its fields.
    await this.goto("https://github.com/login");
    await this.waitForElementWithAssert(this.usernameInput, Timeout.PAGE_LOAD, "GitHub username field");
    await this.waitForElementWithAssert(this.passwordInput, Timeout.PAGE_LOAD, "GitHub password field");

    // 2. Enter user and password only, then submit. The password never goes through fill() (see BasePage).
    await this.fillAndVerify(this.usernameInput, username, "GitHub username field", Timeout.PAGE_LOAD);
    await this.typeSecretWithoutReporting(this.passwordInput, password);
    await this.clickWhenReady(this.signInButton, "GitHub Sign in button", Timeout.PAGE_LOAD);

    // 3. Signed in once we left the login/session pages.
    await expect(this.page, "GitHub sign-in should complete").not.toHaveURL(/github\.com\/(login|session)/, {
      timeout: Timeout.PAGE_LOAD,
    });
  }
}
