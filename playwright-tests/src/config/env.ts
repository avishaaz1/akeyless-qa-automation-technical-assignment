import { AccessIdentity, EnvKey, LoginMode } from "./enums";
import { firstDefined, required } from "./envReader";
import { getCredentials } from "./identities";

export interface TestEnv {
  consoleUrl: string;
  apiUrl: string;
  /** Credentials of AccessIdentity.DEFAULT (the identity the tests run as). */
  accessId: string;
  accessKey: string;
  /** Folder where test secrets are created, normalized as "/a/b/c" (no trailing slash). */
  candidatePath: string;
  /** Prefix for generated secret names; a unique suffix is appended on every run. */
  secretNamePrefix: string;
  /** Access Role that holds the rules for CANDIDATE_PATH (used by the permission test). */
  accessRoleName: string;
  /** ApiKey signs in automatically (CI default); Manual waits while you sign in by hand (headed only). */
  loginMode: LoginMode;
  /** Only set when LOGIN_MODE=github. */
  github?: { username: string; password: string; oidcLoginUrl: string };
}

// Secrets, UI folder checks and cleanup all use this folder. The Access Role item-rule must be
// "<this path>/*" (Apply Recursive), otherwise create/delete land outside the granted path.
const DEFAULT_CANDIDATE_PATH = "/Candidate GitHub Access/login/avishaaz1/playwright-tests/";
// Dedicated role of the Playwright API key. Do not point this at avishai-role (Task 2, no delete).
const DEFAULT_ACCESS_ROLE_NAME = "/Candidate GitHub Access/login/avishaaz1/playwright-test-role";
const DEFAULT_SECRET_NAME_PREFIX = "PlaywrightSecret";
const DEFAULT_CONSOLE_URL = "https://console.akeyless.io";
const DEFAULT_API_URL = "https://api.akeyless.io";
const DEFAULT_AUTH_URL = "https://auth.akeyless.io";

// "/Candidate GitHub Access/login/avishaaz1/playwright-tests/" -> "/Candidate GitHub Access/login/avishaaz1/playwright-tests"
export function normalizeFolderPath(folderPath: string): string {
  const trimmed = folderPath.trim().replace(/\/+$/, "");
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function getLoginMode(): LoginMode {
  const mode = firstDefined([EnvKey.LOGIN_MODE]) ?? LoginMode.API_KEY;
  const allowed: string[] = Object.values(LoginMode);
  if (!allowed.includes(mode)) {
    throw new Error(`${EnvKey.LOGIN_MODE} must be one of: ${allowed.join(", ")}`);
  }
  return mode as LoginMode;
}

// Safe to call without secrets (used by playwright.config.ts).
export function getConsoleUrl(): string {
  return firstDefined([EnvKey.CONSOLE_URL]) ?? DEFAULT_CONSOLE_URL;
}

// Validate and return everything the tests need. Fails fast with a clear message.
export function getEnv(): TestEnv {
  const loginMode = getLoginMode();
  const candidatePath = normalizeFolderPath(firstDefined([EnvKey.CANDIDATE_PATH]) ?? DEFAULT_CANDIDATE_PATH);
  const defaultCredentials = getCredentials(AccessIdentity.DEFAULT);
  return {
    consoleUrl: getConsoleUrl(),
    apiUrl: firstDefined([EnvKey.API_URL]) ?? DEFAULT_API_URL,
    accessId: defaultCredentials.accessId,
    accessKey: defaultCredentials.accessKey,
    candidatePath,
    secretNamePrefix: firstDefined([EnvKey.SECRET_NAME]) ?? DEFAULT_SECRET_NAME_PREFIX,
    accessRoleName: firstDefined([EnvKey.ACCESS_ROLE_NAME]) ?? DEFAULT_ACCESS_ROLE_NAME,
    loginMode,
    github: loginMode === LoginMode.GITHUB ? getGitHubSettings() : undefined,
  };
}

// GitHub mode: GitHub credentials + the Access ID of the Akeyless GitHub/OIDC auth method.
function getGitHubSettings(): NonNullable<TestEnv["github"]> {
  const oidcAccessId = required([EnvKey.GITHUB_OIDC_ACCESS_ID]);
  const authUrl = firstDefined([EnvKey.AUTH_URL]) ?? DEFAULT_AUTH_URL;
  const redirectUri = encodeURIComponent(`${getConsoleUrl()}/login-oidc`);

  return {
    username: required([EnvKey.GITHUB_USERNAME]),
    password: required([EnvKey.GITHUB_PASSWORD]),
    oidcLoginUrl: `${authUrl}/oidc-login?access_id=${oidcAccessId}&redirect_uri=${redirectUri}&is_short_token=true`,
  };
}
