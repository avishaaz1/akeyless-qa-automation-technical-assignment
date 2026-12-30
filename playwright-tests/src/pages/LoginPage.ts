import { expect, type Locator, type Page } from "@playwright/test";
import { Timeout } from "../config/enums";
import { logger } from "../utils/logger";
import { BasePage } from "./BasePage";
import { GitHubLoginPage } from "./GitHubLoginPage";

// All the ways to sign in to the Akeyless SaaS console:
//   loginWithApiKey       - Access ID + Access Key (default, stable in CI)
//   loginWithGitHubOidc   - GitHub account (see GitHubLoginPage) + the Akeyless GitHub/OIDC auth method
//   waitForManualLogin    - a human signs in (debugging)
export class LoginPage extends BasePage {
  // ---- Locators (all selectors of the Akeyless sign-in page live here) ----
  private readonly accessKeyTab: Locator;
  private readonly accessIdInput: Locator;
  private readonly accessKeyInput: Locator;
  private readonly signInButton: Locator;
  // Visible only after a successful login (left navigation of the console).
  private readonly itemsLink: Locator;
  // Red message the sign-in page shows when the console rejects the credentials.
  private readonly authenticationFailedMessage: Locator;

  private readonly gitHubLoginPage: GitHubLoginPage;

  constructor(page: Page) {
    super(page);
    this.accessKeyTab = page.getByRole("tab", { name: "Access Key" });
    this.accessIdInput = page.getByRole("textbox", { name: "Access ID" });
    this.accessKeyInput = page.getByRole("textbox", { name: "Access Key" });
    this.signInButton = page.getByRole("button", { name: "Sign in" });
    this.itemsLink = page.getByRole("link", { name: "Items" });
    this.authenticationFailedMessage = page.getByText("Authentication failed");

    this.gitHubLoginPage = new GitHubLoginPage(page);
  }

  // ---- Actions ----

  // Signs in with the Access ID and Access Key of an API-key auth method.
  async loginWithApiKey(accessId: string, accessKey: string): Promise<void> {
    // 1. Open the console and switch to the Access Key sign-in method.
    await this.goto("/");
    // The sign-in page is the first load of the SPA, so its tab gets the page-load time.
    await this.clickWhenReady(this.accessKeyTab, "Access Key sign-in option", Timeout.PAGE_LOAD);
    await this.waitForElementWithAssert(this.accessKeyInput, Timeout.ELEMENT, "Access Key field");

    // 2. Safety check: never type the key into a field that is not masked.
    await expect(this.accessKeyInput, "Access Key field should be masked").toHaveAttribute("type", "password");

    // 3. Fill the credentials (the field must hold them) and submit.
    await this.fillAndVerify(this.accessIdInput, accessId, "Access ID field", Timeout.ELEMENT);
    await this.typeSecretWithoutReporting(this.accessKeyInput, accessKey);
    await this.clickWhenReady(this.signInButton, "Sign in button", Timeout.ELEMENT);

    // 4. Logged in once the main navigation is visible (redirects and the console's first load).
    //    The page can also answer "Authentication failed." (wrong key, or the console throttling many
    //    parallel sign-ins). Wait for either outcome, so a rejection fails at once with a clear message
    //    instead of after the whole LOGIN timeout.
    await expect(
      this.itemsLink.or(this.authenticationFailedMessage),
      "Console navigation or a sign-in error should appear after submitting"
    ).toBeVisible({ timeout: Timeout.LOGIN });
    await expect(
      this.authenticationFailedMessage,
      'The console rejected the sign-in ("Authentication failed."): check the key, or run with fewer workers'
    ).toBeHidden();
  }

  // Signs in with a GitHub account through the Akeyless GitHub/OIDC auth method.
  // (1) sign in at github.com, (2) open the Akeyless OIDC login link; with a GitHub session it
  // returns straight to the console as the OIDC identity.
  async loginWithGitHubOidc(username: string, password: string, oidcLoginUrl: string): Promise<void> {
    // 1. Sign in at github.com.
    await this.gitHubLoginPage.signIn(username, password);

    // 2. Open the Akeyless OIDC login link; it redirects back to the console.
    await this.goto(oidcLoginUrl);

    // 3. Wait until the OIDC hand-off pages are done (so the session is stored), then for the console UI.
    await expect(this.page, "OIDC redirect should finish").not.toHaveURL(/login-oidc|oidc-login/, {
      timeout: Timeout.LOGIN,
    });
    await this.waitForElementWithAssert(this.itemsLink, Timeout.LOGIN, "Console navigation after OIDC login");
  }

  // Manual login: opens the console and waits while a human signs in with ANY method.
  // Nothing is typed by the test, so nothing can leak.
  async waitForManualLogin(timeoutMs: number): Promise<void> {
    await this.goto("/");
    logger.info("MANUAL LOGIN: sign in to the console in the opened browser window...");
    await this.waitForElementWithAssert(this.itemsLink, timeoutMs, "Console navigation (sign in manually)");
  }
}
