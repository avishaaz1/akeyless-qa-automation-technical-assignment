import { ApiEndpoint } from "../config/enums";
import { AkeylessApiError, type AkeylessHttpClient } from "./akeylessHttpClient";

// API calls about items (secrets). Used for the second check of the UI work, for creating
// a missing precondition, and for fast, reliable cleanup.
export class ItemsApi {
  constructor(private readonly http: AkeylessHttpClient) {}

  // Reads the value of a static secret. Returns the raw value: callers must never log it directly.
  async getSecretValue(secretPath: string): Promise<string> {
    const answer = await this.http.call<Record<string, string>>(ApiEndpoint.GET_SECRET_VALUE, { names: [secretPath] });
    const value = answer[secretPath];
    if (value === undefined) {
      throw new Error(`get-secret-value returned no value for ${secretPath}`);
    }
    return value;
  }

  // Creates a static secret (used to restore a precondition when an earlier scenario failed).
  async createStaticSecret(secretPath: string, value: string): Promise<void> {
    await this.http.call(ApiEndpoint.CREATE_SECRET, { name: secretPath, value });
  }

  // Does the item exist? "Not found" -> false; any other error (401, 5xx...) is thrown.
  async itemExists(itemPath: string): Promise<boolean> {
    try {
      await this.http.call(ApiEndpoint.DESCRIBE_ITEM, { name: itemPath });
      return true;
    } catch (error) {
      if (error instanceof AkeylessApiError && error.isNotFound) {
        return false;
      }
      throw error;
    }
  }

  // Deletes an item. Deleting something that is already gone counts as success.
  async deleteItem(itemPath: string): Promise<void> {
    try {
      await this.http.call(ApiEndpoint.DELETE_ITEM, { name: itemPath });
    } catch (error) {
      if (error instanceof AkeylessApiError && error.isNotFound) {
        return;
      }
      throw error;
    }
  }

  // Full paths of all items under a folder (used by the cleanup script).
  async listItemPaths(folderPath: string): Promise<string[]> {
    const answer = await this.http.call<{ items?: { item_name: string }[] }>(ApiEndpoint.LIST_ITEMS, {
      path: folderPath,
      "minimal-view": true,
      "auto-pagination": "enabled",
    });
    return (answer.items ?? []).map((item) => item.item_name);
  }
}
