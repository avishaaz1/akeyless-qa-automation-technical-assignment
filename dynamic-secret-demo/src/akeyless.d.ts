// The "akeyless" SDK ships without TypeScript typings; declare only what this demo uses.
declare module "akeyless" {
  export class ApiClient {
    basePath: string;
  }

  export class V2Api {
    constructor(client: ApiClient);
    auth(body: unknown): Promise<{ token: string }>;
    getDynamicSecretValue(body: unknown): Promise<Record<string, unknown>>;
  }

  export class Auth {
    static constructFromObject(data: Record<string, unknown>): Auth;
  }

  export class GetDynamicSecretValue {
    static constructFromObject(data: Record<string, unknown>): GetDynamicSecretValue;
  }
}
