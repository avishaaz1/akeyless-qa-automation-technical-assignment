import { AkeylessApiError } from "../src/api/akeylessHttpClient";
import { ItemsApi } from "../src/api/itemsApi";
import { buildRandomTestSecret } from "../src/test-data/secretData";
import { AccessIdentity } from "../src/config/enums";
import { isIdentityConfigured } from "../src/config/identities";
import { expect, test } from "../src/fixtures/akeylessFixtures";

// Feature: least-privilege checks on the candidate folder. API only (no browser needed).
// Delete itself is verified by create-static-secret + delete-static-secret: the test identity can
// create a secret and then delete it. This file only checks that the Task 2 read-only identity cannot create.
test.describe("Feature: Role permissions", () => {
  // What is checked (negative test):
  //   The Task 2 identity (task2-readonly-role: Read + List on MySecret only) is refused (HTTP 401/403)
  //   when it tries to create a secret in the Playwright folder.
  test(
    "a read-only identity is refused when it tries to create a secret",
    {
      annotation: {
        type: "description",
        description: "Authenticate as the Task 2 read-only identity, try to create a secret, expect HTTP 401 or 403.",
      },
    },
    async ({ apiClientFor, createdSecretsTracker, env }) => {
      test.skip(
        !isIdentityConfigured(AccessIdentity.READ_ONLY),
        "TASK2_ACCESS_ID / TASK2_ACCESS_KEY (or READONLY_ACCESS_ID / READONLY_ACCESS_KEY) are not set in .env"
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
