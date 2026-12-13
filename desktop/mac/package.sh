#!/bin/bash
set -euo pipefail
name="OVPNPlus-$VERSION-macOS-$ARCH_TARGET"
root="$PWD/mac/stage"
disk="$PWD/mac/disk"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
helper="$root/Library/PrivilegedHelperTools/com.ovpnplus.agent"
app="$root/Applications/OVPNPlus.app"
launch=ui/References/macOS/HelperProjects/launchAgent
mkdir -p "$disk" "$helper/etc" "$root/Applications" "$root/Library/LaunchDaemons" "$root/usr/local/bin"
source_app="$(find ui/dist -type d -name OVPNPlus.app -print -quit)"
test -n "$source_app"
ditto "$source_app" "$app"
mkdir -p "$app/Contents/Library/LaunchAgents"
cp "$launch/_out/$ARCH_TARGET/com.ovpnplus.LaunchAgent" "$app/Contents/MacOS/"
cp "$launch/com.ovpnplus.LaunchAgent_launchd.plist" "$app/Contents/Library/LaunchAgents/"
cp "daemon/bin/$ARCH_TARGET/OVPNPlus Agent" "$helper/"
cp "cli/References/macOS/_out_bin/$ARCH_TARGET/ivpn" "$root/usr/local/bin/ovpnplus"
cp mac/runtime/* "$helper/"
cp daemon/References/macOS/etc/{dns,firewall}.sh "$helper/etc/"
cp daemon/References/common/etc/dnscrypt-proxy-template.toml "$helper/etc/"
cp mac/com.ovpnplus.agent.plist "$root/Library/LaunchDaemons/"
plutil -lint "$root/Library/LaunchDaemons/com.ovpnplus.agent.plist"
plutil -lint "$app/Contents/Library/LaunchAgents/com.ovpnplus.LaunchAgent_launchd.plist"
chmod 700 "$helper"/etc/*.sh
chmod 400 "$helper"/etc/*.toml
xattr -cr "$root"
for f in "$helper"/* "$root/usr/local/bin/ovpnplus" "$app/Contents/MacOS/com.ovpnplus.LaunchAgent"; do
  [ -f "$f" ] || continue
  lipo "$f" -verify_arch "$ARCH_TARGET"
  chmod 755 "$f"
  codesign --force --sign - --timestamp=none "$f"
  codesign --verify --strict "$f"
  if otool -L "$f" | grep -Eq '^[[:space:]]+/(opt/homebrew|usr/local|Users)/'; then
    echo "External dependency found in $f"
    exit 1
  fi
done
lipo "$app/Contents/MacOS/OVPNPlus" -verify_arch "$ARCH_TARGET"
codesign --force --deep --sign - --timestamp=none "$app"
codesign --verify --deep --strict --verbose=2 "$app"
"$helper/openvpn" --version
"$helper/wg" --version
"$helper/dnscrypt-proxy" -version
"$root/usr/local/bin/ovpnplus" -version
for exe in openvpn wg wireguard-go dnscrypt-proxy obfs4proxy v2ray kem-helper "OVPNPlus Agent"; do
  test -x "$helper/$exe"
done
pkgbuild --analyze --root "$root" "$tmp/components.plist"
python3 - "$tmp/components.plist" <<'PY'
import plistlib, sys
p = sys.argv[1]
with open(p, "rb") as f:
    data = plistlib.load(f)
def fix(bundles):
    for entry in bundles:
        entry["BundleIsRelocatable"] = False
        fix(entry.get("ChildBundles", []))
fix(data)
with open(p, "wb") as f:
    plistlib.dump(data, f)
PY
chmod +x mac/scripts/{preinstall,postinstall}
python3 -c 'print("OVPNPLUS_UNCONFIGURED_".ljust(256,"_"))' > mac/scripts/directory.key
pkgbuild --root "$root" --install-location / --identifier com.ovpnplus.desktop.pkg \
  --version "$VERSION" --component-plist "$tmp/components.plist" --ownership recommended \
  --scripts mac/scripts "$disk/$name.pkg"
pkgutil --expand-full "$disk/$name.pkg" "$tmp/expanded"
test -x "$tmp/expanded/Payload/Library/PrivilegedHelperTools/com.ovpnplus.agent/OVPNPlus Agent"
test -x "$tmp/expanded/Scripts/postinstall"
codesign --verify --deep --strict "$tmp/expanded/Payload/Applications/OVPNPlus.app"
python3 mac/configure.py "$disk/$name.pkg" "$tmp/test.pkg" <<< "sample-config-macos-test"
pkgutil --expand-full "$tmp/test.pkg" "$tmp/verified"
grep -q '^sample-config-macos-test' "$tmp/verified/Scripts/directory.key"
python3 mac/verify.py "$tmp/test.pkg" <<< "sample-config-macos-test"
hdiutil create -quiet -srcfolder "$disk" -format UDZO -fs HFS+ -volname "OVPNPlus" "$name.dmg"
hdiutil verify "$name.dmg"
shasum -a 256 "$name.dmg"
