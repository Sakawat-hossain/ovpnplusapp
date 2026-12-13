#!/usr/bin/env bash
# Never run installation tests on an existing desktop.
set -euo pipefail
cd "$(dirname "$0")/.."
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test ! -e /opt/ovpnplus
test ! -e /etc/opt/ovpnplus
test "$(id -u)" != 0
deb=$(echo linux/work/packages/*.deb)
arch=$(dpkg --print-architecture)
test "$(dpkg-deb -f "$deb" Architecture)" = "$arch"
python3 linux/configure.py "$deb" linux/work/smoke.deb <<< 'ovpnplus-test-only-configuration'
sudo apt-get install --no-install-recommends -y ./linux/work/smoke.deb
sudo dpkg --verify ovpnplus
desktop-file-validate /usr/share/applications/ovpnplus.desktop
systemd-analyze verify /usr/lib/systemd/system/ovpnplus-service.service
test "$(stat -c '%U:%G:%a' /opt/ovpnplus/etc/directory.key)" = root:root:400
test "$(stat -c '%U:%G:%a' /opt/ovpnplus/ui/chrome-sandbox)" = root:root:4755
for command in /usr/sbin/openvpn /usr/bin/wg /usr/bin/wg-quick /opt/ovpnplus/{ovpnplus-service,kem/kem-helper,v2ray/v2ray,obfsproxy/obfs4proxy,dnscrypt-proxy/dnscrypt-proxy,ui/ovpnplus}; do
  test -x "$command"
done
/usr/sbin/openvpn --version
wg --version
ovpnplus -version | grep -F 'OVPNPlus command-line client'
for i in {1..60}; do
  if systemctl is-active --quiet ovpnplus-service && test -s /etc/opt/ovpnplus/mutable/port.txt; then break; fi
  sleep 1
done
systemctl is-active ovpnplus-service
test -s /etc/opt/ovpnplus/mutable/port.txt
ovpnplus status > linux/work/status.log 2>&1 || grep -qi 'not logged in' linux/work/status.log
export DISPLAY=:98
Xvfb "$DISPLAY" -screen 0 1280x800x24 >linux/work/xvfb.log 2>&1 &
xpid=$!
trap 'kill "$xpid" 2>/dev/null || true' EXIT
sleep 2
dbus-run-session -- bash linux/window-test.sh
sudo systemctl restart ovpnplus-service
sleep 5
systemctl is-active ovpnplus-service
sudo install -m600 /dev/null /etc/opt/ovpnplus/mutable/reinstall-check
sudo dpkg -i ./linux/work/smoke.deb
sudo test -f /etc/opt/ovpnplus/mutable/reinstall-check
systemctl is-active ovpnplus-service
test -z "$(sudo dpkg --verify ovpnplus)"
echo "Verified package reinstall and retained settings directory"
sudo apt-get purge -y ovpnplus
test ! -e /opt/ovpnplus/ovpnplus-service
test ! -e /etc/opt/ovpnplus/mutable
echo "Verified installer, CLI, desktop window, service restart and removal."
