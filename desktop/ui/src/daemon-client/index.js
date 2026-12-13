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

const fs = require("fs");
const net = require("net");

import { Platform, PlatformEnum } from "@/platform/platform";
import { API_SUCCESS } from "@/api/statuscode";
import { IsNewVersion } from "@/app-updater/helper";
import config from "@/config";
import { healthyAlternative } from "@/helpers/node-health";
import { HostId } from "@/helpers/helpers_premium";

import { GetPortInfoFilePath } from "@/helpers/main_platform";
import { InitConnectionParamsObject } from "@/daemon-client/connectionParams.js";

import {
  VpnTypeEnum,
  VpnStateEnum,
  DnsEncryption,
  PortTypeEnum,
} from "@/store/types";
import store from "@/store";

const log = require("electron-log");
log.transports.console.level = "warn"; // suppress debug/info messages from stdout (→ systemd journal)

const PingServersTimeoutMs = 4000;

const DefaultResponseTimeoutMs = 3 * 60 * 1000;

// Socket to connect to a daemon (null until ConnectToDaemon is called)
let socket = null;
// Request number (increasing each new request)
let requestNo = 0;
// Array response waiters
const waiters = [];

let ParanoidModeSecret = "";

const daemonRequests = Object.freeze({
  EmptyReq: "EmptyReq",

  Hello: "Hello",
  APIRequest: "APIRequest",

  GenerateDiagnostics: "GenerateDiagnostics",

  PingServers: "PingServers",
  GetServers: "GetServers",
  CheckAccessiblePorts: "CheckAccessiblePorts",
  SessionNew: "SessionNew",
  SessionDelete: "SessionDelete",
  SessionStatus: "SessionStatus",

  WiFiSettings: "WiFiSettings",
  ConnectSettings: "ConnectSettings",
  Connect: "Connect",
  Disconnect: "Disconnect",
  PauseConnection: "PauseConnection",
  ResumeConnection: "ResumeConnection",
  GetVPNState: "GetVPNState",

  KillSwitchGetStatus: "KillSwitchGetStatus",
  KillSwitchSetEnabled: "KillSwitchSetEnabled",
  KillSwitchSetAllowApiServers: "KillSwitchSetAllowApiServers",
  KillSwitchSetAllowLANMulticast: "KillSwitchSetAllowLANMulticast",
  KillSwitchSetAllowLAN: "KillSwitchSetAllowLAN",
  KillSwitchSetIsPersistent: "KillSwitchSetIsPersistent",
  KillSwitchSetUserExceptions: "KillSwitchSetUserExceptions",

  SplitTunnelGetStatus: "SplitTunnelGetStatus",
  SplitTunnelSetConfig: "SplitTunnelSetConfig",
  SplitTunnelAddApp: "SplitTunnelAddApp",
  SplitTunnelRemoveApp: "SplitTunnelRemoveApp",
  SplitTunnelAddedPidInfo: "SplitTunnelAddedPidInfo",
  SplitTunnelMacExtensionState: "SplitTunnelMacExtensionState",
  GetInstalledApps: "GetInstalledApps",
  GetAppIcon: "GetAppIcon",

  SetAlternateDns: "SetAlternateDns",
  GetDnsPredefinedConfigs: "GetDnsPredefinedConfigs",

  WireGuardGenerateNewKeys: "WireGuardGenerateNewKeys",
  WireGuardSetKeysRotationInterval: "WireGuardSetKeysRotationInterval",

  SetPreference: "SetPreference",
  SetUserPreferences: "SetUserPreferences",

  WiFiAvailableNetworks: "WiFiAvailableNetworks",
  WiFiCurrentNetwork: "WiFiCurrentNetwork",

  ParanoidModeSetPasswordReq: "ParanoidModeSetPasswordReq",
});

const daemonResponses = Object.freeze({
  ErrorResp: "ErrorResp",
  ErrorRespDelayed: "ErrorRespDelayed",

  EmptyResp: "EmptyResp",
  HelloResp: "HelloResp",
  APIResponse: "APIResponse",

  SettingsResp: "SettingsResp",
  DiagnosticsGeneratedResp: "DiagnosticsGeneratedResp",

  VpnStateResp: "VpnStateResp",
  ConnectedResp: "ConnectedResp",
  DisconnectedResp: "DisconnectedResp",
  ConnectionStarting: "ConnectionStarting",
  ConnectionStopped: "ConnectionStopped",
  ServerListResp: "ServerListResp",
  PingServersResp: "PingServersResp",
  CheckAccessiblePortsResponse: "CheckAccessiblePortsResponse",
  SetAlternateDNSResp: "SetAlternateDNSResp",
  DnsPredefinedConfigsResp: "DnsPredefinedConfigsResp",
  KillSwitchStatusResp: "KillSwitchStatusResp",
  SessionStatusResp: "SessionStatusResp",

  SplitTunnelStatus: "SplitTunnelStatus",
  SplitTunnelAddAppCmdResp: "SplitTunnelAddAppCmdResp",
  InstalledAppsResp: "InstalledAppsResp",
  AppIconResp: "AppIconResp",

  WiFiAvailableNetworksResp: "WiFiAvailableNetworksResp",
  WiFiCurrentNetworkResp: "WiFiCurrentNetworkResp",

  TunnelHealthResp: "TunnelHealthResp",
  TrafficStatsResp: "TrafficStatsResp",

  ServiceExitingResp: "ServiceExitingResp",
});

export const AppUpdateInfoType = Object.freeze({
  Default: "default",
  Manual: "manual",
  Beta: "beta",
});

const ErrorRespTypes = Object.freeze({
  ErrorUnknown: 0,
  ErrorParanoidModePasswordError: 1,
});

var messageBoxFunction = null;
function RegisterMsgBoxFunc(mbFunc) {
  messageBoxFunction = mbFunc;
}
async function messageBox(cfg) {
  if (!cfg || !messageBoxFunction) return null;
  return await messageBoxFunction(cfg);
}

// JavaScript does not support int64 (and do not know how to serialize it)
// Here we are serializing BigInt manually (if necessary)
function toJson(data) {
  if (data === undefined) {
    return new Error("Nothing to serialize (object undefined)");
  }

  let intCount = 0;
  let repCount = 0;

  const json = JSON.stringify(data, (_, v) => {
    if (typeof v === "bigint") {
      intCount += 1;
      return `${v}#bigint`;
    }
    return v;
  });

  const res = json.replace(/"(-?\d+)#bigint"/g, (_, a) => {
    repCount += 1;
    return a;
  });

  if (repCount > intCount) {
    // You have a string somewhere that looks like "123#bigint";
    throw new Error(
      "BigInt serialization pattern conflict with a string value."
    );
  }

  return res;
}

function getNextRequestNo() {
  requestNo += 1;
  if (requestNo > 0xffffffff) requestNo = 1;
  return requestNo;
}

// send request to connected daemon
function send(request, reqNo) {
  if (socket == null || socket.destroyed) throw Error("Unable to send request (socket is closed)");

  if (!request.ProtocolSecret) 
    request.ProtocolSecret = ParanoidModeSecret;

  if (!request.Command)
    throw Error('Unable to send request ("Command" parameter not defined)');
  
  if (typeof request.Command === "undefined") 
    throw Error('Unable to send request. Unknown command: "' + request.Command + '"');
  
  if (typeof reqNo === "undefined") reqNo = getNextRequestNo();

  request.Idx = reqNo;

  let serialized = toJson(request);
  //log.debug(`==> ${serialized}`);
  log.debug(`==> ${request.Command}  [${request.Idx}] ${request.Command == "APIRequest"? request.APIPath : ""}`);
  
  try {
    socket.write(`${serialized}\n`);
  } catch (e) {
    throw Error(`Unable to send request (socket write failed): ${e.message}`);
  }
}

function addWaiter(waiter, timeoutMs) {
  waiter.connection = socket;
  const promise = new Promise((resolve, reject) => {
    waiter.promiseResolve = resolve;
    waiter.promiseReject = reject;
    waiter.timer = setTimeout(() => {
      finishWaiter(waiter, null, new Error("Response timeout (no response from the daemon)."));
    }, timeoutMs > 0 ? timeoutMs : DefaultResponseTimeoutMs);
  });
  waiters.push(waiter);
  return promise;
}

