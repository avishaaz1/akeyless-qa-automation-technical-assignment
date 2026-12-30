#!/usr/bin/env bash
# Run from any terminal: ./run-all.sh
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f scripts/project.mjs ]; then
  echo "Run this script from the repository root. scripts/project.mjs was not found."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ is required and was not found on PATH."
  exit 1
fi

node_major="$(node -p "process.versions.node.split('.')[0]")"
if [ "$node_major" -lt 20 ]; then
  echo "Node.js 20+ is required."
  exit 1
fi

exec node scripts/project.mjs run-all "$@"
