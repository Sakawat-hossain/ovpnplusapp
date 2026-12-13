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

//go:build linux && !debug
// +build linux,!debug

package platform

import (
	"path"
)

func doOsInitForBuild() (warnings []string, errors []error, logInfo []string) {
	installDir := "/opt/ovpnplus"

	// check if we are running in snap environment
	if envs := GetSnapEnvs(); envs != nil {
		installDir = path.Join(envs.SNAP, "/opt/ovpnplus")

		if logInfo == nil {
			logInfo = make([]string, 0)
		}
		logInfo = append(logInfo, "Running in SNAP environment!")
	}

	firewallScript = path.Join(installDir, "etc/firewall.sh")
	splitTunScript = path.Join(installDir, "etc/splittun.sh")
	// The directory supplies OpenVPN CA and TLS material for the selected host.
	openvpnUpScript = path.Join(installDir, "etc/client.up")
	openvpnDownScript = path.Join(installDir, "etc/client.down")
	serversFileBundled = "" // Fetch the panel directory on the first launch.

	obfsproxyStartScript = path.Join(installDir, "obfsproxy/obfs4proxy")

	v2rayBinaryPath = path.Join(installDir, "v2ray/v2ray")
	v2rayConfigTmpFile = path.Join(tmpDir, "v2ray.json")

	wgBinaryPath = "/usr/bin/wg-quick"
	wgToolBinaryPath = "/usr/bin/wg"

	dnscryptproxyBinPath = path.Join(installDir, "dnscrypt-proxy/dnscrypt-proxy")
	dnscryptproxyConfigTemplate = path.Join(installDir, "etc/dnscrypt-proxy-template.toml")
	dnscryptproxyConfigDir = tmpDir

	kemHelperBinaryPath = path.Join(installDir, "kem/kem-helper")

	settingsFile = path.Join(tmpDir, "settings.json")
	openvpnConfigFile = path.Join(tmpDir, "openvpn.cfg")
	openvpnProxyAuthFile = path.Join(tmpDir, "proxyauth.txt")
	wgConfigFilePath = path.Join(tmpDir, "wgovpnplus.conf")

	return nil, nil, logInfo
}