function finishWaiter(waiter, message, error) {
  const i = waiters.indexOf(waiter);
  if (i < 0) return;
  waiters.splice(i, 1);
  clearTimeout(waiter.timer);
  if (error) waiter.promiseReject(error);
  else waiter.promiseResolve(message);
}

function cancelRequests(connection) {
  for (const waiter of [...waiters]) {
    if (waiter.connection === connection)
      finishWaiter(waiter, null, new Error("The daemon connection closed. Please try again."));
  }
}

function notifyWaitersForNewMessage(msg, connection) {
  for (const waiter of [...waiters]) {
    if (waiter.connection !== connection) continue;
    const indexed = waiter.responseNo != null && waiter.responseNo === msg.Idx;
    const broadcast = !msg.Idx && waiter.waitForCommandsList?.includes(msg.Command);
    const helloServers = waiter.helloIdx === msg.Idx && waiter.helloIdx != null &&
      msg.Command === daemonResponses.ServerListResp;
    if (!indexed && !broadcast && !helloServers) continue;
    const error = msg.Command === daemonResponses.ErrorResp
      ? msg.ErrorMessage || "Daemon rejected request" : null;
    finishWaiter(waiter, msg, error);
  }
}

// Only an explicitly expected broadcast (Disconnect) may satisfy another
// request. Direct replies always have to match the request number.
function sendRecv(request, waitRespCommandsList, timeoutMs, reqNo = getNextRequestNo()) {

  const waiter = {
    responseNo: reqNo,
    waitForCommandsList: waitRespCommandsList,
  };

  if (socket == null) {
    return new Promise((resolve, reject) => {
      reject(new Error("Error: Daemon is not connected"));
    });
  }

  let promise = addWaiter(waiter, timeoutMs);

  // send data
  try {
    send(request, reqNo);
  } catch (e) {
    finishWaiter(waiter, null, e);
  }

  return promise;
}

function commitSession(sessionRespObj) {
  if (sessionRespObj == null) return;
  const session = {
    AccountID: sessionRespObj.AccountID,
    Session: sessionRespObj.Session,
    WgPublicKey: sessionRespObj.WgPublicKey,
    WgLocalIP: sessionRespObj.WgLocalIP,
    WgUsePresharedKey: sessionRespObj.WgUsePresharedKey,
    WgKeyGenerated: new Date(sessionRespObj.WgKeyGenerated * 1000),
    WgKeysRegenIntervalSec: sessionRespObj.WgKeysRegenInerval, // note! spelling error in received parameter name
  };
  store.commit(`account/session`, session);
  if (session.Session)
    store.commit("settings/isExpectedAccountToBeLoggedIn", true);
  return session;
}

function requestGeoLookupAsync() {
  setTimeout(async () => {
    try {
      await GeoLookup();
    } catch (e) {
      console.log(e);
    }
  }, 0);
}

function doResetSettings() {
  // Necessary to initialize selected VPN servers
  store.dispatch("settings/resetToDefaults");
}

async function processResponse(response, connection) {
  const obj = JSON.parse(response);

  if (obj != null && obj.Command != null) {
    // TODO: Full logging is only for debug. Must be removed from production!
    //log.log(`<== ${obj.Command} ${response.length > 512 ? " ..." : response}`);
    //log.log(`<== ${response}`);
    if (obj.Command == "APIResponse")
      log.debug(
        `<== ${obj.Command}  [${obj.Idx}] ${obj.APIPath}` +
          (obj.Error ? " Error!" : "")
      );
    else if (obj.Command != "TrafficStatsResp") // arrives every second
      log.debug(`<== ${obj.Command} [${obj.Idx}]`);
  } else log.error("Malformed daemon response");

  if (obj == null || obj.Command == null || obj.Command.length <= 0) return;

  switch (obj.Command) {
    case daemonResponses.HelloResp:
      store.commit("daemonVersion", obj.Version);
      store.commit("daemonProcessorArch", obj.ProcessorArch);

      if (obj.SettingsSessionUUID) {
        const ssID = obj.SettingsSessionUUID;
        // SettingsSessionUUID allows to detect situations when settings was erased
        // This value should be the same as on daemon side. If it differs - current settings should be erased to default state
        if (ssID != store.state.settings.SettingsSessionUUID) {
          // UUID not equal to the UUID received from daemon: reset settings
          if (store.state.settings.SettingsSessionUUID) doResetSettings();
          // save new UUID received from daemon
          store.commit("settings/settingsSessionUUID", ssID);
        }
      }

      // Check minimal required daemon version
      if (IsNewVersion(obj.Version, config.MinRequiredDaemonVer)) {
        store.commit("daemonIsOldVersionError", true);
        break;
      }
      store.commit("daemonIsOldVersionError", false);

      commitSession(obj.Session);

      // request account status update every app start
      if (store.getters["account/isLoggedIn"]) void SessionStatus().catch(() => log.warn("Account refresh unavailable"));

      if (obj.DisabledFunctions) {
        store.commit("disabledFunctions", obj.DisabledFunctions);
        if (obj.DisabledFunctions.WireGuardError) {
          // not able to use WG. Set OpenVPN as a default protocol
          store.commit("settings/vpnType", VpnTypeEnum.OpenVPN);
        }
      }

      if (obj.DaemonSettings) {
        store.dispatch("settings/daemonSettings", obj.DaemonSettings);

        if (obj.DaemonSettings.AntiTracker)
          store.dispatch(
            "settings/antiTracker",
            obj.DaemonSettings.AntiTracker
          );
      }

      {
        // Save DNS abilities
        store.commit("dnsAbilities", obj.Dns);
        // If the dns abilities does not fit the current custom dns configuration - reset custom dns configuration
        let isBadDnsConf = store.state.settings.dnsCustomCfg?.Servers?.some((item) => 
          (obj.Dns.CanUseDnsOverTls !== true && item.Encryption === DnsEncryption.DnsOverTls) ||
          (obj.Dns.CanUseDnsOverHttps !== true && item.Encryption === DnsEncryption.DnsOverHttps)
        );
        if (isBadDnsConf) {
          console.log("Current custom DNS configuration is not supported by the daemon. Resetting custom DNS configuration.");        
          store.commit("settings/dnsIsCustom", false);
          store.commit("settings/dnsCustomCfg", {
            Servers: [ { Address: "", Encryption: DnsEncryption.None, Template: "" }],
          });
        }
      }

      // save ParanoidMode status
      {
        let isPmPassError = obj.ParanoidMode.IsEnabled && !ParanoidModeSecret;
        store.commit("paranoidModeStatus", obj.ParanoidMode);
        store.commit("uiState/isParanoidModePasswordView", isPmPassError);

        if (obj.ParanoidMode.IsEnabled === false) ParanoidModeSecret = "";
      }

      // check accessible ports
      {
        if (!store.getters["account/isLoggedIn"]) {
          void CheckAccessiblePorts().catch(() => log.warn("Port availability check failed"));
        }
      }
      break;

    case daemonResponses.SettingsResp:
      store.dispatch("settings/daemonSettings", obj);
      break;

    case daemonResponses.SessionStatusResp:
      store.dispatch(`account/sessionStatus`, obj);
      break;

    case daemonResponses.VpnStateResp:
      if (obj.StateVal == null) break;
      store.commit("vpnState/connectionState", obj.StateVal);
      break;

    case daemonResponses.ConnectedResp:
      {
        let connectionInfo = Object.assign({}, obj);
        connectionInfo.ConnectedSince = new Date(obj.TimeSecFrom1970 * 1000);

        store.dispatch(`vpnState/connectionInfo`, connectionInfo);
        store.commit("uiState/isPauseResumeInProgress", false);
        requestGeoLookupAsync();
      }
      break;

    case daemonResponses.TunnelHealthResp:
      store.commit("vpnState/tunnelIsUnhealthy", obj.IsUnhealthy);
      break;

    case daemonResponses.TrafficStatsResp:
      store.commit("vpnState/trafficSample", {
        rx: obj.RxBytes,
        tx: obj.TxBytes,
        time: Date.now(),
      });
      break;

    // Sent before every connection (and on Hello when GetActiveRemoteEndpoint
    // is set) with the endpoint the tunnel uses on the physical network; the
    // matching ConnectionStopped follows the disconnect.
    case daemonResponses.ConnectionStarting:
      if (!obj.Address || !obj.Port) {
        log.error("Ignoring ConnectionStarting without endpoint");
        break;
      }
      store.commit("vpnState/remoteEndpoint", {
        Address: obj.Address,
        Port: obj.Port,
        Protocol: obj.Protocol,
      });
      break;

    case daemonResponses.ConnectionStopped:
      store.commit("vpnState/remoteEndpoint", null);
      break;

    case daemonResponses.DisconnectedResp:
      store.commit(`vpnState/disconnected`, obj.ReasonDescription);
      store.commit("vpnState/connectionState", VpnStateEnum.DISCONNECTED); // to properly raise value-changed event
      store.commit("uiState/isPauseResumeInProgress", false);

      // If IsStateInfo === true - it is not an disconneection event, it is just status info "disconnected"
      // No need to disable firewall in this case
      if (obj.IsStateInfo === true) break;

      if (store.state.settings.firewallDeactivateOnDisconnect === true) {
        try { await EnableFirewall(false); }
        catch { log.warn("Could not deactivate firewall on disconnect"); }
      }
      if (connection !== socket || connection.destroyed) return;
      requestGeoLookupAsync();
      break;

    case daemonResponses.ServerListResp:
      if (obj.VpnServers == null) break;
      store.dispatch(`vpnState/servers`, obj.VpnServers);
      break;

    case daemonResponses.PingServersResp: {
      if (obj.PingResults == null) break;
      store.dispatch(`vpnState/updatePings`, obj.PingResults);
      break;
    }

    case daemonResponses.CheckAccessiblePortsResponse:
      store.dispatch(`settings/notifyAccessiblePortsInfo`, obj.Ports);
      break;

    case daemonResponses.SetAlternateDNSResp:
      if (obj.Dns) store.dispatch(`vpnState/dns`, obj.Dns);
      break;

    case daemonResponses.DnsPredefinedConfigsResp:
      // NOTE: currently this code is not in use
      // Please, refer to 'RequestDnsPredefinedConfigs()' for details
      if (obj.DnsConfigs)
        store.commit(`dnsPredefinedConfigurations`, obj.DnsConfigs);
      break;

    case daemonResponses.KillSwitchStatusResp:
      if (obj) {
        delete obj.Idx;
        delete obj.Command;
      }

      store.dispatch(`vpnState/firewallState`, obj);

      if (
        store.state.location == null &&
        store.state.vpnState.connectionState === VpnStateEnum.DISCONNECTED
      ) {
        // if no geolocation info available - request geolocation
        requestGeoLookupAsync();
      }
      break;
    case daemonResponses.WiFiCurrentNetworkResp:
      store.commit(`vpnState/currentWiFiInfo`, {
        SSID: obj.SSID,
        IsInsecureNetwork: obj.IsInsecureNetwork,
      });
      break;
    case daemonResponses.WiFiAvailableNetworksResp:
      store.commit(`vpnState/availableWiFiNetworks`, obj.Networks);
      break;

    case daemonResponses.SplitTunnelStatus:
      store.commit(`vpnState/splitTunnelling`, obj);
      break;

    case daemonResponses.ServiceExitingResp:
      if (_onDaemonExitingCallback) _onDaemonExitingCallback();
      break;

    case daemonResponses.ErrorRespDelayed:
      if (obj.ErrorMessage) {
        console.log("ERROR response (delayed):", obj.ErrorMessage);

        // Wait some time before showing message (let app to start)
        setTimeout(async () => {
          await messageBox({
            type: "error",
            buttons: ["OK"],
            message: `OvpnPlus daemon notifies of an error that occurred earlier`,
            detail: obj.ErrorMessage,
          });
        }, 3000);
      }
      break;
    
    case daemonResponses.ErrorResp:
      if (obj.ErrorType == ErrorRespTypes.ErrorParanoidModePasswordError)
        store.commit("uiState/isParanoidModePasswordView", true);
      break;

    default:
  }

  // Process waiters
  notifyWaitersForNewMessage(obj, connection);
}

