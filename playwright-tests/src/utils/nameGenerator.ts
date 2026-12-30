import { randomUUID } from "node:crypto";

// Short random id so two tests in the same millisecond still get different names.
function shortId(): string {
  return randomUUID().slice(0, 6);
}

// Unique, URL-safe name for one test object (secret, role, key), e.g. "PlaywrightSecret-1766570000000-a1b2c3".
export function generateUniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${shortId()}`;
}

// Throw-away secret value. It is random test data (not a real credential), so artifacts
// such as screenshots and traces never expose anything valuable.
export function generateSecretValue(): string {
  return `value-${randomUUID()}`;
}
