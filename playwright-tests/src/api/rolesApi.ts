import { ApiEndpoint, type RoleCapability, type RuleType } from "../config/enums";
import { AkeylessApiError, type AkeylessHttpClient } from "./akeylessHttpClient";

interface RolePathRule {
  path: string;
  type: string;
  capabilities: string[];
}

// API calls about Access Roles (the permissions of an identity).
export class RolesApi {
  constructor(private readonly http: AkeylessHttpClient) {}

  // Capabilities (read, list, create, update, delete...) a role has on one path for one rule type.
  // Returns an empty list when the role has no such rule.
  async getRuleCapabilities(roleName: string, rulePath: string, ruleType: RuleType): Promise<RoleCapability[]> {
    const answer = await this.http.call<{
      roles?: { role_name: string; rules: { path_rules: RolePathRule[] } }[];
    }>(ApiEndpoint.LIST_ROLES);

    // The API returns role names without a leading slash.
    const withoutLeadingSlash = (name: string): string => name.replace(/^\//, "");
    const role = (answer.roles ?? []).find(
      (candidate) => withoutLeadingSlash(candidate.role_name) === withoutLeadingSlash(roleName)
    );
    if (!role) {
      throw new Error(`Role not found: ${roleName}`);
    }

    const rule = role.rules.path_rules.find((r) => r.path === rulePath && r.type === ruleType);
    return (rule?.capabilities ?? []) as RoleCapability[];
  }

  // Creates an empty role (no permissions yet: add them with setRoleRule).
  async createRole(roleName: string): Promise<void> {
    await this.http.call(ApiEndpoint.CREATE_ROLE, { name: roleName });
  }

  // Deletes a role. Deleting something that is already gone counts as success.
  async deleteRole(roleName: string): Promise<void> {
    try {
      await this.http.call(ApiEndpoint.DELETE_ROLE, { name: roleName });
    } catch (error) {
      if (error instanceof AkeylessApiError && error.isNotFound) {
        return;
      }
      throw error;
    }
  }

  // Connects a role to an auth method: whoever signs in with that key gets the role's permissions.
  async associateWithAuthMethod(roleName: string, authMethodName: string): Promise<void> {
    await this.http.call(ApiEndpoint.ASSOC_ROLE_AUTH_METHOD, { "role-name": roleName, "am-name": authMethodName });
  }

  // Sets the capabilities of one rule on a role (creates the rule when it does not exist).
  // Needs a key that is allowed to update the role itself.
  async setRoleRule(
    roleName: string,
    rulePath: string,
    ruleType: RuleType,
    capabilities: RoleCapability[]
  ): Promise<void> {
    await this.http.call(ApiEndpoint.SET_ROLE_RULE, {
      "role-name": roleName,
      path: rulePath,
      "rule-type": ruleType,
      capability: capabilities,
    });
  }
}
