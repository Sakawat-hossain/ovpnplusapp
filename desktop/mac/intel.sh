#!/bin/bash
# Build against the runner's installed OpenSSL instead of upgrading Homebrew.
set -euo pipefail
ssl="$(brew --prefix openssl@3)"
test -f "$ssl/lib/libssl.a"
test -f "$ssl/lib/libcrypto.a"
if ! command -v autoreconf >/dev/null || ! command -v automake >/dev/null || ! command -v glibtoolize >/dev/null; then
  HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK=1 brew install autoconf automake libtool
fi
bash daemon/References/macOS/scripts/build-wireguard.sh
mkdir -p mac/runtime
cp daemon/References/macOS/_deps/x86_64/wg_inst/{wg,wireguard-go} mac/runtime/
git clone --depth 1 --branch v2.6.23 https://github.com/OpenVPN/openvpn.git mac/openvpn-src
(
  cd mac/openvpn-src
  test "$(git rev-parse HEAD)" = 49620843c487a7fee58e3030b7c88681c115e24e
  autoreconf -ivf
  OPENSSL_CFLAGS="-I$ssl/include" OPENSSL_LIBS="$ssl/lib/libssl.a $ssl/lib/libcrypto.a -framework Security -framework CoreFoundation" \
    ./configure --disable-debug --disable-lz4 --disable-lzo --disable-pkcs11 --disable-plugin-auth-pam --disable-dco
  make -j"$(sysctl -n hw.ncpu)"
  cp src/openvpn/openvpn ../runtime/
)
