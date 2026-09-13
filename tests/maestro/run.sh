#!/bin/bash
# Run the Maestro UI flows against the iOS Simulator + local Metro.
#   tests/maestro/run.sh [path/to/OurAtlas.app] [flow-glob]
# Needs: Metro running (`cd mobile && npx expo start --dev-client`), a booted
# simulator, the integration cast seeded (tests/integration/.cast.json).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
export PATH="/opt/homebrew/opt/openjdk@17/bin:$HOME/.maestro/bin:$PATH"
APP="${1:-/tmp/atlas-sim/Build/Products/Debug-iphonesimulator/OurAtlas.app}"
FLOWS="${2:-$ROOT/tests/maestro/flows}"
CAST="$ROOT/tests/integration/.cast.json"
EMAIL=$(python3 -c "import json;print(json.load(open('$CAST'))['ava']['email'])")
OUT="$ROOT/tests/maestro/out/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
curl -sf -o /dev/null http://localhost:8081/status || { echo "Metro is not running on :8081"; exit 1; }
xcrun simctl bootstatus booted -b >/dev/null
xcrun simctl install booted "$APP"
maestro test --format junit --output "$OUT/report.xml" --test-output-dir "$OUT" \
  -e EMAIL="$EMAIL" -e PASSWORD='AtlasTest!2026' -e FRIEND_NAME='Ben Test' -e RUN_ID="$(date +%H%M%S)" \
  "$FLOWS"
echo "artifacts: $OUT"
