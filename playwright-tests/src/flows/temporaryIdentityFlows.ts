import { AkeylessHttpClient } from "../api/akeylessHttpClient";
import { AuthMethodsApi } from "../api/authMethodsApi";
import { ItemsApi } from "../api/itemsApi";
import { RolesApi } from "../api/rolesApi";
import { RuleType, type RoleCapability } from "../config/enums";
import type { CreatedIdentitiesTracker, TemporaryIdentityNames } from "../test-data/createdIdentitiesTracker";
import { logger } from "../utils/logger";
import { generateUniqueName } from "../utils/nameGenerator";

export interface CreateTemporaryIdentityParams {
  /** API connection of an identity that may create and edit roles and keys (AccessIdentity.ROLE_ADMIN). */
  roleAdminHttp: AkeylessHttpClient;
  apiUrl: string;
  /** Folder the new identity gets permissions on, for example the candidate folder. */
  folderPath: string;
  /** What the new identity may do with the items of that folder. */
  itemCapabilities: RoleCapability[];
  tracker: CreatedIdentitiesTracker;
}

// Business flow: build a brand-new party (a role + a key) with exactly the wanted permissions on a folder,
// and return an ItemsApi that acts as that party. The key never leaves this function, so it cannot be logged.
//   1. create the role   2. create the key   3. connect them   4. give the role its item permissions
// The names are tracked BEFORE anything is created, so cleanup also runs after a half-finished setup.
export async function createTemporaryIdentity(params: CreateTemporaryIdentityParams): Promise<ItemsApi> {
  const { roleAdminHttp, apiUrl, folderPath, itemCapabilities, tracker } = params;
  const rolesApi = new RolesApi(roleAdminHttp);
  const authMethodsApi = new AuthMethodsApi(roleAdminHttp);

  const names: TemporaryIdentityNames = {
    roleName: `${folderPath}/${generateUniqueName("PlaywrightRole")}`,
    authMethodName: `${folderPath}/${generateUniqueName("PlaywrightKey")}`,
  };
  tracker.track(names);

  await rolesApi.createRole(names.roleName);
  const credentials = await authMethodsApi.createApiKeyAuthMethod(names.authMethodName);
  await rolesApi.associateWithAuthMethod(names.roleName, names.authMethodName);
  await rolesApi.setRoleRule(names.roleName, `${folderPath}/*`, RuleType.ITEM_RULE, itemCapabilities);
  logger.info(`Created temporary identity ${names.authMethodName} with item rights: ${itemCapabilities.join(", ")}`);

  return new ItemsApi(new AkeylessHttpClient({ apiUrl, ...credentials }));
}

// Deletes every tracked temporary identity (key first, then role). A failure is logged, not thrown,
// so one problem does not hide the others; returns the key names that could not be cleaned up.
export async function deleteTrackedIdentities(
  roleAdminHttp: AkeylessHttpClient,
  tracker: CreatedIdentitiesTracker
): Promise<string[]> {
  const rolesApi = new RolesApi(roleAdminHttp);
  const authMethodsApi = new AuthMethodsApi(roleAdminHttp);
  const notDeleted: string[] = [];

  // Copy the list: untrack() changes the original while we loop.
  for (const names of [...tracker.list()]) {
    try {
      await authMethodsApi.deleteAuthMethod(names.authMethodName);
      await rolesApi.deleteRole(names.roleName);
      tracker.untrack(names);
      logger.info(`Cleanup OK: temporary identity ${names.authMethodName}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 80) : "unknown error";
      logger.error(`Cleanup FAILED for temporary identity ${names.authMethodName}: ${reason}`);
      notDeleted.push(names.authMethodName);
    }
  }
  return notDeleted;
}
