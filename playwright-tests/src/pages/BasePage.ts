import { expect, type Locator, type Page } from "@playwright/test";
import { Timeout } from "../config/enums";

// Makes each exposed browser function unique, so a page can receive several secrets.
let secretFunctionCounter = 0;

// Shared behavior for every page object: navigation, object-driven waits and safe typing of secrets.
// No hard-coded sleeps anywhere: every wait is an assertion on a concrete element.
export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  // Opens a URL (relative to baseURL, or absolute). Returns at "domcontentloaded": the console loads
  // third-party widgets that can delay the "load" event past 30 s when several tests run in parallel.
  // Readiness is proven by the element / URL assertions each page object makes right after.
  protected async goto(url: string): Promise<void> {
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
  }

  // Object-driven wait: waits for THIS locator to be visible, for at most `timeoutMs`.
  // On failure the message names the element and the time we waited.
  protected async waitForElementWithAssert(
    locator: Locator,
    timeoutMs: number = Timeout.ELEMENT,
    description: string = "Element"
  ): Promise<void> {
    await expect(locator, `${description} should be visible within ${timeoutMs} ms`).toBeVisible({
      timeout: timeoutMs,
    });
  }

  // Clicks an element only when it is on screen AND enabled. Each step is an assertion with a clear message:
  //   1. the element appears   2. it is enabled   3. it is clicked
  protected async clickWhenReady(
    locator: Locator,
    description: string,
    timeoutMs: number = Timeout.ELEMENT
  ): Promise<void> {
    await this.waitForElementWithAssert(locator, timeoutMs, description);
    await expect(locator, `${description} should be enabled`).toBeEnabled({ timeout: timeoutMs });
    await locator.click();
  }

  // Types a NON-secret value into a field and checks that the field really holds it.
  // (For passwords and keys use typeSecretWithoutReporting.)
  protected async fillAndVerify(
    locator: Locator,
    value: string,
    description: string,
    timeoutMs: number = Timeout.ELEMENT
  ): Promise<void> {
    await this.waitForElementWithAssert(locator, timeoutMs, description);
    await locator.fill(value);
    await expect(locator, `${description} should contain the typed value`).toHaveValue(value);
  }

  // Asserts that the browser is (or soon will be) on a URL matching the pattern.
  protected async expectUrl(pattern: RegExp): Promise<void> {
    await expect(this.page).toHaveURL(pattern);
  }

  // Types a secret (password, access key) into a field without writing it to traces or reports.
  // Afterwards it only checks that the field is not empty (never reads the value back).
  // Why not locator.fill(secret)? Playwright records the step title as `Fill "<secret>"` in the trace
  // and the HTML report. Here the page asks for the value through a one-time function instead,
  // so the secret never appears as an argument of any recorded Playwright call.
  protected async typeSecretWithoutReporting(input: Locator, secret: string): Promise<void> {
    const functionName = `__secretOnce${++secretFunctionCounter}`;
    let alreadyServed = false;
    await this.page.exposeFunction(functionName, () => {
      if (alreadyServed) return "";
      alreadyServed = true;
      return secret;
    });

    await input.evaluate(async (element: HTMLInputElement, name: string) => {
      const getSecret = (window as unknown as Record<string, () => Promise<string>>)[name];
      if (!getSecret) throw new Error("secret function is not available in the page");
      // React-controlled inputs only notice changes made through the native setter + an input event.
      const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      nativeSetter?.call(element, await getSecret());
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, functionName);

    await expect(input, "The secret field should be filled").not.toHaveValue("");
  }
}
