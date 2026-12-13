// The macOS package owns the root service and launchd starts it at boot.
// A renderer must never supply an executable or a command to a root helper.
import { existsSync } from 'node:fs';
import { dialog } from 'electron';

const installed = () => existsSync('/Library/LaunchDaemons/com.ovpnplus.agent.plist') &&
  existsSync('/Library/PrivilegedHelperTools/com.ovpnplus.agent/OVPNPlus Agent');

export default {
  InstallDaemonIfRequired(_started, done) {
    if (!installed()) {
      dialog.showErrorBox('OVPNPlus service is missing',
        'Run the OVPNPlus installer package and reopen the app. A Mac administrator must approve the installation.');
    }
    done(installed() ? 1 : -1);
  },
  IsDaemonInstallationRequired(done) { done(installed() ? 1 : 0); },
  TryStartDaemon(done) { done?.(installed() ? 0 : -1); }
};
