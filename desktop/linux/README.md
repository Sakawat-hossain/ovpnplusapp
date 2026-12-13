# OVPNPlus for Linux

This internal test build targets Ubuntu Desktop 24.04 LTS with systemd. The desktop app shares the Windows and macOS interface. The package includes the system service, CLI and desktop launcher. APT installs OpenVPN, WireGuard tools and the desktop libraries.

## Install

Run `dpkg --print-architecture`. Choose `amd64` for a 64-bit Intel or AMD computer, or `arm64` for a 64-bit ARM computer. Copy the matching **locally configured** package and SHA256SUMS.txt to the same directory on Ubuntu. The GitHub Actions artifacts have no working panel configuration.

Run these commands from that directory.

```sh
deb="ovpnplus_1.0.18_$(dpkg --print-architecture).deb"
sha256sum --check --ignore-missing SHA256SUMS.txt && sudo apt install "./$deb"
systemctl is-active ovpnplus-service
ovpnplus status
```

Open **OVPNPlus** in the application menu as a regular user. The CLI reports a signed-out account on a fresh installation. The package has no automatic update channel. Install a newer configured package with APT when available.

## Verify a live connection

1. Sign in with a test account and check that its plan and server access match the panel.
2. Connect to Dhaka with OpenVPN. Check the desktop status and `ovpnplus status`. Verify the public exit IP and DNS, then try both a web browser and another application.
3. Disconnect and confirm that the map and public IP return to your current network. Repeat with WireGuard. Test reconnect after a network change.
4. If the host supports Split Tunnel, try excluding an application with a space in its path. The Linux implementation requires the net_cls controller. Availability depends on the host kernel.
5. Disconnect and sign out before removing the app. Use `sudo apt remove ovpnplus` for removal. Use `sudo apt purge ovpnplus` to also delete service settings and logs.

## Build and test

Run the [Linux workflow](../../.github/workflows/linux.yml) on main. It compiles natively for each CPU, runs unit tests and builds the Debian package. The installation tests use a disposable runner with a sample directory credential. They check the CLI, service, visible window and renderer under Xvfb, restart, package reinstallation and purge. The reinstall test checks that a marker in the settings directory survives. It does not exercise a logged-in account or route real VPN traffic.

Download the unconfigured artifacts for the successful source commit. Check each file against the SHA-256 value printed by its own build job. From the repository root, run `python3 desktop/linux/configure.py INPUT.deb OUTPUT.deb` with the approved directory value supplied on standard input from a private local source. The script validates the archive and file checksums, inserts the configuration and prints a new SHA-256 digest. Save the final checksums with the configured packages.

Keep the configured files private. They are unsigned test packages, and anyone who receives one can extract its directory credential. Never commit that credential or upload configured packages to public CI. The setting is installed as a root-owned file with mode 0400. This build has no public APT repository.
