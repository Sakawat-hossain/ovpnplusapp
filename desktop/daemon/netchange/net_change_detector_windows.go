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

package netchange

import (
	"errors"
	"fmt"
	"net"
	"time"

	"github.com/ivpn/desktop-app/daemon/netinfo"
	"github.com/ivpn/desktop-app/daemon/oshelpers/windows/iphlpapi"
	"golang.zx2c4.com/wireguard/windows/tunnel/winipcfg"
)

type osSpecificProperties struct {
	stop chan struct{}
	done chan struct{}
}

func (d *Detector) isRoutingChanged() (bool, error) {
	infToProtect := d.interfaceToProtect
	if infToProtect == nil {
		err := errors.New("failed to check route change. Initial interface not defined")
		log.Error(err)
		return false, nil
	}

	// define IP addresses to which the default route will be checked
	ipToCheckRoute := []net.IP{net.IPv4(1, 1, 1, 1), net.IPv4(8, 8, 8, 8)}

	var mib iphlpapi.APIMibIPForwardRow

	// check default route for each IP
	for _, ip := range ipToCheckRoute {
		err := iphlpapi.APIGetBestRoute(ip, net.IPv4(0, 0, 0, 0), &mib)
		if err != nil {
			log.Error("Failed to check route change:", err)
			return false, err
		}

		// check if the interface indexes are same
		if mib.DwForwardIfIndex != uint32(infToProtect.Index) {

			activInterfaceInfo := fmt.Sprintf("#%d", mib.DwForwardIfIndex)
			if inf, err := netinfo.GetInterfaceByIndex(int(mib.DwForwardIfIndex)); err == nil && inf != nil {
				activInterfaceInfo = inf.Name
			}
			log.Info(fmt.Sprintf("Routing change detected. Expected route over '%s'; current route '%s'", infToProtect.Name, activInterfaceInfo))

			return true, nil
		}
	}

	return false, nil
}

// Start/Stop hold d.locker. Join the worker before its interface or channel
// can be replaced by the next tunnel.
func (d *Detector) startMonitor() {
	stop, done := make(chan struct{}), make(chan struct{})
	d.props = osSpecificProperties{stop: stop, done: done}
	go func() {
		defer close(done)
		changes := make(chan struct{}, 1)
		callback := func(_ winipcfg.MibNotificationType, _ *winipcfg.MibIPforwardRow2) {
			select {
			case changes <- struct{}{}:
			default:
			}
		}
		for delay := time.Second; ; delay = min(2*delay, 30*time.Second) {
			listener, err := winipcfg.RegisterRouteChangeCallback(callback)
			if err == nil {
				defer func() {
					if err := listener.Unregister(); err != nil {
						log.Error("Unregister route listener: ", err)
					}
				}()
				break
			}
			log.Warning("Route listener unavailable, retrying: ", err)
			select {
			case <-stop:
				return
			case <-time.After(delay):
			}
		}
		// Recheck once on registration to cover startup and retry gaps.
		timer := time.NewTimer(d.delayBeforeNotify)
		defer timer.Stop()
		for {
			select {
			case <-stop:
				return
			case <-changes:
				timer.Reset(d.delayBeforeNotify)
			case <-timer.C:
				d.notifyRoutingChange()
			}
		}
	}()
}

func (d *Detector) doStop() {
	if d.props.stop == nil {
		return
	}
	close(d.props.stop)
	<-d.props.done
	d.props = osSpecificProperties{}
}
