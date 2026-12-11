#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OPENWA_DIR="$ROOT/vendor/openwa"
NODE_BIN="${OPENWA_NODE:-/Users/ekaygabriel/.nvm/versions/node/v22.21.1/bin/node}"

if [[ ! -x "$NODE_BIN" ]]; then
  echo "Node 22.19 or newer is required to run OpenWA."
  exit 1
fi

if [[ ! -d "$OPENWA_DIR" ]]; then
  echo "OpenWA is not installed in vendor/openwa."
  exit 1
fi

export PATH="$(dirname "$NODE_BIN"):$PATH"
export ENGINE_TYPE="${ENGINE_TYPE:-whatsapp-web.js}"
export PUPPETEER_EXECUTABLE_PATH="${PUPPETEER_EXECUTABLE_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
export SEND_PACING_ENABLED="${SEND_PACING_ENABLED:-true}"
export AUTO_START_SESSIONS="${AUTO_START_SESSIONS:-true}"

cd "$OPENWA_DIR"
exec npm run start:dev
