import type { TestEnv } from "../config/env";
import { registerSensitive } from "../utils/logger";
import { generateUniqueName, generateSecretValue } from "../utils/nameGenerator";

// The data of a secret used by a test.
export interface TestSecret {
  name: string;
  /** Full item path: <CANDIDATE_PATH>/<name> */
  path: string;
  /** Throw-away test value. Compare it, but print it only with logTestValue. */
  value: string;
}

// A secret with a unique name and a random value. Every test builds its own, so tests never share data.
export function buildRandomTestSecret(env: TestEnv): TestSecret {
  const name = generateUniqueName(env.secretNamePrefix);
  const value = generateSecretValue();
  // Registered so the logger masks it if it ever ends up in a message.
  registerSensitive(value);
  return { name, path: `${env.candidatePath}/${name}`, value };
}
