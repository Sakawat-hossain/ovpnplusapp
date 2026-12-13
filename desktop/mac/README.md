# OVPNPlus for macOS

This test build uses the shared desktop UI, Go daemon and CLI. It installs an application, a root launch daemon and the VPN tools together. Use the arm64 package on Apple silicon and the x86_64 package on Intel. The build and test target is macOS 15. The exact minimum supported version has not been tested.

## Distribution limits

This is an internal test package. Executables are locally signed with ad hoc signatures. There is no Developer ID Installer signature or Apple notarization. Gatekeeper may block installation on a different Mac. Keep the package private. The app can read the same directory as the Windows client. Anyone with the configured installer can extract its directory credential.

Split Tunnel and automatic macOS updates are disabled in this build. The two architectures currently use different OpenVPN builds. Test each separately.

## Reproduce a test package

1. Run the macOS workflow from the main branch. Each job builds the client, CLI and native tools, runs tests, and installs a package with a sample directory value on a disposable GitHub runner. The test never connects to a VPN. No production directory key is required on GitHub.
2. To keep a build artifact, set the repository variable `OVPNPLUS_BUILD_RECIPIENT` to an RSA public key in PEM format and choose the package option. Keep the private counterpart on the build owner's machine. The workflow uses RSA-OAEP to wrap a fresh passphrase for each artifact.
3. Download each matching artifact with GitHub CLI. Compare the artifact SHA-256 digest with the value recorded in the successful workflow before consuming the build. Use a trusted checkout at the same commit.
4. On Windows, supply the local directory credential through the process environment variable `OVPNPLUS_DIRECTORY_KEY` from your private configuration. Use `finalize.ps1` with `-EncryptedPackage`, `-PrivateKey`, and `-Destination`. It checks the decrypted input hash, inserts the directory configuration into the package scripts, updates the XAR checksums, verifies the result and prints the final SHA-256 digest. An existing file is never overwritten. The environment variable is cleared in that process.
5. Distribute only the configured package to authorized testers. Never commit keys or configured packages. For public deployment, sign and notarize the final configured package through the Apple developer program first.

## Installed files

- `/Applications/OVPNPlus.app`
- `/Library/LaunchDaemons/com.ovpnplus.agent.plist`
- `/Library/PrivilegedHelperTools/com.ovpnplus.agent/`
- `/Library/Application Support/OVPNPlus/`
- `/usr/local/bin/ovpnplus`

## Manual verification

Use a test Mac. Quit an existing OVPNPlus session before installing. Verify the package checksum, then open the installer and check the administrator prompt. Launch OVPNPlus in Applications. Use the menu bar icon to reopen it after minimizing.

- Sign in, open Servers and compare the selected server with the connected location on the map.
- Connect, verify the exit address with Check connection, then test a browser and a separate installed app. Test UDP and TCP independently.
- Disconnect, wait for a fresh location lookup and confirm that the VPN pin and protected state are cleared.
- Repeat for WireGuard with an eligible account. Test sleep and wake, then a Wi-Fi change.
- Check the kill switch on an isolated test network. Confirm the expected network behavior after disconnecting and quitting.
- Verify General, language switching, Account, Support, Inbox, referrals and plan selection. Stop before payment.
- Restart the Mac. Confirm that the service and UI reconnect and that account and settings persist.

Report the Mac model, macOS version, selected protocol, stage and error text. Omit account credentials, keys, public IP addresses and unredacted logs.
