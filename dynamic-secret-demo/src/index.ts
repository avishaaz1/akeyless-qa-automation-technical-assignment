import path from "node:path";
import dotenv from "dotenv";
import * as akeyless from "akeyless";
import { Client } from "pg";

// 0. Load the shared .env from the repo root (never commit it).
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

interface DbCredentials {
  user: string;
  password: string;
  ttlMinutes: number;
}

// 1. Authenticate with the machine identity (API Key) and get a short-lived token.
async function authenticate(): Promise<string> {
  const client = new akeyless.ApiClient();
  client.basePath = requireEnv("AKEYLESS_API_URL"); // Akeyless SaaS, e.g. https://api.akeyless.io
  const api = new akeyless.V2Api(client);

  const response = await api.auth(
    akeyless.Auth.constructFromObject({
      // Dedicated read-only identity for this script (least privilege), not the admin/CLI key.
      "access-id": requireEnv("SCRIPT_ACCESS_ID"),
      "access-key": requireEnv("SCRIPT_ACCESS_KEY"),
      "access-type": "access_key",
    })
  );
  return response.token;
}

// 2. Ask the local Gateway for a fresh, temporary DB user from the dynamic secret.
//    Dynamic secrets are served by the Gateway (not the SaaS API) because it owns the DB connection.
async function getDynamicSecret(token: string): Promise<DbCredentials> {
  const client = new akeyless.ApiClient();
  // Gateway API v2 listens on 8081; port 8000 is the Gateway console and returns 404 for API calls.
  client.basePath = requireEnv("AKEYLESS_GATEWAY_API_URL"); // e.g. http://localhost:8081
  const api = new akeyless.V2Api(client);

  const result = await api.getDynamicSecretValue(
    akeyless.GetDynamicSecretValue.constructFromObject({
      name: requireEnv("DYNAMIC_SECRET_NAME"),
      token,
    })
  );

  return {
    user: String(result.user),
    password: String(result.password),
    ttlMinutes: Number(result.ttl_in_minutes),
  };
}

// 3. Connect to Postgres with the temporary credentials and run a trivial query.
async function connectToPostgres(creds: DbCredentials): Promise<string> {
  const db = new Client({
    host: "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: requireEnv("POSTGRES_DB"),
    user: creds.user,
    password: creds.password,
  });

  await db.connect();
  try {
    const result = await db.query<{ current_user: string }>("SELECT current_user");
    return result.rows[0].current_user;
  } finally {
    await db.end();
  }
}

// 4. (Optional) Confirm the temporary user is revoked after the TTL.
//    The Gateway removes expired users in a periodic sweep (about once a minute), so a single
//    check exactly at TTL is flaky. Poll until the login is rejected, up to TTL + 2 minutes.
async function verifyExpiry(creds: DbCredentials): Promise<void> {
  const pollEveryMs = 15_000;
  const deadline = Date.now() + (creds.ttlMinutes * 60 + 120) * 1000;
  console.log(`4. Polling every ${pollEveryMs / 1000}s until the user is revoked (TTL ${creds.ttlMinutes} min)...`);

  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, pollEveryMs));
    try {
      await connectToPostgres(creds);
    } catch {
      // A rejected login is the expected result: the Gateway dropped the user.
      console.log("PASS: login rejected, the temporary user was revoked after the TTL.");
      return;
    }
  }

  console.log("FAIL: the temporary user could still log in after TTL + 2 minutes.");
  process.exitCode = 1;
}

async function main(): Promise<void> {
  // 1. Authenticate
  const token = await authenticate();
  console.log("1. Authenticated with API Key (token not logged).");

  // 2. Fetch the dynamic secret
  const creds = await getDynamicSecret(token);
  console.log(`2. Got temporary DB user: ${creds.user} (TTL ${creds.ttlMinutes} min, password not logged).`);

  // 3. Use it
  const currentUser = await connectToPostgres(creds);
  console.log(`3. Connected to Postgres as: ${currentUser}`);

  // 4. Optional expiry check: VERIFY_EXPIRY=true npm start
  if (process.env.VERIFY_EXPIRY === "true") {
    await verifyExpiry(creds);
  }
}

// The SDK throws plain objects (HTTP status + body), not Error instances.
function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  const sdkError = error as { status?: number; response?: { text?: string } };
  const status = sdkError.status ? `HTTP ${sdkError.status}` : "request failed";
  // Body text is the server's error message; it never contains our key.
  const body = sdkError.response?.text ?? "";
  return `${status} ${body}`.trim();
}

main().catch((error: unknown) => {
  console.error(describeError(error));
  process.exit(1);
});
