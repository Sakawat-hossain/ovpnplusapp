//
//  Daemon for IVPN Client Desktop
//  https://github.com/ivpn/desktop-app
//
//  Created by Stelnykovych Alexandr.
//  Copyright (c) 2023 IVPN Limited.
//
//  This file is part of the Daemon for IVPN Client Desktop.
//
//  The Daemon for IVPN Client Desktop is free software: you can redistribute it and/or
//  modify it under the terms of the GNU General Public License as published by the Free
//  Software Foundation, either version 3 of the License, or (at your option) any later version.
//
//  The Daemon for IVPN Client Desktop is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
//  or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License for more
//  details.
//
//  You should have received a copy of the GNU General Public License
//  along with the Daemon for IVPN Client Desktop. If not, see <https://www.gnu.org/licenses/>.
//

//go:build darwin && !debug
// +build darwin,!debug

package platform

import "path"

// These files are installed as root-owned package payloads, outside the UI.
const helperRoot = "/Library/PrivilegedHelperTools/com.ovpnplus.agent"

func doOsInitForBuild() (warnings []string, errors []error) {
	const settingsDir = "/Library/Application Support/OVPNPlus"
	firewallScript = helperRoot + "/etc/firewall.sh"
	dnsScript = helperRoot + "/etc/dns.sh"
	settingsFile = path.Join(settingsDir, "settings.json")
	serversFile = path.Join(settingsDir, "servers.json")
	openvpnConfigFile = path.Join(settingsDir, "openvpn.cfg")
	openvpnProxyAuthFile = path.Join(settingsDir, "proxyauth.txt")
	wgConfigFilePath = path.Join(settingsDir, "wireguard.conf")
	openVpnBinaryPath = helperRoot + "/openvpn"
	openvpnUpScript = dnsScript + " -up"
	openvpnDownScript = dnsScript + " -down"
	obfsproxyStartScript = helperRoot + "/obfs4proxy"
	v2rayBinaryPath = helperRoot + "/v2ray"
	v2rayConfigTmpFile = path.Join(settingsDir, "v2ray.json")
	wgBinaryPath = helperRoot + "/wireguard-go"
	wgToolBinaryPath = helperRoot + "/wg"
	dnscryptproxyBinPath = helperRoot + "/dnscrypt-proxy"
	dnscryptproxyConfigTemplate = helperRoot + "/etc/dnscrypt-proxy-template.toml"
	dnscryptproxyConfigDir = settingsDir
	kemHelperBinaryPath = helperRoot + "/kem-helper"
	return nil, nil
}

// The panel supplies the directory and matching PKI at runtime.
func doInitOperations() (string, error) { return "", nil }
