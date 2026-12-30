import { test as base, type Page } from "@playwright/test";
import { AkeylessHttpClient } from "../api/akeylessHttpClient";
import { ItemsApi } from "../api/itemsApi";
import { RolesApi } from "../api/rolesApi";
import { CreatedIdentitiesTracker } from "../test-data/createdIdentitiesTracker";
import { CreatedSecretsTracker } from "../test-data/createdSecretsTracker";
import { deleteTrackedSecrets } from "../flows/secretFlows";
import { deleteTrackedIdentities } from "../flows/temporaryIdentityFlows";
import { signInToConsole } from "../flows/signIn";
import { AccessIdentity } from "../config/enums";
import { getEnv, type TestEnv } from "../config/env";
import { getCredentials } from "../config/identities";
import { ConsoleNavigationPage } from "../pages/ConsoleNavigationPage";
import { CreateStaticSecretPage } from "../pages/CreateStaticSecretPage";
import { ItemsPage } from "../pages/ItemsPage";
import { registerSensitive } from "../utils/logger";

// Fixtures = objects every test can ask for by name. Playwright builds them before the test
// and tears them down after it.
interface TestFixtures {
  /** A page already signed in to the console (method chosen by LOGIN_MODE). */
  authenticatedPage: Page;
  itemsPage: ItemsPage;
  consoleNavigationPage: ConsoleNavigationPage;
  createStaticSecretPage: CreateStaticSecretPage;
  /** Every path registered here is deleted (API delete-item) after the test, even when the test failed. */
  createdSecretsTracker: CreatedSecretsTracker;
  /** Every temporary role + key registered here is deleted after the test (needs the ROLE_ADMIN identity). */
  createdIdentitiesTracker: CreatedIdentitiesTracker;
}

interface WorkerFixtures {
  env: TestEnv;
  /** Returns the (cached) API connection of one identity, e.g. apiClientFor(AccessIdentity.READ_ONLY). */
  apiClientFor: (identity: AccessIdentity) => AkeylessHttpClient;
  /** API connection of the default identity (the one the tests run as). */
  akeylessHttp: AkeylessHttpClient;
  itemsApi: ItemsApi;
  rolesApi: RolesApi;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // Worker-scoped: read and validate the environment once per worker.
  env: [
    async ({}, use) => {
      const env = getEnv();
      registerSensitive(env.accessKey);
      if (env.github) registerSensitive(env.github.password);
      await use(env);
    },
    { scope: "worker" },
  ],

  // Worker-scoped: one authenticated API connection (one token) per identity, created on first use.
  // To act as another party in a test, ask for it: apiClientFor(AccessIdentity.READ_ONLY).
  apiClientFor: [
    async ({ env }, use) => {
      const clients = new Map<AccessIdentity, AkeylessHttpClient>();
      await use((identity: AccessIdentity) => {
        let client = clients.get(identity);
        if (!client) {
          const { accessId, accessKey } = getCredentials(identity);
          client = new AkeylessHttpClient({ apiUrl: env.apiUrl, accessId, accessKey });
          clients.set(identity, client);
        }
        return client;
      });
    },
    { scope: "worker" },
  ],

  // The default identity's connection, shared by the API helpers below.
  akeylessHttp: [
    async ({ apiClientFor }, use) => {
      await use(apiClientFor(AccessIdentity.DEFAULT));
    },
    { scope: "worker" },
  ],

  itemsApi: [
    async ({ akeylessHttp }, use) => {
      await use(new ItemsApi(akeylessHttp));
    },
    { scope: "worker" },
  ],

  rolesApi: [
    async ({ akeylessHttp }, use) => {
      await use(new RolesApi(akeylessHttp));
    },
    { scope: "worker" },
  ],

  authenticatedPage: async ({ page, context, env, headless }, use, testInfo) => {
    await signInToConsole({ page, context, env, testInfo, isHeadless: headless });
    await use(page);
  },

  itemsPage: async ({ authenticatedPage }, use) => {
    await use(new ItemsPage(authenticatedPage));
  },

  consoleNavigationPage: async ({ authenticatedPage }, use) => {
    await use(new ConsoleNavigationPage(authenticatedPage));
  },

  createStaticSecretPage: async ({ authenticatedPage }, use) => {
    await use(new CreateStaticSecretPage(authenticatedPage));
  },

  createdSecretsTracker: async ({ itemsApi }, use, testInfo) => {
    const tracker = new CreatedSecretsTracker();
    await use(tracker);

    // Teardown: runs after the test, passed or failed.
    const notDeleted = await deleteTrackedSecrets(itemsApi, tracker);
    for (const path of notDeleted) {
      testInfo.annotations.push({ type: "cleanup-failed", description: path });
    }
  },

  createdIdentitiesTracker: async ({ apiClientFor }, use, testInfo) => {
    const tracker = new CreatedIdentitiesTracker();
    await use(tracker);

    // Teardown: nothing to do (and no ROLE_ADMIN key needed) when the test created no identity.
    if (tracker.list().length === 0) {
      return;
    }
    const notDeleted = await deleteTrackedIdentities(apiClientFor(AccessIdentity.ROLE_ADMIN), tracker);
    for (const authMethodName of notDeleted) {
      testInfo.annotations.push({ type: "cleanup-failed", description: authMethodName });
    }
  },
});

export { expect } from "@playwright/test";