// Keep partial lines and UTF-8 decoding local to one daemon connection.
function listenForResponses(connection) {
  let buffer = "";
  connection.setEncoding("utf8");
  connection.on("data", chunk => {
    if (connection !== socket || connection.destroyed) return;
    const lines = (buffer + chunk).split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line) continue;
      void processResponse(line, connection).catch(() => log.error("Could not process daemon response"));
    }
  });
}

//////////////////////////////////////////////////////////////////////////////////////////
/// PUBLIC METHODS
//////////////////////////////////////////////////////////////////////////////////////////

var _onDaemonExitingCallback = null;
let daemonAttempt = 0;

function makeHelloRequest(isSimpleConnect) {
  let appVersion = "";
  try {
    appVersion = `${require("electron").app.getVersion()}:Electron UI`;
  } catch (e) {
    console.error(e);
  }

  let helloReq = {
    Command: daemonRequests.Hello,
    ClientType: 0, // 0 - UI client; 1 - CLI
    Version: appVersion,
  };

  if (isSimpleConnect !== true) {
    helloReq = Object.assign(helloReq, {
      GetServersList: true,
      GetStatus: true,
      GetActiveRemoteEndpoint: true,
      GetConfigParams: true,
      GetSplitTunnelStatus: true,
      GetWiFiCurrentState: true,
      GetAlternateDnsStatus: true,
    });
  }

  return helloReq;
}

// Check is required operations to convert and synchronize the old-style settings with the daemon
function isNeedToConvertAndSyncOldSettings() {
  let settings = store.state.settings;
  // settings upgrade: 3.7.0 -> 3.8.1 ('autoConnectOnLaunch' now keeps on daemon's side)
  const oldIsAutoconnectOnLaunch = settings["autoConnectOnLaunch"];
  if (oldIsAutoconnectOnLaunch !== undefined) {
    return true;
  }

  // settings upgrade: 3.9.43 -> 3.10.x ('wifi' now keeps on daemon's side)
  const oldIsWifiSettings = settings["wifi"];
  if (oldIsWifiSettings !== undefined) {
    return true;
  }
  return false;
}

// Perform required operations to convert and synchronize the old-style settings with the daemon
async function convertAndSyncOldSettings() {
  let settings = store.state.settings;

  // settings upgrade: 3.7.0 -> 3.8.1 ('autoConnectOnLaunch' n ow keeps on daemon's side)
  const oldIsAutoconnectOnLaunch = settings["autoConnectOnLaunch"];
  if (oldIsAutoconnectOnLaunch !== undefined) {
    try {
      // send current settings to daemon
      await sendRecv({
        Command: daemonRequests.SetPreference,
        Key: "autoconnect_on_launch",
        Value: `${oldIsAutoconnectOnLaunch}`,
      });

      // forget old-style value
      delete settings["autoConnectOnLaunch"];
      store.commit("settings/replaceState", settings);
    } catch (e) {
      log.error(
        "Failed to convert old style settings (autoconnect_on_launch): " + e
      );
    }
  }

  // settings upgrade: 3.9.43 -> 3.10.x ('wifi' now keeps on daemon's side)
  const oldIsWifiSettings = settings["wifi"];
  if (oldIsWifiSettings !== undefined) {
    try {
      // send current settings to daemon
      await SetWiFiSettings(JSON.parse(JSON.stringify(oldIsWifiSettings)));
      // forget old-style value
      delete settings["wifi"];
      store.commit("settings/replaceState", settings);
    } catch (e) {
      log.error("Failed to convert old style settings (wifi): " + e);
    }
  }
}

var _unsubscribeNotifyDaemonOnParamsChange = null; // unsubscribe function for the store subscriber

