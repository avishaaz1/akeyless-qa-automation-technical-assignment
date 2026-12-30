// The single place for every fixed name used by the tests: .env keys, Akeyless API endpoints,
// permissions, console menu labels and identities. Nothing else in the project should contain these
// as raw strings. To support something new, ADD a member here first, then use it.

// ---------------------------------------------------------------------------------------------
// .env keys (variable names only, never values). Mirrors .env.example.
// ---------------------------------------------------------------------------------------------
export enum EnvKey {
  // Where things are
  CONSOLE_URL = "AKEYLESS_CONSOLE_URL",
  API_URL = "AKEYLESS_API_URL",
  AUTH_URL = "AKEYLESS_AUTH_URL",
  GATEWAY_API_URL = "AKEYLESS_GATEWAY_API_URL",

  // Identity "Default": the key the tests use. CLI_* and ADMIN_* are accepted as alternative names.
  ACCESS_ID = "AKEYLESS_ACCESS_ID",
  ACCESS_KEY = "AKEYLESS_ACCESS_KEY",
  CLI_ACCESS_ID = "CLI_ACCESS_ID",
  CLI_ACCESS_KEY = "CLI_ACCESS_KEY",
  ADMIN_ACCESS_ID = "ADMIN_ACCESS_ID",
  ADMIN_ACCESS_KEY = "ADMIN_ACCESS_KEY",

  // Other identities (see AccessIdentity)
  READ_ONLY_ACCESS_ID = "READONLY_ACCESS_ID",
  READ_ONLY_ACCESS_KEY = "READONLY_ACCESS_KEY",
  SCRIPT_ACCESS_ID = "SCRIPT_ACCESS_ID",
  SCRIPT_ACCESS_KEY = "SCRIPT_ACCESS_KEY",
  GATEWAY_ACCESS_ID = "GATEWAY_ACCESS_ID",
  GATEWAY_ACCESS_KEY = "GATEWAY_ACCESS_KEY",
  ROLE_ADMIN_ACCESS_ID = "ROLE_ADMIN_ACCESS_ID",
  ROLE_ADMIN_ACCESS_KEY = "ROLE_ADMIN_ACCESS_KEY",

  // Test data
  CANDIDATE_PATH = "CANDIDATE_PATH",
  SECRET_NAME = "SECRET_NAME",
  ACCESS_ROLE_NAME = "ACCESS_ROLE_NAME",

  // Console login
  LOGIN_MODE = "LOGIN_MODE",
  GITHUB_USERNAME = "GITHUB_USERNAME",
  GITHUB_PASSWORD = "GITHUB_PASSWORD",
  GITHUB_OIDC_ACCESS_ID = "GITHUB_OIDC_ACCESS_ID",

  // Behavior switches
  LOG_SECRET_VALUES = "LOG_SECRET_VALUES",
  HEADED = "HEADED",
  CI = "CI",
}

// ---------------------------------------------------------------------------------------------
// How the tests sign in to the console (LOGIN_MODE).
// ---------------------------------------------------------------------------------------------
export enum LoginMode {
  API_KEY = "api-key", // Access ID + Access Key (default, stable in CI)
  GITHUB = "github", // GitHub account + the Akeyless GitHub/OIDC auth method
  MANUAL = "manual", // a human signs in (debugging, headed only)
}

// ---------------------------------------------------------------------------------------------
// Who is calling: one API key per party, so a test can act as a different role.
// The environment variables of each identity are mapped in config/identities.ts.
// ---------------------------------------------------------------------------------------------
export enum AccessIdentity {
  DEFAULT = "default", // the test identity (full rights on the candidate folder)
  READ_ONLY = "read-only", // can read and list only: used for negative (permission) tests
  SCRIPT = "script", // Task 4 script: reads the dynamic secret only
  GATEWAY = "gateway", // identity of the local Gateway
  ROLE_ADMIN = "role-admin", // may create/update/delete roles and keys: used to build temporary test identities
}

