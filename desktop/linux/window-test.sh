#!/usr/bin/env bash
set -euo pipefail
/opt/ovpnplus/ui/ovpnplus >linux/work/ui.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" || true' EXIT
for i in {1..25}; do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  if xdotool search --onlyvisible --name 'OVPNPlus' >/dev/null; then
    sleep 5
    kill -0 "$pid"
    pgrep -f '/opt/ovpnplus/ui/ovpnplus .*--type=renderer' >/dev/null
    if ! grep -Eiq 'Uncaught Exception|ERR_FILE_NOT_FOUND|Cannot find module|Failed to connect:|Error invoking remote method' linux/work/ui.log; then
      echo "OVPNPlus visible on virtual display with active renderer"
      exit 0
    fi
    break
  fi
  sleep 1
done
tail -n 30 linux/work/ui.log
exit 1