function startNotifyDaemonOnParamsChange() {
  // Unsubscribe any previously registered subscriber to avoid accumulating
  // duplicate subscribers across reconnects.
  if (_unsubscribeNotifyDaemonOnParamsChange) {
    _unsubscribeNotifyDaemonOnParamsChange();
    _unsubscribeNotifyDaemonOnParamsChange = null;
  }

  var timerNotifyDaemonOnParamsChange = null;

  // subscribe to changes in a store
  const unsubscribe = store.subscribe((mutation) => {
    try {
      switch (mutation.type) {
        case "settings/serverEntry":
        case "settings/serverExit":
        case "settings/isFastestServer":
        case "settings/isRandomServer":
        case "settings/isRandomExitServer":
        case "settings/setPort":
        case "settings/port":
        case "settings/isMultiHop":
        case "settings/serverEntryHostId":
        case "settings/serverExitHostId":
        case "settings/vpnType":
        case "settings/firewallActivateOnConnect":
        case "settings/enableIPv6InTunnel":
        case "settings/showGatewaysWithoutIPv6":
        case "settings/antiTracker":
        case "settings/dnsIsCustom":
        case "settings/dnsCustomCfg":
        case "settings/mtu":
        case "settings/ovpnAutoTransport":
        case "settings/ovpnProxyType":
        case "settings/ovpnProxyServer":
        case "settings/ovpnProxyPort":
        case "settings/ovpnProxyUser":
        case "settings/ovpnProxyPass":
        case "settings/serversFastestExcludeList":
        case "settings/openvpnObfsproxyConfig":
        case "settings/setV2RayConfig":
          {
            //console.debug("Notifying daemon:", mutation.type);

            // reduce notifications amount: send notifications not often than once per second
            let tId = timerNotifyDaemonOnParamsChange;
            if (tId) {
              timerNotifyDaemonOnParamsChange = null;
              clearTimeout(tId);
            }
            timerNotifyDaemonOnParamsChange = setTimeout(() => {
              NotifyDaemonConnectionSettings();
              timerNotifyDaemonOnParamsChange = null;
            }, 1000);
          }
          break;

        default:
      }
    } catch (e) {
      console.error("Error in store subscriber:", e);
    }
  });

  _unsubscribeNotifyDaemonOnParamsChange = () => {
    unsubscribe();
    clearTimeout(timerNotifyDaemonOnParamsChange);
  };
  NotifyDaemonConnectionSettings();
}

async function ConnectToDaemon(onDisconnected, onDaemonExitingCallback) {
  const attempt = ++daemonAttempt;
  _onDaemonExitingCallback = onDaemonExitingCallback;

  if (socket != null) {
    cancelRequests(socket);
    _unsubscribeNotifyDaemonOnParamsChange?.();
    _unsubscribeNotifyDaemonOnParamsChange = null;
    socket.destroy();
    socket = null;
  }

  if (onDisconnected === undefined) onDisconnected = function () {};

  // Read information about connection parameters from a file
  let portFile = await GetPortInfoFilePath();
  if (attempt !== daemonAttempt) throw Error("Daemon connection changed");
  let portInfo = null;
  try {
    const connData = fs.readFileSync(portFile).toString();
    const parsed = connData.split(":");
    if (parsed.length !== 2) throw new Error("Failed to parse port-info file");
    portInfo = { port: parsed[0], secret: parsed[1] };
  } catch (e) {
    log.error(
      `DAEMON CONNECTION ERROR: Unable to obtain OvpnPlus daemon connection parameters: ${e}`
    );
    throw e;
  }

  return new Promise((resolve, reject) => {
    if (!portInfo) {
      reject("OvpnPlus daemon connection info is unknown.");
      return;
    }

    // initialize current default state
    store.commit("vpnState/connectionState", VpnStateEnum.DISCONNECTED);

    const connection = new net.Socket();
    socket = connection;
    connection.setNoDelay(true);
    listenForResponses(connection);
    const ensureCurrent = () => {
      if (socket !== connection || connection.destroyed) throw Error("Daemon connection changed");
    };

    let initialized = false;
    connection.once("connect", async () => {
      try {
        ensureCurrent();
        const secret = BigInt(`0x${portInfo.secret}`);
        async function hello(simple) {
          const request = makeHelloRequest(simple);
          request.Secret = secret;
          // Register both listeners before writing. A closed socket rejects both.
          const helloIdx = getNextRequestNo();
          const servers = simple ? null : addWaiter({ helloIdx }, 11000);
          const handshake = sendRecv(request, null, 10000, helloIdx).then(() => {
            ensureCurrent();
            if (store.state.daemonIsOldVersionError) {
              const error = Error(`Unsupported OVPNPlus daemon version: v${store.state.daemonVersion} (minimum required v${config.MinRequiredDaemonVer})`);
              error.unsupportedDaemonVersion = true;
              throw error;
            }
          });
          await Promise.all([handshake, servers]);
          ensureCurrent();
        }
        if (isNeedToConvertAndSyncOldSettings()) {
          await hello(true);
          await convertAndSyncOldSettings();
          ensureCurrent();
        }
        await hello(false);
        startNotifyDaemonOnParamsChange();
        void PingServers().catch(() => log.warn("Initial server ping unavailable"));
        initialized = true;
        resolve();
      } catch (error) {
        reject(error);
        connection.destroy();
      }
    });

    connection.once("close", () => {
      cancelRequests(connection);
      reject(Error("Daemon connection closed during initialization"));
      if (socket !== connection) return;
      socket = null;
      _unsubscribeNotifyDaemonOnParamsChange?.();
      _unsubscribeNotifyDaemonOnParamsChange = null;
      if (initialized) onDisconnected();
    });

    connection.on("error", error => {
      log.error("Daemon connection error", error.message);
      reject(error);
      connection.destroy();
    });

    try {
      connection.connect({
        port: Number.parseInt(portInfo.port, 10),
        host: "127.0.0.1",
        // Bind the client socket to the loopback interface before connecting to the daemon.
        // On Windows, this helps classify the connection as loopback at the ALE_BIND_REDIRECT stage.
        localAddress: "127.0.0.1",
      });
    } catch (e) {
      reject(e);
      connection.destroy();
    }
  });
}

async function Login(
  accountID,
  password,
  force,
  captchaID,
  captcha,
  confirmation2FA
) {
  let resp = await sendRecv({
    Command: daemonRequests.SessionNew,
    AccountID: accountID,
    Password: password,
    ForceLogin: force,
    CaptchaID: captchaID,
    Captcha: captcha,
    Confirmation2FA: confirmation2FA,
  });

  if (resp.APIStatus === API_SUCCESS) commitSession(resp.Session);

  // Returning whole response object (even in case of error)
  // it contains details about error
  return resp;
}

async function Logout(
  needToResetSettings,
  needToDisableFirewall,
  isCanDeleteSessionLocally
) {
  const isExpectedAccountToBeLoggedIn =
    store.state.settings.isExpectedAccountToBeLoggedIn;

  try {
    store.commit("settings/isExpectedAccountToBeLoggedIn", false);
    await sendRecv({
      Command: daemonRequests.SessionDelete,
      NeedToResetSettings: needToResetSettings,
      NeedToDisableFirewall: needToDisableFirewall,
      IsCanDeleteSessionLocally: isCanDeleteSessionLocally,
    });
  } catch (e) {
    // A post-logout settings error can arrive after the session was cleared.
    if (isExpectedAccountToBeLoggedIn && store.getters["account/isLoggedIn"])
      store.commit("settings/isExpectedAccountToBeLoggedIn", true);
    throw e;
  }

  if (needToResetSettings === true) {
    doResetSettings();
  }
}

async function SessionStatus() {
  return await sendRecv({ Command: daemonRequests.SessionStatus });
}

async function GetAppUpdateInfo(appUpdateType) {
  try {
    let apiAlias = "";
    let apiAliasSign = "";

    if (appUpdateType === AppUpdateInfoType.Manual) {
      switch (Platform()) {
        case PlatformEnum.Windows:
          apiAlias = "updateInfo_manual_Windows";
          apiAliasSign = "updateSign_manual_Windows";
          break;
        case PlatformEnum.macOS:
          apiAlias = "updateInfo_manual_macOS";
          apiAliasSign = "updateSign_manual_macOS";
          break;
        case PlatformEnum.Linux:
          apiAlias = "updateInfo_manual_Linux";
          break;
      }
    } else if (appUpdateType === AppUpdateInfoType.Beta) {
      switch (Platform()) {
        case PlatformEnum.Windows:
          apiAlias = "updateInfo_beta_Windows";
          apiAliasSign = "updateSign_beta_Windows";
          break;
        case PlatformEnum.macOS:
          apiAlias = "updateInfo_beta_macOS";
          apiAliasSign = "updateSign_beta_macOS";
          break;
        case PlatformEnum.Linux:
          apiAlias = "updateInfo_beta_Linux";
          break;
      }
    } else {
      switch (Platform()) {
        case PlatformEnum.Windows:
          apiAlias = "updateInfo_Windows";
          apiAliasSign = "updateSign_Windows";
          break;
        case PlatformEnum.macOS:
          apiAlias = "updateInfo_macOS";
          apiAliasSign = "updateSign_macOS";
          break;
        case PlatformEnum.Linux:
          // For Linux it is not required to get update signature
          // because are not perform automatic update for Linux.
          // We just notifying users about new update available.
          // Info:
          //    Linux update is based on Linux repository (standard way for linux platforms)
          //    (all binaries are signed by PGP key)
          //apiAliasSign = "updateSign_Linux";
          apiAlias = "updateInfo_Linux";
          break;
      }
    }

    if (!apiAlias && !apiAliasSign) throw new Error("Unsupported platform");

    let updateInfoResp = await sendRecv({
      Command: daemonRequests.APIRequest,
      APIPath: apiAlias,
    });

    let updateInfoSignResp = null;
    if (apiAliasSign) {
      updateInfoSignResp = await sendRecv({
        Command: daemonRequests.APIRequest,
        APIPath: apiAliasSign,
      });
    }

    let respRaw = null;
    let signRespRaw = null;
    if (updateInfoResp) respRaw = updateInfoResp.ResponseData;
    if (updateInfoSignResp) signRespRaw = updateInfoSignResp.ResponseData;

    return {
      updateInfoRespRaw: respRaw,
      updateInfoSignRespRaw: signRespRaw,
    };
  } catch (e) {
    console.error("Failed to check latest update info: ", e);
  }
  return null;
}