// ---------------------------------------------------------------------------------------------
// Waiting times in milliseconds. Chosen from measurements of the live console (2026-12-28,
// API-key sign-in, headless Chromium, 6 runs each):
//   1 worker : sign-in 12-21 s (avg 16 s) | open folder 7-10 s (avg 9.5 s) | open "New" form 5-7 s (avg 6 s) | menu click ~1.6 s
//   4 workers: sign-in ~20 s | open folder ~17 s | "New" form 8-10 s; a cold start needed more than the old
//              15 s limit just to show the sign-in page, so 4 of 6 runs failed with 15 s.
// Rule of thumb: a limit is about twice the slowest measured value, so a slow console is tolerated while a
// real defect still fails within about a minute. Re-measure and adjust HERE when the console changes speed.
// ---------------------------------------------------------------------------------------------
export enum Timeout {
  ELEMENT = 30_000, // an element on a page that is already loaded (form field, button) + default for expect()
  PAGE_LOAD = 45_000, // an element that appears after navigating (sign-in page, folder toolbar, list, external sites)
  LOGIN = 60_000, // after submitting credentials until the console menu is visible
  LIST_SEARCH = 60_000, // scrolling a long folder list until the wanted row shows up
  PERMISSION_PROPAGATION = 30_000, // a new permission becoming effective in the API
  RETRY_PROBE = 1_000, // one short check inside a retry loop
  ACTION = 30_000, // Playwright click / fill
  NAVIGATION = 60_000, // page.goto
  TEST = 180_000, // one whole test (sign-in + folder + form + checks, with several workers running)
  MANUAL_LOGIN = 300_000, // time a human gets to sign in (LOGIN_MODE=manual, headed only)
}

// ---------------------------------------------------------------------------------------------
// Akeyless REST API endpoints (https://api.akeyless.io/<endpoint>, always POST + JSON).
// ---------------------------------------------------------------------------------------------
export enum ApiEndpoint {
  AUTH = "auth",
  // items
  CREATE_SECRET = "create-secret",
  DELETE_ITEM = "delete-item",
  DESCRIBE_ITEM = "describe-item",
  GET_SECRET_VALUE = "get-secret-value",
  LIST_ITEMS = "list-items",
  // roles
  ASSOC_ROLE_AUTH_METHOD = "assoc-role-am",
  CREATE_ROLE = "create-role",
  DELETE_ROLE = "delete-role",
  LIST_ROLES = "list-roles",
  SET_ROLE_RULE = "set-role-rule",
  // auth methods (the "keys")
  CREATE_API_KEY_AUTH_METHOD = "auth-method-create-api-key",
  DELETE_AUTH_METHOD = "auth-method-delete",
}

// ---------------------------------------------------------------------------------------------
// Permissions of an Access Role.
// ---------------------------------------------------------------------------------------------
export enum RoleCapability {
  READ = "read",
  LIST = "list",
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  DENY = "deny",
}

// What a role rule applies to. NOTE: `delete` on a role-rule does NOT let you delete items;
// for items it must be in an item-rule.
export enum RuleType {
  ITEM_RULE = "item-rule",
  ROLE_RULE = "role-rule",
  AUTH_METHOD_RULE = "auth-method-rule",
  TARGET_RULE = "target-rule",
}

// ---------------------------------------------------------------------------------------------
// Console UI labels. The value is the visible text of the option (checked against the live console).
// ---------------------------------------------------------------------------------------------

// Entries of the "New" menu in the Items page.
export enum NewItemOption {
  ENCRYPTION_KEY = "Encryption Key",
  STATIC_SECRET = "Static Secret",
  PASSWORD = "Password",
  FILE = "File",
  ROTATED_SECRET = "Rotated Secret",
  DYNAMIC_SECRET = "Dynamic Secret",
  SSH_CERT_ISSUER = "SSH Cert Issuer",
  PKI_CERT_ISSUER = "PKI Cert Issuer",
  TOKENIZER = "Tokenizer",
  CERTIFICATE = "Certificate",
  USC = "USC",
  OIDC_APP = "OIDC App",
}

// Main areas of the left navigation (for future page objects).
export enum ConsoleSection {
  HOME = "Home",
  ITEMS = "Items",
  USERS_AND_AUTH_METHODS = "Users & Auth Methods",
  ACCESS_ROLES = "Access Roles",
  TARGETS = "Targets",
  GATEWAYS = "Gateways",
}
