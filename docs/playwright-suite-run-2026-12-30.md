# Verified run — 2026-12-30

Redacted record of the latest verified project run. Access IDs, access keys, tokens, passwords, temporary database usernames and secret values are omitted.

## Latest verified run

Command, from the repository root:

```
node scripts/project.mjs run-all --no-report
```

### run-all summary

| Step | Result |
| --- | --- |
| tools | passed |
| env | passed |
| dependencies | passed |
| docker-up | passed |
| cleanup | passed |
| test | passed |
| demo | passed |

### Playwright

- Mode: `LOGIN_MODE=api-key`
- Result: **11 passed, 0 failed, 0 skipped**, 3.3 minutes
- Cleanup: passed

### Dynamic Secret demo

- Authenticated with the dedicated script identity
- Received a temporary DB user with TTL 5 minutes
- Connected to PostgreSQL

## Earlier Playwright run (same date)

An earlier suite-only run on 2026-12-30 also passed **11/11**, in 3.8 minutes. That earlier run is kept below as historical sample output. It is not the latest verified run.

Command for the earlier run, from `playwright-tests/`:

```
$env:LOGIN_MODE = 'api-key'
npm.cmd run cleanup
npm.cmd test
```

Cleanup before the earlier suite:

```
[akeyless-e2e] INFO Found 0 test secret(s) under /Candidate GitHub Access/login/avishaaz1/playwright-tests
[akeyless-e2e] INFO Deleted 0, failed 0
```

Earlier suite result:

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

Cleanup after the earlier suite:

```
[akeyless-e2e] INFO Found 0 test secret(s) under /Candidate GitHub Access/login/avishaaz1/playwright-tests
[akeyless-e2e] INFO Deleted 0, failed 0
```

Notes for the earlier run:
- Date: 2026-12-30
- Mode: `LOGIN_MODE=api-key`
- Result: 11 passed, 0 failed, 0 skipped, duration 3.8 minutes
- Task 2 negative test passed: the read-only identity was refused when creating a secret
- The local HTML report (`playwright-report/`) is gitignored. A scan of that report found none of the Access ID / Access Key values stored in `.env`