var _geoLookupLastRequestId = 0;
async function GeoLookup() {
  // Save unique 'requestID'.
  // If there are already any 'doGeoLookup()' in progress - they will be stopped due to new
  _geoLookupLastRequestId += 1;

  // mark 'Checking geolookup...'
  store.commit("isRequestingLocation", true);
  store.commit("isRequestingLocationIPv6", true);

  // erase all known locations
  store.commit("location", null);
  store.commit("locationIPv6", null);

  // IPv4 request...
  doGeoLookup(_geoLookupLastRequestId);
  // IPv6 request ...
  doGeoLookup(_geoLookupLastRequestId, true);
}

async function doGeoLookup(requestID, isIPv6, isRetryTry) {
  if (isIPv6 == undefined) isIPv6 = false;

  let ipVerStr = isIPv6 ? "(IPv6)" : "(IPv4)";

  // Determining the properties names (according to 'isIPv6' parameter)
  let propName_Location = isIPv6 == true ? "locationIPv6" : "location";
  let propName_IsRequestingLocation =
    isIPv6 == true ? "isRequestingLocationIPv6" : "isRequestingLocation";

  // Function returns 'true' then we received location info in disconnected state
  let isRealGeoLocationCheck = function () {
    return (
      store.state.vpnState.connectionState === VpnStateEnum.DISCONNECTED ||
      store.getters["vpnState/isPaused"]
    );
  };

  // Set correct geo-lookup IPvX view based on the data which is already exists
  // (e.g. if there is no IPv6 data but IPv4 is already exists -> switch to IPv4 view)
  let setCorrectGeoIPView = function () {
    const isIPv6View = store.state.uiState.isIPv6View;
    if (
      isIPv6View === true &&
      !store.state.locationIPv6 &&
      store.state.location
    )
      store.commit("uiState/isIPv6View", false);
    else if (
      isIPv6View === false &&
      !store.state.location &&
      store.state.locationIPv6
    )
      store.commit("uiState/isIPv6View", true);
  };

  let retLocation = null;
  let isRealGeoLocationOnStart = isRealGeoLocationCheck();

  // mark 'Checking geolookup...'
  store.commit(propName_IsRequestingLocation, true);

  // To run new location request - the location info should be empty
  // Otherwise - skip this request (since location already known)
  if (store.state[propName_Location] != null) {
    // un-mark 'Checking geolookup...'
    store.commit(propName_IsRequestingLocation, false);
    log.info(`The ${ipVerStr} location already defined`);
    return;
  }
  if (requestID != _geoLookupLastRequestId) {
    // un-mark 'Checking geolookup...'
    store.commit(propName_IsRequestingLocation, false);
    log.info("New API 'geo-lookup' request detected. Skipping current.");
    return;
  }

  let doNotRetry = false;
  // DO REQUEST ...
  try {
    let resp = await sendRecv({
      Command: daemonRequests.APIRequest,
      APIPath: "geo-lookup",
      IPProtocolRequired: isIPv6 ? 2 : 1, // IPvAny = 0, IPv4 = 1, IPv6 = 2
    });

    if (requestID !== _geoLookupLastRequestId) return;
    if (resp.Error !== "") {
      log.warn(`API 'geo-lookup' error: ${ipVerStr} ${resp.Error}`);

      setCorrectGeoIPView();

      const errStr = resp.Error.toLowerCase();
      // check error: if no route OR no protocol support - no sense to retry new requests
      if (
        // TODO! necessary to avoid checking text description of the golang errors
        errStr.includes("no ipv6 support") ||
        errStr.includes("no route to host")
      )
        doNotRetry = true;
    } else {
      if (isRealGeoLocationOnStart != isRealGeoLocationCheck()) {
        log.warn(`Skip geo-lookup result ${ipVerStr} (conn. state changed)`);
      } else {
        // {"ip_address":"","isp":"","organization":"","country":"","country_code":"","city":"","latitude": 0.0,"longitude":0.0,"isIvpnServer":false}
        retLocation = JSON.parse(`${resp.ResponseData}`);
        if (!retLocation || !retLocation.latitude || !retLocation.longitude) {
          log.warn(`API ERROR: bad geo-lookup response`);
          retLocation = null;
        } else {
          retLocation.isRealLocation = isRealGeoLocationOnStart;
          log.info("API: 'geo-lookup' success.");
          store.commit(propName_Location, retLocation);

          setTimeout(() => {
            setCorrectGeoIPView();
          }, 2000);
        }
      }
    }
  } catch (e) {
    log.warn(`geo-lookup error ${ipVerStr}`, e.toString());
    setCorrectGeoIPView();
  } finally {
    if (requestID === _geoLookupLastRequestId) store.commit(propName_IsRequestingLocation, false);
  }

  if (doNotRetry == false && retLocation == null && !isRetryTry) {
    for (let r = 1; r <= 3; r++) {
      // if there already new request available - skip executing current request
      if (requestID != _geoLookupLastRequestId) {
        log.info("New API 'geo-lookup' request detected. Skipping current");
        break;
      }

      log.warn(`Geo-lookup request failed ${ipVerStr}. Retrying (${r})...`);

      let promise = new Promise((resolve) => {
        store.commit(propName_IsRequestingLocation, true); // mark 'Checking geolookup...'
        setTimeout(() => {
          if (requestID !== _geoLookupLastRequestId) {
            resolve(null);
            return;
          }
          resolve(doGeoLookup(requestID, isIPv6, true));
        }, r * 1000);
      });

      retLocation = await promise;
      if (retLocation != null) break;
    }
  }
  return retLocation;
}

async function ServersUpdateRequest() {
  send({
    Command: daemonRequests.GetServers,
    RequestServersUpdate: true, //Force to update servers from the backend (locations, hosts and hosts load)
  });
}

let pingServersPromise = null;
async function PingServers() {
  const p = pingServersPromise;
  if (p) {
    console.debug("Pinging already in progress. Waiting...");
    return await p;
  }

  let ret = null;
  store.commit("vpnState/isPingingServers", true);
  try {
    pingServersPromise = sendRecv(
      {
        Command: daemonRequests.PingServers,
        TimeOutMs: PingServersTimeoutMs,
        VpnTypePrioritization: true,
        VpnTypePrioritized: store.state.settings.vpnType,
      }
    );

    ret = await pingServersPromise;
  } finally {
    pingServersPromise = null;
    store.commit("vpnState/isPingingServers", false);
  }
  return ret;
}

async function CheckAccessiblePorts(portsToCheck) {
  // if ports to ckeck is not defined - test only ports applicable for current selected protocol
  if (!portsToCheck) {
    let portsToCheckNormalised = store.getters["vpnState/connectionPorts"];
    portsToCheck = [];
    // we have to convert port objects to required format
    for (let p of portsToCheckNormalised) {
      portsToCheck.push({
        port: p.port,
        type: p.type == PortTypeEnum.UDP ? "UDP" : "TCP",
      });
    }
  }

  await sendRecv({
    Command: daemonRequests.CheckAccessiblePorts,
    PortsToTest: portsToCheck,
  });
}

async function GetDiagnosticLogs() {
  let logs = await sendRecv({ Command: daemonRequests.GenerateDiagnostics });

  // remove internal protocol variables
  delete logs.Command;
  delete logs.Idx;

  return logs;
}

