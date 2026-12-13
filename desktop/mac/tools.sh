#!/bin/bash
set -euo pipefail
scripts=daemon/References/macOS/scripts
deps=daemon/References/macOS/_deps/$ARCH_TARGET
if [ "${1:-}" != --helpers ]; then
brew install openvpn wireguard-tools wireguard-go ninja
mkdir -p mac/runtime
python3 mac/relocate.py mac/runtime "$(brew --prefix openvpn)/sbin/openvpn" "$(brew --prefix wireguard-tools)/bin/wg" "$(brew --prefix wireguard-go)/bin/wireguard-go"
fi
for tool in dnscrypt-proxy obfs4proxy v2ray kem-helper; do
  bash "$scripts/build-$tool.sh"
done
cp "$deps/dnscryptproxy_inst/dnscrypt-proxy" "$deps/obfs4proxy_inst/obfs4proxy" "$deps/v2ray_inst/v2ray" "$deps/kem-helper/kem-helper-bin/kem-helper" mac/runtime/
