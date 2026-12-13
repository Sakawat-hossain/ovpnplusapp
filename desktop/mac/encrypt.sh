#!/bin/bash
set -euo pipefail
umask 077
file="OVPNPlus-$VERSION-macOS-$ARCH_TARGET.pkg"
cp "mac/disk/$file" "$file"
openssl="$(brew --prefix openssl@3)/bin/openssl"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p ../artifacts
printf '%s\n' "$RECIPIENT" > "$tmp/build.pub"
"$openssl" rand -hex 48 > "$tmp/password"
"$openssl" pkeyutl -encrypt -pubin -inkey "$tmp/build.pub" -pkeyopt rsa_padding_mode:oaep \
  -pkeyopt rsa_oaep_md:sha256 -in "$tmp/password" -out "../artifacts/$file.wrapped"
"$openssl" enc -aes-256-cbc -salt -pbkdf2 -iter 200000 -md sha256 -pass "file:$tmp/password" \
  -in "$file" -out "../artifacts/$file.enc"
shasum -a 256 "$file" > "../artifacts/$file.sha256"