async function NotifyDaemonConnectionSettings() {
  try {
    const paramsObj = InitConnectionParamsObject();
    await sendRecv({ Command: daemonRequests.ConnectSettings, Params: paramsObj });
  } catch {
    log.warn("Unable to synchronize connection settings with the daemon");
  }
}

// The 'Connect' method increasing this value at the method beginning and then checks this value before sending request to a daemon:
//  if the value is not equal to the value at method beginning - do not send 'Connect' request to the daemon.
// (this can happen when 'Disconnect' called OR new call of 'Connect' method)
let connectionRequestId = 0;

// Only a fresh health poll may move an existing session. Never reconnect a
// paused/disconnected account or treat authentication errors as node outages.
let lastSwitch = 0;
if (['win32', 'darwin', 'linux'].includes(process.platform)) {
  store.watch(state => state.vpnState.nodeHealth, nodes => {
    const { settings, vpnState } = store.state;
    const info = vpnState.connectionInfo;
    const account = store.state.account.accountStatus;
    if (!settings.smartSwitch || !info || info.IsPaused || !nodes ||
        !account?.Active || (account.ActiveUntil > 0 && account.ActiveUntil * 1000 <= Date.now()) ||
        vpnState.connectionState !== VpnStateEnum.CONNECTED ||
        info.VpnType !== settings.vpnType || !store.getters['vpnState/isAccountStatusKnown'] ||
        !store.getters['account/isLoggedIn'] || Date.now() - lastSwitch < 120000) return;
    const host = settings.serverEntry?.hosts?.find(item => item.host === info.ServerIP);
    if (!host || (settings.serverEntryHostId && settings.serverEntryHostId !== HostId(host))) return;
    const alternate = healthyAlternative({ ...settings, serverEntryHostId: HostId(host) },
      store.getters['vpnState/usableActiveServers'], nodes, store.getters['account/isPremiumAccount'],
      store.getters['vpnState/funcGetPing'], store.getters['settings/getPort']);
    if (!alternate || alternate.host.host === info.ServerIP) return;
    lastSwitch = Date.now();
    void Connect(alternate).catch(() => RequestVPNState().catch(() => {}));
  });
}

async function Connect(healthTarget = null) {
  const connectID = ++connectionRequestId;

  let settings = store.state.settings;

  // Switching the UI to the 'connecting' view
  // Important! This put UI in un-synchronized state with the real state of the daemon!
  //            Normally we are updating VPN state after connection/disconnection.
  //            But in case of any problems - we have to request VPN status manually (to synchronize the VPN state in UI with the daemon state)
  store.commit("vpnState/connectionState", VpnStateEnum.CONNECTING);

  // In case of "fastest server" or "random server" -> update entry-/exit- servers
  try {
    const isRandomExitSvr = store.getters["settings/isRandomExitServer"];

    // Function to filter applicable multi-hop servers: exclude servers from same Country/ISP
    const filterSvrsExcludeSameCountryIsp = function (servers, svr) {
      if (!servers) return servers;
      let tmpSvrs = servers.filter(
        (s) => s.country_code !== svr.country_code && s.isp !== svr.isp
      );
      if (tmpSvrs.length == 0) return servers; // fallback (if filtered list is empty)
      return tmpSvrs;
    };

    // ENTRY SERVER
    if (healthTarget) {
      store.dispatch('settings/serverEntry', healthTarget.location);
      store.commit('settings/serverEntryHostId', HostId(healthTarget.host));
      store.commit('settings/serverEntryHostIsAuto', true);
    } else if (store.getters["settings/isFastestServer"]) {
      const funcGetPing = store.getters["vpnState/funcGetPing"];
      // looking for fastest server
      let fastest = store.getters["vpnState/fastestServer"];
      if (fastest == null || funcGetPing(fastest) == null) {
        // request servers ping
        console.log(
          "Connect to fastest server (fastest server not defined). Pinging servers..."
        );

        try {
          // Try to ping servers
          await PingServers();
        } catch (e) {
          console.error(e);
        }

        // fastestServer returns: the server with the lowest latency
        // (looking for the active servers that have latency info)
        // If there is no latency info for any server:
        // - return the nearest server (if geolocation info is known)
        // - else: return the currently selected server (if applicable)
        // - else: return the first server in the list (as a fallback)
        fastest = store.getters["vpnState/fastestServer"];
      }
      if (fastest != null) store.dispatch("settings/serverEntry", fastest);
    } else if (store.getters["settings/isRandomServer"]) {
      // random server
      let servers = store.getters["vpnState/activeServers"];
      if (!isRandomExitSvr) {
        servers = filterSvrsExcludeSameCountryIsp(servers, settings.serverExit);
      }
      let randomIdx = Math.floor(Math.random() * Math.floor(servers.length));
      store.dispatch("settings/serverEntry", servers[randomIdx]);
    }

    // EXIT SERVER
    if (isRandomExitSvr) {
      const servers = store.getters["vpnState/activeServers"];
      const exitServers = filterSvrsExcludeSameCountryIsp(
        servers,
        settings.serverEntry
      );
      const randomIdx = Math.floor(
        Math.random() * Math.floor(exitServers.length)
      );
      store.dispatch("settings/serverExit", exitServers[randomIdx]);
    }

    // Free account: never connect to a server or host it cannot use (e.g. one kept
    // while it was in use when the plan ended). Every connect passes here (tray,
    // map, a reconnect after a settings change); no change for a Premium account.
    store.dispatch("settings/ensureUsableServers", { beforeConnect: true });
    if (connectID === connectionRequestId && settings.smartSwitch && !healthTarget &&
        store.getters['vpnState/isAccountStatusKnown']) {
      const alternate = healthyAlternative(settings, store.getters['vpnState/usableActiveServers'],
        store.state.vpnState.nodeHealth, store.getters['account/isPremiumAccount'],
        store.getters['vpnState/funcGetPing'], store.getters['settings/getPort']);
      if (alternate) {
        store.dispatch('settings/serverEntry', alternate.location);
        store.commit('settings/serverEntryHostId', HostId(alternate.host));
        store.commit('settings/serverEntryHostIsAuto', true);
      }
    }
  } catch (e) {
    console.error("Failed to connect: ", e);
    // We have to request VPN status manually (to synchronize the VPN state in UI with the daemon state)
    await RequestVPNState();
    return;
  }

  if (connectID != connectionRequestId) {
    console.log("Connection request cancelled");
    return;
  }

  const connection = socket;
  try {
    await sendRecv({ Command: daemonRequests.Connect, Params: InitConnectionParamsObject() });
  } catch (error) {
    if (connectID === connectionRequestId && connection && connection === socket && !connection.destroyed) {
      void RequestVPNState().catch(() => log.warn("VPN state unavailable after connect failed"));
    }
    throw error;
  }
}

async function RequestVPNState() {
  await sendRecv({
    Command: daemonRequests.GetVPNState,
  });
}

async function Disconnect() {
  // Just to cancel current connection request (if we are preparing for connection now)
  ++connectionRequestId;

  if (store.state.vpnState.connectionState === VpnStateEnum.CONNECTED)
    store.commit("vpnState/connectionState", VpnStateEnum.DISCONNECTING);

  const connection = socket;
  try {
    await sendRecv({ Command: daemonRequests.Disconnect }, [daemonResponses.DisconnectedResp]);
  } catch (error) {
    if (connection && connection === socket && !connection.destroyed &&
        store.state.vpnState.connectionState === VpnStateEnum.DISCONNECTING) {
      void RequestVPNState().catch(() => log.warn("VPN state unavailable after disconnect failed"));
    }
    throw error;
  }
}

async function PauseConnection(pauseSeconds) {
  if (pauseSeconds == null) return;
  const vpnState = store.state.vpnState;
  if (vpnState.connectionState !== VpnStateEnum.CONNECTED) return;

  store.commit("uiState/isPauseResumeInProgress", true); // value resets to 'false' when ConnectedResp/DisconnectedResp received
  try {
    await sendRecv({ Command: daemonRequests.PauseConnection, Duration: pauseSeconds });
  } catch (error) {
    store.commit("uiState/isPauseResumeInProgress", false);
    throw error;
  }
}

async function ResumeConnection() {
  if (!store.getters["vpnState/isPaused"]) return;

  store.commit("uiState/isPauseResumeInProgress", true); // value resets to 'false' when ConnectedResp/DisconnectedResp received
  try {
    await sendRecv({ Command: daemonRequests.ResumeConnection });
  } catch (error) {
    store.commit("uiState/isPauseResumeInProgress", false);
    throw error;
  }
}

