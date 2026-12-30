# Playwright suite run — 2026-12-30

Redacted sample output from the full Task 5 run. Access IDs, access keys, tokens and secret values are omitted.
Throw-away test secret values were already masked by the logger (`valu***(N chars)`).

## Command

From `playwright-tests/`:

```
$env:LOGIN_MODE = 'api-key'
npm.cmd run cleanup
npm.cmd test
```

## Cleanup before the suite

```
[akeyless-e2e] INFO Found 0 test secret(s) under /Candidate GitHub Access/login/avishaaz1/playwright-tests
[akeyless-e2e] INFO Deleted 0, failed 0
```

## Suite result

```
Running 11 tests using 2 workers

  ok  1 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the permitted "Home" section opens from the left menu
  ok  2 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the permitted "Items" section opens from the left menu
  ok  3 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the permitted "Gateways" section opens from the left menu
  ok  4 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the admin "Users & Auth Methods" section is absent for the api-key test identity
  ok  5 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the admin "Access Roles" section is absent for the api-key test identity
  ok  6 [chromium] › tests\console-navigation.spec.ts › Feature: Console navigation › the admin "Targets" section is absent for the api-key test identity
  ok  7 [chromium] › tests\create-static-secret.spec.ts › Feature: Create static secret › user creates a static secret in the UI; it is listed in the folder and stores the typed value
  ok  8 [chromium] › tests\delete-static-secret.spec.ts › Feature: Delete static secret › a deleted secret no longer exists in the API and is not listed in the folder
  ok  9 [chromium] › tests\read-static-secret.spec.ts › Feature: Read static secret › an existing secret is shown in the folder list
  ok 10 [chromium] › tests\read-static-secret.spec.ts › Feature: Read static secret › the secret value can be read through the API and matches the created value
  ok 11 [chromium] › tests\role-permissions.spec.ts › Feature: Role permissions › a read-only identity is refused when it tries to create a secret

  11 passed (3.8m)
```

## Cleanup after the suite

```
[akeyless-e2e] INFO Found 0 test secret(s) under /Candidate GitHub Access/login/avishaaz1/playwright-tests
[akeyless-e2e] INFO Deleted 0, failed 0
```

## Notes

- Date: 2026-12-30
- Mode: `LOGIN_MODE=api-key`
- Result: 11 passed, 0 failed, 0 skipped, duration 3.8 minutes
- Task 2 negative test passed: the read-only identity was refused when creating a secret
- The local HTML report (`playwright-report/`) is gitignored. A scan of that report found none of the Access ID / Access Key values stored in `.env`
