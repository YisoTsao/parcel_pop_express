#!/bin/sh
# Launch system Chrome as native arm64 on Apple Silicon even when the calling shell runs
# under Rosetta (x86_64). Under Rosetta, V8 in Chrome runs ~20-50x slower and the 3D stage
# takes 60-90 s to appear, which made E2E/screenshots time out (see TEST_REPORT / PROJECT_STATUS).
# usage: PW_CHROMIUM_PATH=scripts/chrome-native.sh npm run e2e
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
if [ "$(uname -m)" = "x86_64" ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = "1" ]; then
  exec /usr/bin/arch -arm64 "$CHROME" "$@"
fi
exec "$CHROME" "$@"
