import { buildRandomTestSecret } from "../src/test-data/secretData";
import { createSecretViaApi } from "../src/flows/secretFlows";
import { expect, test } from "../src/fixtures/akeylessFixtures";

// Feature: deleting a Static Secret.
// Needs `delete` in the ITEM rule of the key's Access Role (see README, "Permissions needed").
test.describe("Feature: Delete static secret", () => {
  // What is checked:
  //   After a secret is deleted it no longer exists in the API and is no longer listed in the folder in the UI.
  test(
    "a deleted secret no longer exists in the API and is not listed in the folder",
    {
      annotation: {
        type: "description",
        description:
          "Create a secret through the API, delete it, then check it is gone in the API and in the folder list of the UI.",
      },
    },
    async ({ itemsPage, itemsApi, createdSecretsTracker, env }) => {
      // 1. Precondition: the secret exists.
      const secret = buildRandomTestSecret(env);
      await createSecretViaApi(itemsApi, createdSecretsTracker, secret);

      // 2. Delete it through the API.
      await test.step("Delete the secret through the API", async () => {
        await itemsApi.deleteItem(secret.path);
      });

      // 3. Verify in the API.
      await test.step("The item is gone in the API", async () => {
        expect(await itemsApi.itemExists(secret.path), "item should no longer exist").toBe(false);
      });

      // 4. Verify in the UI.
      await test.step("The item is not listed in the UI", async () => {
        await itemsPage.openFolder(env.candidatePath);
        await itemsPage.expectSecretNotListed(secret.name);
      });
    }
  );
});