function throwIfForbiddenToEnableFirewall() {
  if (store.getters["vpnState/isPaused"])
    throw Error("Please, resume connection first to enable Firewall");
}

async function EnableFirewall(enable) {
  if (store.state.vpnState.firewallState.IsPersistent === true) {
    console.error("Not allowed to change firewall state in Persistent mode");
    return;
  }
  if (enable === true) {
    throwIfForbiddenToEnableFirewall();
  }

  await sendRecv({
    Command: daemonRequests.KillSwitchSetEnabled,
    IsEnabled: enable,
  });
}

async function KillSwitchGetStatus() {
  await sendRecv({
    Command: daemonRequests.KillSwitchGetStatus,
  });
}
async function KillSwitchSetAllowApiServers(IsAllowApiServers) {
  await sendRecv({
    Command: daemonRequests.KillSwitchSetAllowApiServers,
    IsAllowApiServers,
  });
}

async function KillSwitchSetAllowLANMulticast(AllowLANMulticast) {
  await sendRecv({
    Command: daemonRequests.KillSwitchSetAllowLANMulticast,
    AllowLANMulticast,
  });
}
async function KillSwitchSetAllowLAN(AllowLAN) {
  await sendRecv({
    Command: daemonRequests.KillSwitchSetAllowLAN,
    AllowLAN,
  });
}
async function KillSwitchSetIsPersistent(IsPersistent) {
  if (IsPersistent === true) {
    throwIfForbiddenToEnableFirewall();
  }
  await sendRecv({
    Command: daemonRequests.KillSwitchSetIsPersistent,
    IsPersistent,
  });
}

async function KillSwitchSetUserExceptions(userExceptions) {
  await sendRecv({
    Command: daemonRequests.KillSwitchSetUserExceptions,
    UserExceptions: userExceptions,
    FailOnParsingError: true,
  });
}

async function SplitTunnelGetStatus() {
  let ret = await sendRecv(
    {
      Command: daemonRequests.SplitTunnelGetStatus,
    }
  );
  return ret;
}

// macOS only: reports the Split Tunnel system extension/session state, as
// observed by the addon (ui/addons/split-tunnel-macos), so the daemon can
// keep SplitTunnelStatus.NoFuncReason authoritative.
async function SplitTunnelMacExtensionState(isReady, reason) {
  await sendRecv({
    Command: daemonRequests.SplitTunnelMacExtensionState,
    IsReady: isReady === true,
    Reason: reason || "",
  });
}
async function SplitTunnelSetConfig(
  IsEnabled,
  IsInversed,
  IsAnyDns,
  IsAllowWhenNoVpn,
  doReset
) {
  let stCfg = store.state.vpnState.splitTunnelling;
  if (stCfg) {
    if (IsEnabled == null) IsEnabled = stCfg.IsEnabled;
    if (IsInversed == null) IsInversed = stCfg.IsInversed;
    if (IsAnyDns == null) IsAnyDns = stCfg.IsAnyDns;
    if (IsAllowWhenNoVpn == null) IsAllowWhenNoVpn = stCfg.IsAllowWhenNoVpn;
  }

  await sendRecv({
    Command: daemonRequests.SplitTunnelSetConfig,
    IsEnabled,
    IsInversed,
    IsAnyDns,
    IsAllowWhenNoVpn,
    Reset: doReset === true,
  });

  // update Geo-lookup info (since it can be changed by Split Tunneling)
  setTimeout(async () => {
    try {
      await GeoLookup();
    } catch (e) {
      console.error(e);
    }
  }, 0);
}

async function SplitTunnelAddApp(execCmd, funcShowMessageBox) {
  let ret = await sendRecv(
    {
      Command: daemonRequests.SplitTunnelAddApp,
      Exec: execCmd,
    }
  );

  if (ret != null && ret.Command != daemonResponses.ErrorResp) {
    // save info about added app into "apps favorite list"
    store.dispatch("settings/saveAddedAppCounter", execCmd);
  }

  // Description of Split Tunneling commands sequence to run the application:
  //	[client]					          [daemon]
  //	SplitTunnelAddApp		    ->
  //							            <-	windows:	types.EmptyResp (success)
  //							            <-	linux:		types.SplitTunnelAddAppCmdResp (some operations required on client side)
  //	<windows: done>
  // 	<execute shell command: types.SplitTunnelAddAppCmdResp.CmdToExecute and get PID>
  //  SplitTunnelAddedPidInfo	->
  // 							            <-	types.EmptyResp (success)

  if (ret != null && ret.Command == daemonResponses.EmptyResp) {
    // (Windows) Success
    return;
  }

  if (ret.Command != daemonResponses.SplitTunnelAddAppCmdResp)
    throw new Error("Unexpected response");

  if (ret != null && ret.Command == daemonResponses.SplitTunnelAddAppCmdResp) {
    if (Platform() != PlatformEnum.Linux) {
      throw new Error(
        "Launching external commands in the Split Tunnel environment is not supported for this platform"
      );
    }

    if (ret.IsAlreadyRunning && funcShowMessageBox) {
      let warningMes = ret.IsAlreadyRunningMessage;
      if (!warningMes || warningMes.length <= 0) {
        // Note! Normally, this message will be never used. The text will come from daemon in 'IsAlreadyRunningMessage'
        warningMes =
          "It appears the application is already running. Some applications must be closed before launching them in the Split Tunneling environment or they may not be excluded from the VPN tunnel.";
      }

      let msgBoxConfig = {
        type: "question",
        message: "Do you really want to launch the application?",
        detail: warningMes,
        buttons: ["Cancel", "Launch"],
      };
      let action = await funcShowMessageBox(msgBoxConfig);
      if (action.response == 0) {
        return;
      }
    }

    try {
      let XDG_CURRENT_DESKTOP = process.env["ORIGINAL_XDG_CURRENT_DESKTOP"];
      if (!XDG_CURRENT_DESKTOP)
        XDG_CURRENT_DESKTOP = process.env["XDG_CURRENT_DESKTOP"];

      //-------------------
      // For a security reasons, we are not using SplitTunnelAddAppCmdResp.CmdToExecute command
      // Instead, use hardcoded binary path to execute '/usr/bin/ovpnplus'
      let eaaArgs = "";
      if (ParanoidModeSecret) {
        eaaArgs = `-eaa_hash '${ParanoidModeSecret}' `;
      }
      let shellCommandToRun = `/usr/bin/ovpnplus exclude  ${eaaArgs}${execCmd}`;

      var exec = require("child_process").exec;
      let child = exec(shellCommandToRun, {
        env: {
          ...process.env,
          XDG_CURRENT_DESKTOP: XDG_CURRENT_DESKTOP,
          // Inform CLI that it started by the UI
          // The CLI will skip sending 'SplitTunnelAddApp' in this case
          IVPN_STARTED_BY_PARENT: "IVPN_UI",
        },
      });
      //-------------------
      //var spawn = require("child_process").spawn;
      //let child = spawn("/usr/bin/ovpnplus", ["exclude", execCmd], {
      //  detached: true,
      //  env: {
      //    ...process.env,
      //    XDG_CURRENT_DESKTOP: XDG_CURRENT_DESKTOP,
      //    // Inform CLI that it started by the UI
      //    // The CLI will skip sending 'SplitTunnelAddApp' in this case
      //    IVPN_STARTED_BY_PARENT: "IVPN_UI",
      //  },
      //});
      //// do not exit child process when parent application stops
      //child.unref();
      //-------------------

      console.log(
        "Started command in Split Tunnel environment: PID=",
        child.pid
      );

      // No necessary to send 'SplitTunnelAddedPidInfo'
      // It will ne sent by '/usr/bin/ovpnplus'
      //    await sendRecv({
      //      Command: daemonRequests.SplitTunnelAddedPidInfo,
      //      Pid: child.pid,
      //      Exec: execCmd,
      //      CmdToExecute: shellCommandToRun,
      //});
    } catch (e) {
      console.error(e);
    }
  }
}

async function SplitTunnelRemoveApp(Pid, Exec) {
  await sendRecv({
    Command: daemonRequests.SplitTunnelRemoveApp,
    Pid,
    Exec,
  });
}

