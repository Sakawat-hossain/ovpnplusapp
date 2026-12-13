#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
arch="$(dpkg --print-architecture)"
case "$arch" in
  amd64) electron_arch=x64 ;;
  arm64) electron_arch=arm64 ;;
  *) echo "Unsupported CPU: $arch"; exit 1 ;;
esac
version=$(node -p "require('./ui/package.json').version")
commit=$(git rev-parse HEAD)
work="$PWD/linux/work"
root="$work/root"
app="$root/opt/ovpnplus"
mkdir -p "$app"/{etc,ui,obfsproxy,v2ray,dnscrypt-proxy,kem} "$root/usr/bin" "$work/kem"
mod=github.com/ivpn/desktop-app/daemon
flags="-s -w -X $mod/version._version=$version -X $mod/version._commit=$commit -X $mod/version._time=$(git log -1 --format=%cs)"
(
  cd daemon
  CGO_ENABLED=0 go build -trimpath -buildmode=pie -ldflags "$flags -X $mod/api.PanelHost=app.ovpnplus.com -X $mod/api.PanelScheme=https" -o "$app/ovpnplus-service" .
)
(cd cli && CGO_ENABLED=0 go test ./commands -run "^TestLaunchHash$" && CGO_ENABLED=0 go build -trimpath -buildmode=pie -ldflags "$flags" -o "$root/usr/bin/ovpnplus" .)
(
  cd ui
  npm ci --no-audit --no-fund
  npm run build
  npx --no-install electron-builder --linux --"$electron_arch" --dir --config electron-builder.config.js --publish never
  out=$(find dist -mindepth 1 -maxdepth 1 -type d -name 'linux*unpacked' -print -quit)
  test -x "$out/ovpnplus"
  cp -a "$out/." "$app/ui/"
  node --test tests/*.test.cjs
)
bash daemon/References/common/kem-helper/build.sh -d "$work/kem"
install -m755 "$work/kem/kem-helper-bin/kem-helper" "$app/kem/"
build_tool() {
  git clone -q --depth 1 --branch "$2" "https://github.com/$1.git" "$work/$3"
  (cd "$work/$3" && CGO_ENABLED=0 go build -trimpath -ldflags '-s -w' -o "$app/$4" "$5")
}
build_tool DNSCrypt/dnscrypt-proxy 2.1.14 dnscrypt dnscrypt-proxy/dnscrypt-proxy ./dnscrypt-proxy
build_tool Yawning/obfs4 obfs4proxy-0.0.14 obfs4 obfsproxy/obfs4proxy ./obfs4proxy
build_tool v2fly/v2ray-core v5.12.1 v2ray v2ray/v2ray ./main
install -m700 linux/etc/{firewall.sh,splittun.sh,client.up,client.down} "$app/etc/"
install -m400 daemon/References/common/etc/dnscrypt-proxy-template.toml "$app/etc/"
printf '%s\n' OVPNPLUS_UNCONFIGURED_DIRECTORY > "$app/etc/directory.key"
chmod 400 "$app/etc/directory.key"
install -Dm644 linux/ovpnplus-service.service "$root/usr/lib/systemd/system/ovpnplus-service.service"
install -Dm644 linux/ovpnplus.desktop "$root/usr/share/applications/ovpnplus.desktop"
install -Dm644 LICENSE.md "$root/usr/share/doc/ovpnplus/copyright"
install -Dm644 ACKNOWLEDGEMENTS.md "$root/usr/share/doc/ovpnplus/ACKNOWLEDGEMENTS.md"
for size in 16 32 48 64 128 256; do
  px="${size}x${size}"
  install -Dm644 "ui/buildResources/appicons/icons/$px.png" "$root/usr/share/icons/hicolor/$px/apps/ovpnplus.png"
done
install -d "$root/DEBIAN"
install -m755 linux/control/{postinst,prerm,postrm} "$root/DEBIAN/"
cat > "$root/DEBIAN/control" <<EOF
Package: ovpnplus
Version: $version
Architecture: $arch
Maintainer: OVPNPlus <support@billiongroup.net>
Section: net
Priority: optional
Homepage: https://ovpnplus.com
Installed-Size: $(du -sk "$root" | cut -f1)
Depends: bash, ca-certificates, init-system-helpers, systemd, iproute2, iptables, procps, openvpn (>= 2.5), wireguard-tools, libasound2t64 | libasound2, libatk-bridge2.0-0t64 | libatk-bridge2.0-0, libatk1.0-0t64 | libatk1.0-0, libc6 (>= 2.35), libcairo2, libcups2t64 | libcups2, libdbus-1-3, libdrm2, libexpat1, libgbm1, libglib2.0-0t64 | libglib2.0-0, libgtk-3-0t64 | libgtk-3-0, libnotify4, libnspr4, libnss3, libpango-1.0-0, libx11-6, libxcb1, libxcomposite1, libxdamage1, libxext6, libxfixes3, libxkbcommon0, libxrandr2, libxss1, libxtst6, xdg-utils
Recommends: libayatana-appindicator3-1, fonts-noto-core
Description: OVPNPlus desktop VPN client
 Connect through OpenVPN or WireGuard and manage an OVPNPlus account.
 Includes the desktop application, system service and command-line client.
EOF
(cd "$root" && find opt usr -type f -print0 | LC_ALL=C sort -z | xargs -0 md5sum > DEBIAN/md5sums)
mkdir -p "$work/packages"
deb="$work/packages/ovpnplus_${version}_${arch}.deb"
dpkg-deb --build --root-owner-group -Zgzip -z4 "$root" "$deb"
sha256sum "$deb"
