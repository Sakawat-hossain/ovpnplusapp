//
//  UI for IVPN Client Desktop
//  https://github.com/ivpn/desktop-app
//
//  Created by Stelnykovych Alexandr.
//  Copyright (c) 2023 IVPN Limited.
//
//  This file is part of the UI for IVPN Client Desktop.
//
//  The UI for IVPN Client Desktop is free software: you can redistribute it and/or
//  modify it under the terms of the GNU General Public License as published by the Free
//  Software Foundation, either version 3 of the License, or (at your option) any later version.
//
//  The UI for IVPN Client Desktop is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
//  or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License for more
//  details.
//
//  You should have received a copy of the GNU General Public License
//  along with the UI for IVPN Client Desktop. If not, see <https://www.gnu.org/licenses/>.
//

function IsDebug() {
  if (import.meta.env.DEV) 
    return true;
  return false;
}
function GetResourcesPath() {
  if (this.IsDebug()) 
    return "extraResources";
  return process.resourcesPath;
}

// Our admin panel (user area, sign-up, devices). Set VITE_PANEL_URL at build time.
const PanelURL = (import.meta.env.VITE_PANEL_URL || "https://panel.example.com").replace(/\/+$/, "") + "/";

// WireGuard also requires a live gateway and daemon support.
const Features = {
  MacSplitTunnel: false,
  WireGuard: true,
  MultiHop: false,
  AntiTracker: false,
};

export default {
  MinRequiredDaemonVer: "1.0.0",

  Features,

  PanelURL,
  URLSignUp: PanelURL + "register",
  URLAccount: PanelURL + "user/dashboard",
  URLSupport: PanelURL + "user/support",
  SupportEmail: "support@billiongroup.net",
  URLPlans: PanelURL + "user/plans",
  URLDevices: PanelURL + "user/devices",
  // plans: buy, renew (also after the plan ended) or upgrade
  URLPricing: PanelURL + "pricing",

  MinimizedUIWidth: 320,
  MaximizedUIWidth: 800,
  UpdateWindowWidth: 600,

  // shellOpenExternal(...) allows only URLs started with this prefix
  URLsAllowedPrefixes: [PanelURL, "x-apple.systempreferences:"],
  URLApps: PanelURL,

  IsDebug,
  GetResourcesPath,
};
