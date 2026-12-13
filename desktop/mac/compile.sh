#!/bin/bash
set -euo pipefail
export ARCH_TARGET="${ARCH_TARGET:-$(uname -m)}"
arch=x64
if [ "$ARCH_TARGET" = arm64 ]; then arch=arm64; fi
# Tools are prepared separately so that the panel key never reaches dependency scripts.
bash daemon/References/macOS/scripts/build-all.sh -v "$VERSION" -wifi
bash cli/References/macOS/build.sh -v "$VERSION"
bash ui/References/macOS/HelperProjects/launchAgent/build.sh
cd ui
icons=buildResources/appicons
setdir="$icons/OVPNPlus.iconset"
mkdir -p "$setdir"
for n in 16 32 128 256 512; do
  for scale in 1 2; do
    tag=""
    if [ "$scale" = 2 ]; then tag="@2x"; fi
    size=$((scale * n))
    sips -z "$size" "$size" "$icons/icons/256x256.png" --out "$setdir/icon_${n}x${n}${tag}.png" >/dev/null
  done
done
iconutil -c icns "$setdir" -o "$icons/icon.icns"
npm ci --no-audit --no-fund
npm run build
npx --no-install electron-builder --mac --"$arch" --dir --config electron-builder.config.js --publish never
