#!/bin/bash
# Build the Debug app for the iOS Simulator for Maestro runs.
#   tests/maestro/build-sim.sh            # → /tmp/atlas-sim/Build/Products/Debug-iphonesimulator/OurAtlas.app
# Regenerates mobile/ios (prebuild), adds the keychain entitlements the
# simulator needs for expo-secure-store (Xcode ad-hoc-signs simulator builds
# and does not inject them), builds, then restores mobile/package.json
# (prebuild rewrites its scripts) and leaves mobile/ios in place for
# incremental rebuilds. Delete mobile/ios before any EAS build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TEAM=9XERV27879
BUNDLE=com.chuckgerard.atlas
cd "$ROOT/mobile"
[ -d ios ] || npx expo prebuild --platform ios
python3 - <<PY
import re, pathlib
p = pathlib.Path('ios/OurAtlas/OurAtlas.entitlements')
s = p.read_text()
if 'keychain-access-groups' not in s:
    extra = ('\t<key>application-identifier</key>\n\t<string>$TEAM.$BUNDLE</string>\n'
             '\t<key>keychain-access-groups</key>\n\t<array>\n\t\t<string>$TEAM.$BUNDLE</string>\n\t</array>\n')
    s = s.replace('</dict>', extra + '</dict>', 1)
    p.write_text(s)
    print('entitlements: keychain group added')
PY
SENTRY_DISABLE_AUTO_UPLOAD=true xcodebuild -workspace ios/OurAtlas.xcworkspace -scheme OurAtlas \
  -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath /tmp/atlas-sim -allowProvisioningUpdates DEVELOPMENT_TEAM=$TEAM CODE_SIGN_STYLE=Automatic \
  build > /tmp/xcodebuild-sim.log 2>&1 || { grep -E "error:|BUILD FAILED" /tmp/xcodebuild-sim.log | head; exit 1; }
git -C "$ROOT" checkout -- mobile/package.json
echo "built: /tmp/atlas-sim/Build/Products/Debug-iphonesimulator/OurAtlas.app"
