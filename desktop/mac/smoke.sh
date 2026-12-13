#!/bin/bash
# Run only on a disposable hosted Mac. Never connect or change VPN preferences.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test ! -e /Applications/OVPNPlus.app
test ! -e "/Library/Application Support/OVPNPlus"
work="$(mktemp -d)"
app=/Applications/OVPNPlus.app
trap 'if [ -n "${app_pid:-}" ]; then kill "$app_pid" 2>/dev/null || true; fi; sudo launchctl bootout system/com.ovpnplus.agent 2>/dev/null || true; rm -rf "$work"' EXIT
python3 mac/configure.py mac/disk/*.pkg "$work/smoke.pkg" <<< "sample-config-macos-test"
python3 mac/verify.py "$work/smoke.pkg" <<< "sample-config-macos-test"
# A test directory prevents any requests with a real user's credentials.
sudo installer -pkg "$work/smoke.pkg" -target / -verboseR
sudo launchctl print system/com.ovpnplus.agent | grep 'state = running'
test -s "/Library/Application Support/OVPNPlus/port.txt"
test "$(stat -f '%Su:%Sg:%Lp' "/Library/Application Support/OVPNPlus/directory.key")" = root:wheel:400
/usr/local/bin/ovpnplus -version | grep -F 'OVPNPlus command-line client'
/usr/local/bin/ovpnplus status > "$work/status" 2>&1 || grep -qi 'not logged in' "$work/status"
codesign --verify --deep --strict "$app"
"$app/Contents/MacOS/OVPNPlus" > "$work/ui" 2>&1 &
app_pid=$!
sleep 12
if ! kill -0 "$app_pid" || grep -qEi 'Uncaught Exception|Cannot find module|Error: Cannot find|ERR_FILE_NOT_FOUND|Failed to connect:|Error installing helper' "$work/ui"; then
  grep -Ei 'Uncaught Exception|Cannot find module|Error: Cannot find|ERR_FILE_NOT_FOUND|Failed to connect:|Error installing helper' "$work/ui" || true
  exit 1
fi
pgrep -f 'OVPNPlus Helper \(Renderer\)' >/dev/null
sudo launchctl print system/com.ovpnplus.agent | grep 'state = running'
echo "Verified installed app, renderer, launchd service and CLI with a signed-out test configuration."
