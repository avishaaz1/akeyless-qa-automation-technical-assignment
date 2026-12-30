import { EnvKey } from "../config/enums";
import { firstDefined } from "../config/envReader";

// Tiny logger that removes sensitive values before anything is printed.

const REDACTED = "***";

// Exact values registered at runtime (access key, generated secret value, tokens).
const sensitiveValues = new Set<string>();

// Patterns for values we can recognize without registering them.
const TOKEN_PATTERN = /\bt-[A-Za-z0-9_-]{16,}\b/g; // Akeyless session tokens
const KEY_VALUE_PATTERN = /("?(?:access[-_ ]?key|password|token|secret[-_ ]?value)"?\s*[:=]\s*)"?[^"\s,}]+"?/gi;

// Register a value that must never appear in logs.
export function registerSensitive(value: string | undefined): void {
  if (value && value.length >= 4) {
    sensitiveValues.add(value);
  }
}

export function redact(text: string): string {
  let result = text;
  for (const value of sensitiveValues) {
    result = result.split(value).join(REDACTED);
  }
  return result.replace(TOKEN_PATTERN, REDACTED).replace(KEY_VALUE_PATTERN, `$1${REDACTED}`);
}

function write(level: "INFO" | "WARN" | "ERROR", message: string): void {
  const line = `[akeyless-e2e] ${level} ${redact(message)}`;
  if (level === "ERROR") {
    console.error(line);
  } else {
    console.log(line);
  }
}

// Logs a throw-away TEST value (never an access key or token). It is masked by default
// ("valu***(42 chars)"); set LOG_SECRET_VALUES=true to print the full test value.
function maskTestValue(value: string): string {
  return `${value.slice(0, 4)}***(${value.length} chars)`;
}

export function logTestValue(label: string, value: string): void {
  const reveal = firstDefined([EnvKey.LOG_SECRET_VALUES]) === "true";
  console.log(`[akeyless-e2e] INFO ${redact(label)}: ${reveal ? value : maskTestValue(value)}`);
}

export const logger = {
  info: (message: string): void => write("INFO", message),
  warn: (message: string): void => write("WARN", message),
  error: (message: string): void => write("ERROR", message),
};
