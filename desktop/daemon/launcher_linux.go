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

//go:build linux
// +build linux

package main

import (
	"fmt"
	"log/syslog"
	"os"
	"strings"

	"github.com/ivpn/desktop-app/daemon/api"
	"github.com/ivpn/desktop-app/daemon/service"
	"github.com/ivpn/desktop-app/daemon/service/platform/filerights"
)

func doPrepareToRun() error {

	// The package provisions this file locally, outside the public build.
	if api.PanelAppKey == "" && api.PanelHost == "app.ovpnplus.com" {
		const file = "/opt/ovpnplus/etc/directory.key"
		if err := filerights.CheckFileAccessRightsStaticConfig(file); err != nil {
			return fmt.Errorf("invalid panel configuration: %w", err)
		}
		data, err := os.ReadFile(file)
		if err != nil {
			return err
		}
		key := strings.TrimSpace(string(data))
		if len(key) < 12 || len(key) > 256 || strings.ContainsAny(key, "\r\n") || strings.HasPrefix(key, "OVPNPLUS_UNCONFIGURED_") {
			return fmt.Errorf("install a configured OVPNPlus package")
		}
		api.PanelAppKey = key
	}

	// Create syslog writer
	// and initialize channel to receive log messages from service
	sysLogWriter, err := syslog.New(syslog.LOG_ERR, "ovpnplus-service")
	if err != nil {
		log.Error("Failed to initialize syslog: ", err)
	} else {
		systemLog = make(chan service.SystemLogMessage, 1)
		go func() {
			for {
				mes := <-systemLog
				switch mes.Type {
				case service.Info:
					sysLogWriter.Info(mes.Message)
				case service.Warning:
					sysLogWriter.Warning("WARNING: " + mes.Message)
				case service.Error:
					sysLogWriter.Err("ERROR: " + mes.Message)
				}
			}
		}()
	}

	return nil
}

func doStopped() {
}

func doCheckIsAdmin() bool {
	return os.Geteuid() == 0
}

func doStartedOnPort(port int, secret uint64) {
}
