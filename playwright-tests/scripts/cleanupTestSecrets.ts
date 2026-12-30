// Deletes leftover test secrets from the candidate folder (for example after runs where the key
// could not delete them). Run it with:
//   npm run cleanup:dry-run   -> only lists what would be deleted
//   npm run cleanup           -> deletes
// Only direct children whose name starts with "<SECRET_NAME>-" (default "PlaywrightSecret-") are touched.
import { AkeylessHttpClient } from "../src/api/akeylessHttpClient";
import { ItemsApi } from "../src/api/itemsApi";
import { getEnv } from "../src/config/env";
import { logger } from "../src/utils/logger";

async function main(): Promise<void> {
  const isDryRun = process.argv.includes("--dry-run");
  const env = getEnv();
  const itemsApi = new ItemsApi(
    new AkeylessHttpClient({ apiUrl: env.apiUrl, accessId: env.accessId, accessKey: env.accessKey })
  );

  // 1. Find the test secrets in the candidate folder (direct children only).
  const namePrefix = `${env.candidatePath}/${env.secretNamePrefix}-`;
  const allPaths = await itemsApi.listItemPaths(env.candidatePath);
  const testSecretPaths = allPaths.filter((path) => path.startsWith(namePrefix));
  logger.info(`Found ${testSecretPaths.length} test secret(s) under ${env.candidatePath}`);

  // 2. Delete them (or only list them in dry-run mode).
  let deleted = 0;
  let failed = 0;
  for (const path of testSecretPaths) {
    if (isDryRun) {
      logger.info(`Would delete ${path}`);
      continue;
    }
    try {
      await itemsApi.deleteItem(path);
      deleted++;
    } catch (error) {
      failed++;
      logger.error(`Could not delete ${path}: ${error instanceof Error ? error.message.slice(0, 80) : "error"}`);
    }
  }

  if (!isDryRun) {
    logger.info(`Deleted ${deleted}, failed ${failed}`);
  }
  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : "cleanup failed");
  process.exitCode = 1;
});
