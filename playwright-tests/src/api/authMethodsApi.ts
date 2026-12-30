import { ApiEndpoint } from "../config/enums";
import type { Credentials } from "../config/identities";
import { registerSensitive } from "../utils/logger";
import { AkeylessApiError, type AkeylessHttpClient } from "./akeylessHttpClient";

// API calls about Auth Methods (the "keys" that identities sign in with).
export class AuthMethodsApi {
  constructor(private readonly http: AkeylessHttpClient) {}

  // Creates an API-key auth method and returns its Access ID and Access Key.
  // The key is shown only once by Akeyless, so the caller must use it right away. It is registered
  // for log redaction here; never print it.
  async createApiKeyAuthMethod(name: string): Promise<Credentials> {
    const answer = await this.http.call<{ access_id: string; access_key: string }>(
      ApiEndpoint.CREATE_API_KEY_AUTH_METHOD,
      { name }
    );
    registerSensitive(answer.access_key);
    return { accessId: answer.access_id, accessKey: answer.access_key };
  }

  // Deletes an auth method. Deleting something that is already gone counts as success.
  async deleteAuthMethod(name: string): Promise<void> {
    try {
      await this.http.call(ApiEndpoint.DELETE_AUTH_METHOD, { name });
    } catch (error) {
      if (error instanceof AkeylessApiError && error.isNotFound) {
        return;
      }
      throw error;
    }
  }
}
