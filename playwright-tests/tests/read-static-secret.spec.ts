import { buildRandomTestSecret } from "../src/test-data/secretData";
import { createSecretViaApi } from "../src/flows/secretFlows";
import { expect, test } from "../src/fixtures/akeylessFixtures";
import { logTestValue } from "../src/utils/logger";

// Feature: reading an existing Static Secret.
// Each test creates its own secret through the API (fast precondition) and the tracker fixture deletes it.
test.describe("Feature: Read static secret", () => {
  // What is checked:
  //   A secret that exists in the candidate folder is shown in the folder list of the console.
  test(
    "an existing secret is shown in the folder list",
    {
      annotation: {
        type: "description",
        description: "Create a secret through the API, open its folder in the UI and check that its row is listed.",
      },
    },
    async ({ itemsPage, itemsApi, createdSecretsTracker, env }) => {
      // 1. Precondition: the secret exists.
      const secret = buildRandomTestSecret(env);
      await createSecretViaApi(itemsApi, createdSecretsTracker, secret);

      // 2. Open the folder and look for the secret in the list.
      await itemsPage.openFolder(env.candidatePath);
      await itemsPage.expectSecretListed(secret.name);
    }
  );

  // What is checked:
  //   The secret value can be fetched through the API, equals the value it was created with,
  //   and is written to the test log (masked unless LOG_SECRET_VALUES=true).
  test(
    "the secret value can be read through the API and matches the created value",
    {
      annotation: {
        type: "description",
        description:
          "Create a secret through the API, fetch its value, write it to the log (masked) and check it equals the created value.",
      },
    },
    async ({ itemsApi, createdSecretsTracker, env }) => {
      // 1. Precondition: the secret exists.
      const secret = buildRandomTestSecret(env);
      await createSecretViaApi(itemsApi, createdSecretsTracker, secret);

      // 2. Fetch the value through the API.
      const apiValue = await itemsApi.getSecretValue(secret.path);

      // 3. Write it to the log (masked unless LOG_SECRET_VALUES=true).
      logTestValue(`Value of ${secret.name}`, apiValue);

      // 4. It must equal the value the secret was created with. Boolean compare: a failure never prints values.
      expect(apiValue === secret.value, "API value should match the created value").toBe(true);
    }
  );
});
