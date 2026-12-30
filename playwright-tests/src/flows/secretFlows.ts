import type { ItemsApi } from "../api/itemsApi";
import type { TestEnv } from "../config/env";
import type { CreateStaticSecretPage } from "../pages/CreateStaticSecretPage";
import type { ItemsPage } from "../pages/ItemsPage";
import { logger } from "../utils/logger";
import type { CreatedSecretsTracker } from "../test-data/createdSecretsTracker";
import type { TestSecret } from "../test-data/secretData";

export interface CreateSecretViaUiParams {
  itemsPage: ItemsPage;
  createStaticSecretPage: CreateStaticSecretPage;
  tracker: CreatedSecretsTracker;
  env: TestEnv;
  secret: TestSecret;
}

// Business flow: create a static secret through the UI (open folder -> open form -> fill -> finish).
// The path is tracked BEFORE the UI work, so cleanup still runs if the UI fails half way.
export async function createStaticSecretViaUi(params: CreateSecretViaUiParams): Promise<void> {
  const { itemsPage, createStaticSecretPage, tracker, env, secret } = params;

  tracker.track(secret.path);
  await itemsPage.openFolder(env.candidatePath);
  await itemsPage.openCreateStaticSecretForm();
  await createStaticSecretPage.createStaticSecret(env.candidatePath, secret.name, secret.value);
  logger.info(`Created static secret ${secret.path} through the UI`);
}

// Precondition for tests that need an existing secret: create it through the API (much faster than the UI).
// The path is tracked first, so the tracker fixture deletes it even if the creation or the test fails.
export async function createSecretViaApi(
  itemsApi: ItemsApi,
  tracker: CreatedSecretsTracker,
  secret: TestSecret
): Promise<void> {
  tracker.track(secret.path);
  await itemsApi.createStaticSecret(secret.path, secret.value);
  logger.info(`Precondition: created static secret ${secret.path} through the API`);
}

// Deletes every tracked secret that still exists. A failure is logged (not thrown) so one
// locked item does not hide the others; returns the paths that could not be deleted.
export async function deleteTrackedSecrets(itemsApi: ItemsApi, tracker: CreatedSecretsTracker): Promise<string[]> {
  const notDeleted: string[] = [];
  // Copy the list: untrack() changes the original while we loop.
  for (const path of [...tracker.list()]) {
    try {
      await itemsApi.deleteItem(path);
      tracker.untrack(path);
      logger.info(`Cleanup OK: ${path}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 80) : "unknown error";
      logger.error(`Cleanup FAILED for ${path}: ${reason}`);
      notDeleted.push(path);
    }
  }
  return notDeleted;
}
