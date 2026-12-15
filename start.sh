#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 20+ is required. Install from https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[INFO] Installing dependencies..."
  npm install
fi

if [ ! -f "dist/cli.js" ]; then
  echo "[INFO] Building TypeScript project..."
  npm run build
fi

if [ ! -f ".env" ]; then
  echo "[INFO] .env not found. Launching interactive setup wizard..."
  npm run init
fi

exec node dist/cli.js start