async function GetInstalledApps() {
  try {
    let extraArgsJson = "";
    if (Platform() == PlatformEnum.Windows) {
      // Windows
      let appData = process.env["APPDATA"];
      if (appData)
        extraArgsJson = JSON.stringify({ WindowsEnvAppdata: appData });
    } else if (Platform() == PlatformEnum.Linux) {
      // Linux

      let XDG_CURRENT_DESKTOP = process.env["ORIGINAL_XDG_CURRENT_DESKTOP"];
      if (!XDG_CURRENT_DESKTOP)
        XDG_CURRENT_DESKTOP = process.env["XDG_CURRENT_DESKTOP"];

      // get icons theme name
      let iconsThemeName = "";
      try {
        var execSync = require("child_process").execSync;
        let envs = { ...process.env, XDG_CURRENT_DESKTOP: XDG_CURRENT_DESKTOP };
        iconsThemeName = execSync(
          "/usr/bin/gsettings get org.gnome.desktop.interface icon-theme",
          { env: envs }
        )
          .toString()
          .trim()
          .replace(/^'/, "")
          .replace(/'$/, "");
      } catch (e) {
        console.error(e);
      }

      // get environment variables

      if (config.IsDebug()) {
        XDG_CURRENT_DESKTOP = "ubuntu:GNOME";
      }

      let XDG_DATA_DIRS = process.env["XDG_DATA_DIRS"];
      let HOME = process.env["HOME"];
      extraArgsJson = JSON.stringify({
        IconsTheme: iconsThemeName,
        EnvVar_XDG_CURRENT_DESKTOP: XDG_CURRENT_DESKTOP,
        EnvVar_XDG_DATA_DIRS: XDG_DATA_DIRS,
        EnvVar_HOME: HOME,
      });
    } else if (Platform() == PlatformEnum.macOS) {
      // macOS: the daemon runs as root, so it can only enumerate '~/Applications'
      // if the user's home directory is passed to it.
      extraArgsJson = JSON.stringify({ EnvVar_HOME: process.env["HOME"] });
    }

    const responseTimeoutMs = 25 * 1000;
    let appsResp = await sendRecv(
      {
        Command: daemonRequests.GetInstalledApps,
        ExtraArgsJSON: extraArgsJson,
      },
      null,
      responseTimeoutMs
    );

    if (appsResp == null) {
      return null;
    }

    // save info about iunstalled apps
    store.commit("allInstalledApps", appsResp.Apps);

    return appsResp.Apps;
  } catch (e) {
    console.error("GetInstalledApps failed: ", e);
    return null;
  }
}

async function GetAppIcon(binaryPath) {
  if (store.state.vpnState.splitTunnelling.IsCanGetAppIconForBinary !== true) {
    return null;
  }
  try {
    let resp = await sendRecv({
      Command: daemonRequests.GetAppIcon,
      AppBinaryPath: binaryPath,
    });

    if (resp == null) {
      return null;
    }

    return resp.AppIcon;
  } catch (e) {
    console.error("GetAppIcon failed: ", e);
    return null;
  }
}

async function SetDNS(draft) {
  let Dns = { Servers: [] };

  if (draft ? draft.custom : store.state.settings.dnsIsCustom) {
    Dns = draft ? draft.config : store.state.settings.dnsCustomCfg;
  }

  let at = store.state.settings.antiTracker;

  // send change-request
  await sendRecv({
    Command: daemonRequests.SetAlternateDns,
    Dns,
    AntiTracker: at, // anti-tracker metadata (when enabled: has higher priority than 'Dns')
  });
  if (draft) {
    store.commit("settings/dnsCustomCfg", draft.config);
    store.commit("settings/dnsIsCustom", draft.custom);
  }
}

import { GetSystemDohConfigurations } from "@/helpers/main_dns";
async function RequestDnsPredefinedConfigs() {
  //await sendRecv({
  //  Command: daemonRequests.GetDnsPredefinedConfigs,
  //});
  let retCfgs = await GetSystemDohConfigurations();
  if (retCfgs) store.commit(`dnsPredefinedConfigurations`, retCfgs);
  else store.commit(`dnsPredefinedConfigurations`, []);
}

async function SetUserPrefs(userPrefs) {
  if (!userPrefs) return;

  await sendRecv({
    Command: daemonRequests.SetUserPreferences,
    UserPrefs: userPrefs,
  });
}

async function SetAutoconnectOnLaunch(
  enable,
  isApplicableByDaemonInBackground
) {
  if (enable != null && enable != undefined) {
    await sendRecv({
      Command: daemonRequests.SetPreference,
      Key: "autoconnect_on_launch",
      Value: `${enable}`,
    });
  }

  if (
    isApplicableByDaemonInBackground != null &&
    isApplicableByDaemonInBackground != undefined
  ) {
    await sendRecv({
      Command: daemonRequests.SetPreference,
      Key: "autoconnect_on_launch_daemon",
      Value: `${isApplicableByDaemonInBackground}`,
    });
  }
}

async function SetLogging(enable) {
  const Key = "enable_logging";
  let Value = `${enable}`;

  await sendRecv({
    Command: daemonRequests.SetPreference,
    Key,
    Value,
  });
}

async function WgRegenerateKeys() {
  await sendRecv({
    Command: daemonRequests.WireGuardGenerateNewKeys,
  });
}

async function WgSetKeysRotationInterval(intervalSec) {
  await sendRecv({
    Command: daemonRequests.WireGuardSetKeysRotationInterval,
    Interval: intervalSec,
  });
}

async function SetWiFiSettings(wifiSettings) {
  await sendRecv({
    Command: daemonRequests.WiFiSettings,
    Params: wifiSettings,
  });
}

async function GetWiFiAvailableNetworks() {
  await sendRecv({
    Command: daemonRequests.WiFiAvailableNetworks,
  });
}

async function RequestWiFiCurrentNetwork() {
  await send({
    Command: daemonRequests.WiFiCurrentNetwork,
  });
}

function paranoidModePasswordHash(password) {
  if (!password) return "";
  var pbkdf2 = require("pbkdf2");
  let hash = pbkdf2.pbkdf2Sync(password, "", 4096, 64, "sha256");
  return hash.toString("base64");
}

async function SetParanoidModePassword(newPassword, oldPassword) {
  if (!newPassword && !oldPassword) {
    // to disable PM the 'newPassword' must be empty. But we need 'oldPassword' instead
    throw "Actual password not defined";
  }

  newPassword = paranoidModePasswordHash(newPassword);
  oldPassword = paranoidModePasswordHash(oldPassword);

  ParanoidModeSecret = oldPassword;
  if (!ParanoidModeSecret) ParanoidModeSecret = newPassword;

  await sendRecv({
    Command: daemonRequests.ParanoidModeSetPasswordReq,
    NewSecret: newPassword,
    ProtocolSecret: oldPassword,
  });

  ParanoidModeSecret = newPassword;
}

async function SetLocalParanoidModePassword(password) {
  if (!password) throw "Password is empty";

  password = paranoidModePasswordHash(password);

  await sendRecv({
    Command: daemonRequests.EmptyReq,
    ProtocolSecret: password,
  });

  ParanoidModeSecret = password;
  store.commit("uiState/isParanoidModePasswordView", false);
}

export default {
  AppUpdateInfoType,

  RegisterMsgBoxFunc,
  ConnectToDaemon,

  GetDiagnosticLogs,

  Login,
  Logout,
  SessionStatus,

  GetAppUpdateInfo,

  GeoLookup,
  PingServers,
  CheckAccessiblePorts,
  ServersUpdateRequest,
  KillSwitchGetStatus,

  Connect,
  Disconnect,
  PauseConnection,
  ResumeConnection,

  EnableFirewall,
  KillSwitchSetAllowApiServers,
  KillSwitchSetAllowLANMulticast,
  KillSwitchSetAllowLAN,
  KillSwitchSetIsPersistent,
  KillSwitchSetUserExceptions,

  SplitTunnelGetStatus,
  SplitTunnelSetConfig,
  SplitTunnelAddApp,
  SplitTunnelRemoveApp,
  SplitTunnelMacExtensionState,
  GetInstalledApps,
  GetAppIcon,

  SetDNS,
  RequestDnsPredefinedConfigs,

  SetUserPrefs,

  SetAutoconnectOnLaunch,
  SetLogging,
  WgRegenerateKeys,
  WgSetKeysRotationInterval,

  GetWiFiAvailableNetworks,
  SetWiFiSettings,
  RequestWiFiCurrentNetwork,

  SetParanoidModePassword,
  SetLocalParanoidModePassword,
};
