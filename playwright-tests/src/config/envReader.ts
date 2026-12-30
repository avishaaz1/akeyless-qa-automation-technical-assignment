import path from "node:path";
import dotenv from "dotenv";
import type { EnvKey } from "./enums";

// Load the shared .env from the repository root (never committed). Done here, so every module that
// reads variables through these helpers sees the file, whatever order modules are imported in.
dotenv.config({ path: path.resolve(__dirname, "../../../.env"), quiet: true });

// Small helpers to read environment variables by EnvKey. Kept separate from env.ts and identities.ts
// so both can use them without importing each other.

// Return the first variable that is set. Several names are accepted so the same code works
// with this repo's names (AKEYLESS_*) and with the names used in the assignment text.
export function firstDefined(keys: EnvKey[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key];
    if (value) {
      return value;
    }
  }
  return undefined;
}

// Same, but throws when none is set. The message lists variable names only, never values.
export function required(keys: EnvKey[]): string {
  const value = firstDefined(keys);
  if (!value) {
    throw new Error(`Missing required environment variable (one of): ${keys.join(", ")}`);
  }
  return value;
}
