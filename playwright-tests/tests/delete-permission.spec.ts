import { AkeylessApiError } from "../src/api/akeylessHttpClient";
import { AccessIdentity, RoleCapability, Timeout } from "../src/config/enums";
import { isIdentityConfigured } from "../src/config/identities";
import { expect, test } from "../src/fixtures/akeylessFixtures";
import { createSecretViaApi } from "../src/flows/secretFlows";
import { createTemporaryIdentity } from "../src/flows/temporaryIdentityFlows";
import { buildRandomTestSecret } from "../src/test-data/secretData";

// Feature: the `delete` permission decides whether a key can delete a secret.
// Each test builds a brand-new role + key (a temporary party) so the permissions are exactly known, and the
// createdIdentitiesTracker fixture deletes that role + key afterwards. API only (no browser needed).
// Needs the ROLE_ADMIN identity (a key that may create roles and keys); skipped when it is not configured.
const ROLE_ADMIN_MISSING = "ROLE_ADMIN_ACCESS_ID / ROLE_ADMIN_ACCESS_KEY are not set in .env";

test.describe("Feature: Delete permission of a new key", () => {
  // What is checked:
  //   A new key whose role contains `delete` on the candidate folder can delete a secret there, and the secret
  //   is really gone afterwards.
  test(
    "a new key with delete permission can delete a secret",
    {
      annotation: {
        type: "description",
        description:
          "Create a role + key with read, list and delete on the folder, delete a secret with that key, then check the secret no longer exists.",
      },
    },
    async ({ apiClientFor, itemsApi, createdSecretsTracker, createdIdentitiesTracker, env }) => {
      test.skip(!isIdentityConfigured(AccessIdentity.ROLE_ADMIN), ROLE_ADMIN_MISSING);

      // 1. Precondition: a secret exists (created with the normal test key).
      const secret = buildRandomTestSecret(env);
      await createSecretViaApi(itemsApi, createdSecretsTracker, secret);

      // 2. A new key that may read, list and delete items in the candidate folder.
      const newKeyItemsApi = await createTemporaryIdentity({
        roleAdminHttp: apiClientFor(AccessIdentity.ROLE_ADMIN),
        apiUrl: env.apiUrl,
        folderPath: env.candidatePath,
        itemCapabilities: [RoleCapability.READ, RoleCapability.LIST, RoleCapability.DELETE],
        tracker: createdIdentitiesTracker,
      });

      // 3. Delete the secret with the new key. A new permission can take a moment to take effect, so retry.
      await test.step("Delete the secret with the new key", async () => {
        await expect(async () => {
          await newKeyItemsApi.deleteItem(secret.path);
        }, "the new key should be allowed to delete the secret").toPass({ timeout: Timeout.PERMISSION_PROPAGATION });
      });

      // 4. Verify with the normal test key that the secret is gone.
      expect(await itemsApi.itemExists(secret.path), "the secret should no longer exist").toBe(false);
    }
  );

  // What is checked (negative test):
  //   A new key that has read and list but NOT `delete` is refused (HTTP 401/403) when it tries to delete a
  //   secret, and the secret is still there afterwards. Together with the test above this shows that the
  //   `delete` permission is what makes the difference.
  test(
    "a new key without delete permission is refused when it tries to delete a secret",
    {
      annotation: {
        type: "description",
        description:
          "Create a role + key with read and list only, check it works, try to delete a secret, expect HTTP 401 or 403, check the secret still exists.",
      },
    },
    async ({ apiClientFor, itemsApi, createdSecretsTracker, createdIdentitiesTracker, env }) => {
      test.skip(!isIdentityConfigured(AccessIdentity.ROLE_ADMIN), ROLE_ADMIN_MISSING);

      // 1. Precondition: a secret exists.
      const secret = buildRandomTestSecret(env);
      await createSecretViaApi(itemsApi, createdSecretsTracker, secret);

      // 2. A new key that may only read and list.
      const newKeyItemsApi = await createTemporaryIdentity({
        roleAdminHttp: apiClientFor(AccessIdentity.ROLE_ADMIN),
        apiUrl: env.apiUrl,
        folderPath: env.candidatePath,
        itemCapabilities: [RoleCapability.READ, RoleCapability.LIST],
        tracker: createdIdentitiesTracker,
      });

      // 3. Prove the key is already active (it can read), so the refusal below is about `delete`, not about timing.
      await test.step("The new key can read the secret", async () => {
        await expect(async () => {
          await newKeyItemsApi.getSecretValue(secret.path);
        }, "the new key should be allowed to read the secret").toPass({ timeout: Timeout.PERMISSION_PROPAGATION });
      });

      // 4. Deleting must be refused.
      const error = await newKeyItemsApi.deleteItem(secret.path).then(
        () => undefined,
        (caught: unknown) => caught
      );
      expect(error, "the deletion should have been refused").toBeInstanceOf(AkeylessApiError);
      expect([401, 403]).toContain((error as AkeylessApiError).status);

      // 5. The secret is still there.
      expect(await itemsApi.itemExists(secret.path), "the secret should still exist").toBe(true);
    }
  );
});
