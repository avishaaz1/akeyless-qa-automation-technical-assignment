import { buildRandomTestSecret } from "../src/test-data/secretData";
import { createStaticSecretViaUi } from "../src/flows/secretFlows";
import { expect, test } from "../src/fixtures/akeylessFixtures";

// Feature: creating a Static Secret through the console UI.
// The secret is unique per test and deleted by the createdSecretsTracker fixture afterwards.
test.describe("Feature: Create static secret", () => {
  // What is checked:
  //   A signed-in user opens the candidate folder, uses New > Static Secret, fills name and value and saves.
  //   The new secret must then (1) appear in the folder list in the UI and
  //   (2) store exactly the value that was typed (read back through the API).
  test(
    "user creates a static secret in the UI; it is listed in the folder and stores the typed value",
    {
      annotation: {
        type: "description",
        description:
          "Create a static secret through the UI, then check it is listed in the folder and its stored value equals the typed value (API).",
      },
    },
    async ({ itemsPage, createStaticSecretPage, itemsApi, createdSecretsTracker, env }) => {
      const secret = buildRandomTestSecret(env);

      // 1. Create the secret through the UI.
      await test.step("Create the secret through the UI (New > Static Secret > Finish)", async () => {
        await createStaticSecretViaUi({
          itemsPage,
          createStaticSecretPage,
          tracker: createdSecretsTracker,
          env,
          secret,
        });
      });

      // 2. Verify in the UI: the secret is listed in the folder.
      await test.step("The secret is listed in the folder", async () => {
        await itemsPage.openFolder(env.candidatePath);
        await itemsPage.expectSecretListed(secret.name);
      });

      // 3. Verify through the API: the stored value equals what was typed in the UI.
      //    Boolean compare, so a failure never prints values.
      await test.step("The stored value equals the typed value (API)", async () => {
        const apiValue = await itemsApi.getSecretValue(secret.path);
        expect(apiValue === secret.value, "API value should match the value entered in the UI").toBe(true);
      });
    }
  );
});
