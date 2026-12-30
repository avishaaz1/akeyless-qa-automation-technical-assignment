import { ApiEndpoint } from "../config/enums";
import { redact, registerSensitive } from "../utils/logger";

// Error thrown for every non-2xx answer of the Akeyless REST API.
export class AkeylessApiError extends Error {
  constructor(
    public readonly operation: ApiEndpoint,
    public readonly status: number,
    responseBody: string
  ) {
    // The body is the server's error text; redact anyway as a safety net.
    super(`${operation} failed with HTTP ${status}: ${redact(responseBody).slice(0, 300)}`);
    this.name = "AkeylessApiError";
    this.responseBody = responseBody;
  }

  private readonly responseBody: string;

  // True when the API says the item/role does not exist (used to treat "already gone" as fine).
  get isNotFound(): boolean {
    return this.status === 404 || /not found|does not exist/i.test(this.responseBody);
  }
}

export interface AkeylessHttpClientOptions {
  apiUrl: string;
  accessId: string;
  accessKey: string;
}

// Lowest layer of the API helpers: authenticates once and sends JSON requests.
// Feature-specific calls live in ItemsApi and RolesApi, which use this class.
export class AkeylessHttpClient {
  private token: string | undefined;

  constructor(private readonly options: AkeylessHttpClientOptions) {
    registerSensitive(options.accessKey);
  }

  // Sends an authenticated request (token added automatically) and returns the parsed JSON answer.
  async call<T = unknown>(endpoint: ApiEndpoint, body: Record<string, unknown> = {}): Promise<T> {
    const token = await this.getToken();
    return this.postJson<T>(endpoint, { ...body, token });
  }

  // Authenticates with the API key once and reuses the short-lived token.
  private async getToken(): Promise<string> {
    if (this.token) {
      return this.token;
    }

    const answer = await this.postJson<{ token: string }>(ApiEndpoint.AUTH, {
      "access-id": this.options.accessId,
      "access-key": this.options.accessKey,
      "access-type": "access_key",
    });
    registerSensitive(answer.token);
    this.token = answer.token;
    return this.token;
  }

  // Every Akeyless API call is POST + JSON.
  private async postJson<T>(endpoint: ApiEndpoint, body: Record<string, unknown>): Promise<T> {
    const response = await fetch(`${this.options.apiUrl}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const text = await response.text();
    if (!response.ok) {
      throw new AkeylessApiError(endpoint, response.status, text);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }
}
