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

//go:build darwin
// +build darwin

package main

import (
	"fmt"
	"os"
	"strings"

	"github.com/ivpn/desktop-app/daemon/api"
	"github.com/ivpn/desktop-app/daemon/service/platform/filerights"
)

// The macOS package installs the CLI and service.
func doPrepareToRun() error {
	if api.PanelAppKey != "" || api.PanelHost == "panel.example.com" {
		return nil
	}
	const config = "/Library/Application Support/OVPNPlus/directory.key"
	if err := filerights.CheckFileAccessRightsStaticConfig(config); err != nil {
		return fmt.Errorf("check panel configuration: %w", err)
	}
	value, err := os.ReadFile(config)
	if err != nil {
		return err
	}
	key := strings.TrimSpace(string(value))
	if len(key) < 12 || len(key) > 256 || strings.ContainsAny(key, "\r\n") || strings.HasPrefix(key, "OVPNPLUS_UNCONFIGURED_") {
		return fmt.Errorf("invalid panel configuration, install the configured OVPNPlus package")
	}
	api.PanelAppKey = key
	return nil
}

// inform OS-specific implementation about listener port
func doStartedOnPort(openedPort int, secret uint64) {
	implStartedOnPort(openedPort, secret)
}

// OS-specific service finalizer
func doStopped() {
	implStopped()
}

// checkIsAdmin - check is application running with root privileges
func doCheckIsAdmin() bool {
	uid := os.Geteuid()
	if uid != 0 {
		return false
	}

	return true
}
