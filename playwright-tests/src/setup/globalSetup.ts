import { getEnv } from "../config/env";

// Runs once before all tests. Fails fast with a clear message when the configuration is incomplete,
// instead of failing every test separately.
export default async function globalSetup(): Promise<void> {
  try {
    getEnv();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new Error(
      `${reason}\nCopy .env.example to .env (repository root) and fill in the values. See playwright-tests/README.md.`
    );
  }
}
