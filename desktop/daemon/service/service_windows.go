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

//go:build windows
// +build windows

package service

import (
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strings"

	protocolTypes "github.com/ivpn/desktop-app/daemon/protocol/types"
	"github.com/ivpn/desktop-app/daemon/service/preferences"
)

func (s *Service) implIsCanApplyUserPreferences(userPrefs preferences.UserPreferences) error {
	return nil
}

func (s *Service) implGetDisabledFuncForPlatform() protocolTypes.DisabledFunctionalityForPlatform {
	return protocolTypes.DisabledFunctionalityForPlatform{}
}

func (s *Service) implPingServersStarting(hosts []net.IP) error {
	// nothing to do for Windows implementation
	// firewall configured to allow all connectivity for service
	return nil
}
func (s *Service) implPingServersStopped(hosts []net.IP) error {
	// nothing to do for Windows implementation
	// firewall configured to allow all connectivity for service
	return nil
}

func (s *Service) implSplitTunnelling_AddApp(binaryFile string) (requiredCmdToExec string, isAlreadyRunning bool, err error) {
	binaryFile = strings.TrimSpace(binaryFile)
	// Strip a single surrounding quote pair (e.g. paths with spaces sent by CLI as "path to binary")
	if len(binaryFile) >= 2 && binaryFile[0] == '"' && binaryFile[len(binaryFile)-1] == '"' {
		binaryFile = binaryFile[1 : len(binaryFile)-1]
	}
	if len(binaryFile) <= 0 {
		return "", false, nil
	}

	// current binary folder path
	var exeDir string
	if ex, err := os.Executable(); err == nil && len(ex) > 0 {
		exeDir = filepath.Dir(ex)
	}

	// Ensure no binaries from IVPN package is included into apps list to Split-Tunnel
	if strings.HasPrefix(binaryFile, exeDir) {
		return "", false, fmt.Errorf("Split-Tunnelling for IVPN binaries is forbidden (%s)", binaryFile)
	}
	// Ensure file is exists
	if _, err := os.Stat(binaryFile); os.IsNotExist(err) {
		return "", false, err
	}

	err = s.saveNetworkPreferences(func(p *preferences.Preferences) {
		for _, app := range p.SplitTunnelApps {
			if strings.EqualFold(app, binaryFile) {
				return
			}
		}
		p.SplitTunnelApps = append(append([]string(nil), p.SplitTunnelApps...), binaryFile)
	})
	return "", false, err
}

func (s *Service) implSplitTunnelling_RemoveApp(pid int, binaryPath string) (err error) {
	binaryPath = strings.TrimSpace(binaryPath)
	if len(binaryPath) <= 0 {
		return nil
	}

	return s.saveNetworkPreferences(func(p *preferences.Preferences) {
		apps := make([]string, 0, len(p.SplitTunnelApps))
		for _, app := range p.SplitTunnelApps {
			if !strings.EqualFold(app, binaryPath) {
				apps = append(apps, app)
			}
		}
		p.SplitTunnelApps = apps
	})
}

func (s *Service) implSplitTunnelling_AddedPidInfo(pid int, exec string, cmdToExecute string) error {
	return fmt.Errorf("function not applicable for this platform")
}

func (s *Service) implGetDiagnosticExtraInfo() (string, error) {
	ifconfig, _ := s.diagnosticGetCommandOutput("ipconfig", "/all")
	route, _ := s.diagnosticGetCommandOutput("route", "print")

	proxy, _ := s.diagnosticGetCommandOutput("netsh", "winhttp", "show", "proxy")
	return fmt.Sprintf("%s\n%s\n%s", ifconfig, route, proxy), nil
}
