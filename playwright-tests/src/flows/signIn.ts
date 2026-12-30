import type { BrowserContext, Page, TestInfo } from "@playwright/test";
import { LoginMode, Timeout } from "../config/enums";
import type { TestEnv } from "../config/env";
import { LoginPage } from "../pages/LoginPage";

export interface SignInParams {
  page: Page;
  context: BrowserContext;
  env: TestEnv;
  testInfo: TestInfo;
  isHeadless: boolean;
}

// Signs in to the console with the method selected by LOGIN_MODE (see the LoginMode enum).
export async function signInToConsole(params: SignInParams): Promise<void> {
  const { page, context, env, testInfo, isHeadless } = params;
  const loginPage = new LoginPage(page);

  if (env.loginMode === LoginMode.MANUAL) {
    // Manual login needs a visible browser and extra time on top of the normal test timeout.
    if (isHeadless) {
      throw new Error("LOGIN_MODE=manual requires a headed browser (use --headed or HEADED=true)");
    }
    testInfo.setTimeout(testInfo.timeout + Timeout.MANUAL_LOGIN);
    await loginPage.waitForManualLogin(Timeout.MANUAL_LOGIN);
    return;
  }

  if (env.loginMode === LoginMode.GITHUB && env.github) {
    const { username, password, oidcLoginUrl } = env.github;
    await runWithTracingPaused(context, () => loginPage.loginWithGitHubOidc(username, password, oidcLoginUrl));
    return;
  }

  await runWithTracingPaused(context, () => loginPage.loginWithApiKey(env.accessId, env.accessKey));
}

// Runs the sign-in while the trace chunk is stopped, then starts a fresh chunk. The runner records
// every action in the trace, so credentials must not be typed while it is recording.
async function runWithTracingPaused(context: BrowserContext, signIn: () => Promise<void>): Promise<void> {
  let tracingPaused = false;
  try {
    await context.tracing.stopChunk();
    tracingPaused = true;
  } catch {
    // Tracing is not running (for example when trace is "off"): nothing to pause.
  }

  try {
    await signIn();
  } finally {
    if (tracingPaused) {
      await context.tracing.startChunk();
    }
  }
}
