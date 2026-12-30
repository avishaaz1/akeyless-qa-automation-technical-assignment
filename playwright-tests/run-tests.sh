#!/usr/bin/env bash
# One-click run for macOS/Linux: ./run-tests.sh
# Creates .env from the template on the first run, installs everything, runs the tests,
# and opens the HTML report.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f ../.env ]; then
  cp ../.env.example ../.env
  echo "Created .env in the repository root from .env.example."
  echo "Open it, fill in the values, then run this script again."
  exit 1
fi

npm install

# Keep the test exit code, but always open the report.
set +e
npm test
TEST_EXIT=$?
set -e

npm run report
exit $TEST_EXIT
