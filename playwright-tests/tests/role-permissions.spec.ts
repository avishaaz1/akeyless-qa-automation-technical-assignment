import { AkeylessApiError } from "../src/api/akeylessHttpClient";
import { ItemsApi } from "../src/api/itemsApi";
import { buildRandomTestSecret } from "../src/test-data/secretData";
import { AccessIdentity, RoleCapability, RuleType, Timeout } from "../src/config/enums";
import { isIdentityConfigured } from "../src/config/identities";
import { expect, test } from "../src/fixtures/akeylessFixtures";
import { logger } from "../src/utils/logger";

// Feature: permissions of Access Roles on the candidate folder. API only (no browser needed).
test.describe("Feature: Role permissions", () => {
  // What is checked:
  //   The access role of the test identity can be given the `delete` capability on the candidate folder
  //   (an update of the role's item rule), and the role really contains `delete` afterwards.
  test(
    "the access role is granted delete permission on the candidate folder",
    {
      annotation: {
        type: "description",
        description:
          "Read the role's item rule on the candidate folder, add delete if missing, then check the role contains delete.",
      },
    },
    async ({ rolesApi, env }) => {
      const rulePath = `${env.candidatePath}/*`;
      const wantedCapabilities = [
        RoleCapability.READ,
        RoleCapability.LIST,
        RoleCapability.CREATE,
        RoleCapability.UPDATE,
        RoleCapability.DELETE,
      ];

      // 1. Read the current capabilities of the item rule.
      const current = await test.step("Read the current capabilities", async () => {
        const capabilities = await rolesApi.getRuleCapabilities(env.accessRoleName, rulePath, RuleType.ITEM_RULE);
        logger.info(`Current item-rule capabilities on ${rulePath}: ${capabilities.join(", ") || "(none)"}`);
        return capabilities;
      });

      // 2. Idempotent: only change the role when delete is missing.
      //    Needs permission to update the role itself (a 401 here means this key may not edit its own role).
      if (!current.includes(RoleCapability.DELETE)) {
        await test.step("Set the item rule with delete included", async () => {
          await rolesApi.setRoleRule(env.accessRoleName, rulePath, RuleType.ITEM_RULE, wantedCapabilities);
        });
      }

      // 3. Verify. A new permission can take a moment to propagate, so poll.
      await test.step("The role now has delete", async () => {
        await expect
          .poll(() => rolesApi.getRuleCapabilities(env.accessRoleName, rulePath, RuleType.ITEM_RULE), {
            message: "item-rule should contain delete",
            timeout: Timeout.PERMISSION_PROPAGATION,
          })
          .toContain(RoleCapability.DELETE);
      });
    }
  );

  // What is checked (negative test):
  //   An identity that only has read/list rights is refused (HTTP 401/403) when it tries to create a secret.
  //   Skipped unless a read-only key is configured (READONLY_ACCESS_ID / READONLY_ACCESS_KEY in .env).
  test(
    "a read-only identity is refused when it tries to create a secret",
    {
      annotation: {
        type: "description",
        description: "Authenticate as the read-only identity, try to create a secret, expect HTTP 401 or 403.",
      },
    },
    async ({ apiClientFor, createdSecretsTracker, env }) => {
      test.skip(
        !isIdentityConfigured(AccessIdentity.READ_ONLY),
        "READONLY_ACCESS_ID / READONLY_ACCESS_KEY are not set in .env"
      );

      // 1. Act as the read-only party.
      const readOnlyItemsApi = new ItemsApi(apiClientFor(AccessIdentity.READ_ONLY));
      const secret = buildRandomTestSecret(env);
      // Tracked so that it is cleaned up if the refusal unexpectedly does not happen.
      createdSecretsTracker.track(secret.path);

      // 2. The creation must be refused.
      const error = await readOnlyItemsApi.createStaticSecret(secret.path, secret.value).then(
        () => undefined,
        (caught: unknown) => caught
      );

      // 3. The refusal is an API error with an "unauthorized/forbidden" status.
      expect(error, "creation should have been refused").toBeInstanceOf(AkeylessApiError);
      expect([401, 403]).toContain((error as AkeylessApiError).status);
    }
  );
});
