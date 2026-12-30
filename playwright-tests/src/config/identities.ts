import { AccessIdentity, EnvKey } from "./enums";
import { firstDefined, required } from "./envReader";

// Which .env variables hold the Access ID / Access Key of each identity.
// Several names per identity are allowed; the first one that is set wins.
// To add a party: add a member to AccessIdentity, add a row here and the two keys to EnvKey + .env.example.
const IDENTITY_ENV_KEYS: Record<AccessIdentity, { accessId: EnvKey[]; accessKey: EnvKey[] }> = {
  [AccessIdentity.DEFAULT]: {
    accessId: [EnvKey.ACCESS_ID, EnvKey.CLI_ACCESS_ID, EnvKey.ADMIN_ACCESS_ID],
    accessKey: [EnvKey.ACCESS_KEY, EnvKey.CLI_ACCESS_KEY, EnvKey.ADMIN_ACCESS_KEY],
  },
  [AccessIdentity.READ_ONLY]: {
    accessId: [EnvKey.READ_ONLY_ACCESS_ID],
    accessKey: [EnvKey.READ_ONLY_ACCESS_KEY],
  },
  [AccessIdentity.SCRIPT]: {
    accessId: [EnvKey.SCRIPT_ACCESS_ID],
    accessKey: [EnvKey.SCRIPT_ACCESS_KEY],
  },
  [AccessIdentity.GATEWAY]: {
    accessId: [EnvKey.GATEWAY_ACCESS_ID],
    accessKey: [EnvKey.GATEWAY_ACCESS_KEY],
  },
  [AccessIdentity.ROLE_ADMIN]: {
    accessId: [EnvKey.ROLE_ADMIN_ACCESS_ID],
    accessKey: [EnvKey.ROLE_ADMIN_ACCESS_KEY],
  },
};

export interface Credentials {
  accessId: string;
  accessKey: string;
}

// Credentials of an identity. Throws (variable names only) when they are not configured.
export function getCredentials(identity: AccessIdentity): Credentials {
  const keys = IDENTITY_ENV_KEYS[identity];
  return { accessId: required(keys.accessId), accessKey: required(keys.accessKey) };
}

// True when both the Access ID and the Access Key of the identity are set. Tests use it to skip
// (not fail) when an optional identity, for example ReadOnly, is not configured on this machine.
export function isIdentityConfigured(identity: AccessIdentity): boolean {
  const keys = IDENTITY_ENV_KEYS[identity];
  return firstDefined(keys.accessId) !== undefined && firstDefined(keys.accessKey) !== undefined;
}
