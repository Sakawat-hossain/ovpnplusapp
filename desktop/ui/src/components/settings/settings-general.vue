<template>
  <div>
    <div class="settingsTitle" tabindex="0">{{ $t('GENERAL SETTINGS') }}</div>

    <div class="param" :title="isLaunchAtLoginDisableBlockerInfo" tabindex="0">
      <input 
        type="checkbox"
        id="launchAtLogin"
        v-model="isLaunchAtLogin"
        :disabled="
          isLaunchAtLogin == null || isLaunchAtLoginDisableBlockerInfo != ''
        "
        @click="isLaunchAtLoginonClick"
      />
      <label class="defColor" for="launchAtLogin">{{ $t('Launch at login') }}</label>
    </div>

    <div class="param" v-show="!isLinux" tabindex="0">
      <input
        type="checkbox"
        id="showAppInSystemDock"
        v-model="showAppInSystemDock"
      />
      <label class="defColor" for="showAppInSystemDock"
        >{{ $t(isWindowsDesktop ? 'Show application icon in taskbar' : 'Show application icon in system dock') }}</label
      >
    </div>

    <div class="param" tabindex="0">
      <input type="checkbox" id="minimizeToTray" v-model="minimizeToTray" />
      <label class="defColor" for="minimizeToTray">{{ $t('Minimize to tray') }}</label>
      <div v-if="isLinux">
        <button
          class="noBordersBtn flexRow"
          title="Help"
          v-on:click="this.$refs.helpMinimizeToTrayLinux.showModal()"
        >
          <img src="@/assets/question.svg" />
        </button>
        <ComponentDialog ref="helpMinimizeToTrayLinux" header="Info">
          <div>
            <p>
              By enabling this parameter, the application will stay in memory
              after closing the window and it will be accessible only via the
              tray icon.
            </p>
            <p>
              <b>Caution:</b> Not all Linux desktop environments support
              displaying the application icon in the system tray.
            </p>
          </div>
        </ComponentDialog>
      </div>
    </div>

    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="connectSelectedMapLocation"
        v-model="connectSelectedMapLocation"
      />
      <label class="defColor" for="connectSelectedMapLocation"
        >{{ $t('Connect to location when selecting it on map screen') }}</label
      >
    </div>

    <div class="param" tabindex="0">
      <input type="checkbox" id="showHosts" v-model="showHosts" />
      <label class="defColor" for="showHosts"
        >{{ $t('Enable selection of individual servers in server selection list') }}</label
      >
    </div>

    <div v-if="desktopServices && $store.getters['account/isLoggedIn']" class="param">
      <input id="noticeAlerts" type="checkbox" :checked="pendingNotify ?? ($store.state.vpnState.desktopOptions.notify !== false)"
        :disabled="pendingNotify !== null || typeof $store.state.vpnState.desktopOptions.notify !== 'boolean'"
        @change="setNotifications($event.target.checked)" />
      <label for="noticeAlerts" class="defColor">{{ $t('Desktop notifications for service notices') }}</label>
    </div>
    <div v-if="notifyError" role="alert" class="description">{{ $t('Could not save notification settings. Try again.') }}</div>

    <div class="settingsBoldFont" tabindex="0">{{ $t('View:') }}</div>
    <div class="viewControls">
      <label class="defColor" for="colorTheme">{{ $t('Color theme:') }}</label>
      <select id="colorTheme" v-model="colorTheme">
        <option :value="colorThemeEnum.system" :key="colorThemeEnum.system">
          {{ $t('System default') }}
        </option>
        <option :value="colorThemeEnum.light" :key="colorThemeEnum.light">
          {{ $t('Light') }}
        </option>
        <option :value="colorThemeEnum.dark" :key="colorThemeEnum.dark">
          {{ $t('Dark') }}
        </option>
      </select>
      <template v-if="isCanShowTrayIconTheme">
        <label class="defColor" for="trayTheme">{{ $t('Tray icon:') }}</label>
        <select id="trayTheme" v-model="colorThemeTrayIcon">
          <option
            v-if="isCanShowTrayIconThemeAuto"
            :value="colorThemeTrayIconEnum.auto"
            :key="colorThemeTrayIconEnum.auto"
          >
            {{ $t('Auto') }}
          </option>
          <option
            :value="colorThemeTrayIconEnum.light"
            :key="colorThemeTrayIconEnum.light"
          >
            {{ $t('Light') }}
          </option>
          <option
            :value="colorThemeTrayIconEnum.dark"
            :key="colorThemeTrayIconEnum.dark"
          >
            {{ $t('Dark') }}
          </option>
        </select>
      </template>
      <template v-if="desktopServices">
        <label class="defColor" for="language">{{ $t('Display language') }}</label>
        <select id="language" v-model="language">
          <option value="system">{{ $t('Follow system') }}</option>
          <option value="en" lang="en">English</option>
          <option value="bn" lang="bn">বাংলা</option>
          <option value="zh" lang="zh">中文</option>
          <option value="ru" lang="ru">Русский</option>
          <option value="ar" lang="ar">العربية</option>
        </select>
      </template>
    </div>

    <!--
    <div v-if="isLinux && colorScheme === colorThemeEnum.system">
      <div class="description" style="margin-left: 0px;">
        When changing the system color theme, the new application color theme
        will be updated after reopening the application window.
      </div>
    </div> -->

    <div class="settingsBoldFont" tabindex="0">{{ $t('Autoconnect:') }}</div>
    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="connectOnLaunch"
        @click="isAutoconnectOnLaunchOnClick"
        v-model="isAutoconnectOnLaunch"
      />
      <label class="defColor" for="connectOnLaunch">{{ $t('On launch') }}</label>
    </div>

    <div
       tabindex="0"
       class="param"
      :title="
        isParanoidMode
          ? 'The option is not applicable when `Enhanced App Authentication` enabled'
          : ''
      "
    >
      <input
        :disabled="isAutoconnectOnLaunch === false || isParanoidMode === true"
        type="checkbox"
        id="connectOnLaunchDaemon"
        @click="isAutoconnectOnLaunchDaemonOnClick"
        v-model="isAutoconnectOnLaunchDaemon"
      />
      <label class="defColor" for="connectOnLaunchDaemon"
        >{{ $t('Allow background daemon to manage autoconnect') }}</label
      >

      <button
        class="noBordersBtn flexRow"
        title="Help"
        v-on:click="this.$refs.helpAutoconnectOnLaunchDaemon.showModal()"
      >
        <img src="@/assets/question.svg" />
      </button>
      <ComponentDialog ref="helpAutoconnectOnLaunchDaemon" header="Info">
        <div>
          <p>
            By enabling this feature the OVPNPlus daemon will manage the
            auto-connection function. This enables the VPN tunnel to startup as
            quickly as possible as the daemon is started early in the operating
            system boot process and before the OVPNPlus app (The GUI).
          </p>
        </div>
      </ComponentDialog>
    </div>

    <div class="settingsBoldFont" tabindex="0">{{ $t('On exit:') }}</div>
    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="quitWithoutConfirmation"
        v-model="quitWithoutConfirmation"
      />
      <label class="defColor" for="quitWithoutConfirmation"
        >{{ $t('Quit without confirmation when closing application') }}</label
      >
    </div>
    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="disconnect"
        v-model="disconnectOnQuit"
        :disabled="quitWithoutConfirmation === false"
      />
      <label class="defColor" for="disconnect"
        >{{ $t('Disconnect when closing application') }}</label
      >
    </div>

    <!-- TAB-view header (diagnostic) -->
    <div class="flexRow" style="margin-top: 15px">
      <button
        v-on:click="onDiagnosticViewGeneral"
        class="selectableButtonOff"
        v-bind:class="{ selectableButtonOn: diagnosticViewIsGeneral }"
      >
        {{ $t('Diagnostics') }}
      </button>
      <button
        v-if="!isLinux"
        v-on:click="onDiagnosticViewBeta"
        class="selectableButtonOff"
        v-bind:class="{ selectableButtonOn: diagnosticViewIsBeta }"
      >
        Beta
      </button>

      <button
        style="cursor: auto; flex-grow: 1"
        class="selectableButtonSeparator"
      ></button>
    </div>

    <div v-if="!isLinux" style="height: 6px" />
    <div style="margin-top: 2px">
      <!-- TAB-view (diagnostic): general -->
      <div v-if="diagnosticViewIsGeneral" class="flexRow" tabindex="0">
        <div class="param">
          <input type="checkbox" id="logging" v-model="logging" />
          <label class="defColor" for="logging">{{ $t('Allow logging') }}</label>
        </div>
        <div class="flexRowRestSpace"></div>

        <button
          class="settingsButton"
          v-on:click="onLogs"
          v-if="canViewDiagLogs"
        >
          {{ $t('Diagnostic logs ...') }}
        </button>
      </div>
      <!-- TAB-view (diagnostic): beta -->
      <div v-if="diagnosticViewIsBeta" class="flexRow" tabindex="0">
        <div>
          <div class="param">
            <input type="checkbox" id="beta" v-model="beta" />
            <label class="defColor" for="beta"
              >{{ $t('Notify beta version updates') }}</label
            >
          </div>
          <div class="description">
            Beta versions can break and change often
          </div>
        </div>

        <div class="flexRowRestSpace"></div>
      </div>
    </div>

    <!-- TOPMOST: Diagnostic logs 'dialog' -->
    <Teleport to="body" v-if="diagnosticLogsShown">
      <div id="diagnosticLogs">
        <ComponentDiagnosticLogs
          :onClose="
            (evtId) => {
              diagnosticLogsShown = false;
            }
          "
        />
      </div>
    </Teleport>
  </div>
</template>

<script>
import { ColorTheme, ColorThemeTrayIcon } from "@/store/types";
import ComponentDiagnosticLogs from "@/components/DiagnosticLogs.vue";
import { Platform, PlatformEnum } from "@/platform/platform";
import ComponentDialog from "@/components/component-dialog.vue";
const sender = window.ipcSender;

// VUE component
export default {
  components: {
    ComponentDiagnosticLogs,
    ComponentDialog,
  },
  data: function () {
    return {
      pendingNotify: null,
      notifyError: false,
      diagnosticLogsShown: false,
      isLaunchAtLoginValue: null,
      colorScheme: null,
      diagnosticView: "general",
    };
  },
  mounted() {
    this.colorScheme = sender.ColorScheme();
    this.doUpdateIsLaunchAtLogin();
  },
  methods: {
    async setNotifications(notify) {
      if (this.pendingNotify !== null) return;
      this.pendingNotify = notify;
      this.notifyError = false;
      try {
        await sender.Desktop(this.$store.state.account.session.AccountID, 'savePreferences', { notify });
      } catch {
        this.notifyError = true;
      } finally {
        this.pendingNotify = null;
      }
    },
    async onLogs() {
      this.diagnosticLogsShown = true;
    },
    async doUpdateIsLaunchAtLogin() {
      try {
        this.isLaunchAtLoginValue = await sender.AutoLaunchIsEnabled();
      } catch (err) {
        console.error("Error obtaining 'LaunchAtLogin' value: ", err);
        this.isLaunchAtLoginValue = null;
      }
    },

    onDiagnosticViewGeneral() {
      this.diagnosticView = "general";
    },
    onDiagnosticViewBeta() {
      this.diagnosticView = "beta";
    },

    async isAutoconnectOnLaunchOnClick(evt) {
      if (
        (this.isAutoconnectOnLaunch === false) & // going to enable
        (this.$store.state.paranoidModeStatus.IsEnabled === true) // EAA enabled
      ) {
        let ret = await sender.showMessageBoxSync(
          {
            type: "warning",
            message: `Enhanced App Authentication enabled`,
            detail:
              "Warning: On application start 'Autoconnect on application launch' will not be applied until the EAA password is entered.",
            buttons: ["Enable", "Cancel"],
          },
          true,
        );
        if (ret == 1) {
          // cancel
          evt.returnValue = false;
        }
      }
    },
    async isAutoconnectOnLaunchDaemonOnClick(evt) {
      if (this.isAutoconnectOnLaunchDaemon === true) return; // we are going to disable this option. No messages required
      if (this.isLaunchAtLogin !== true) {
        let ret = await sender.showMessageBoxSync(
          {
            type: "warning",
            message: `"Launch at login" disabled`,
            detail:
              'This option requires "Launch at login" to be enabled.\nDo you want to enable both options?',
            buttons: ["Enable", "Cancel"],
          },
          true,
        );
        if (ret == 1) {
          // Cancel
          evt.returnValue = false;
        } else {
          this.isLaunchAtLogin = true;
        }
      }
    },
  },
  watch: {
    isAutoconnectOnLaunchDaemon() {
      this.doUpdateIsLaunchAtLogin();
    },
    isWifiActionsInBackground() {
      this.doUpdateIsLaunchAtLogin();
    },
  },
  computed: {
    desktopServices() { return this.isWindowsDesktop || this.isLinux || Platform() === PlatformEnum.macOS; },
    isWindowsDesktop() { return Platform() === PlatformEnum.Windows; },
    language: {
      get() { return this.$store.state.settings.displayLanguage; },
      set(value) { this.$store.dispatch('settings/displayLanguage',value); },
    },
    isParanoidMode() {
      return this.$store.state.paranoidModeStatus.IsEnabled === true;
    },
    isLinux() {
      return Platform() === PlatformEnum.Linux;
    },

    isLaunchAtLogin: {
      get() {
        return this.isLaunchAtLoginValue;
      },
      set(value) {
        this.isLaunchAtLoginValue = value;
        let theThis = this;
        (async function () {
          try {
            await sender.AutoLaunchSet(theThis.isLaunchAtLoginValue);
          } catch (err) {
            console.error("Error changing 'LaunchAtLogin' value: ", err);
            theThis.isLaunchAtLoginValue = null;
          }
        })();
      },
    },

    isLaunchAtLoginDisableBlockerInfo() {
      if (!this.isLaunchAtLogin) return "";
      if (this.isWifiActionsInBackground === true)
        return `This option can not be disabled\nbecause of 'Allow background daemon to Apply Wi-Fi Control settings' is active`;
      if (this.isAutoconnectOnLaunchDaemon === true)
        return `This option can not be disabled\nbecause of 'Allow background daemon to manage autoconnect' is active`;
      return "";
    },

    isAutoconnectOnLaunch: {
      get() {
        return this.$store.state.settings.daemonSettings.IsAutoconnectOnLaunch;
      },
      set(value) {
        sender.SetAutoconnectOnLaunch(value, null);
        if (value === false) this.isAutoconnectOnLaunchDaemon = false;
      },
    },
    isAutoconnectOnLaunchDaemon: {
      get() {
        return this.$store.state.settings.daemonSettings
          .IsAutoconnectOnLaunchDaemon;
      },
      set(value) {
        sender.SetAutoconnectOnLaunch(null, value);
      },
    },

    isWifiActionsInBackground: {
      get() {
        return this.$store.state.settings.daemonSettings?.WiFi
          ?.canApplyInBackground;
      },
    },

    minimizeToTray: {
      get() {
        return this.$store.state.settings.minimizeToTray;
      },
      set(value) {
        this.$store.dispatch("settings/minimizeToTray", value);
        if (value !== true)
          this.$store.dispatch("settings/showAppInSystemDock", true);
      },
    },
    connectSelectedMapLocation: {
      get() {
        return this.$store.state.settings.connectSelectedMapLocation;
      },
      set(value) {
        this.$store.dispatch("settings/connectSelectedMapLocation", value);
      },
    },
    showHosts: {
      get() {
        return this.$store.state.settings.showHosts;
      },
      set(value) {
        this.$store.dispatch("settings/showHosts", value);
      },
    },
    showAppInSystemDock: {
      get() {
        return this.$store.state.settings.showAppInSystemDock;
      },
      set(value) {
        this.$store.dispatch("settings/showAppInSystemDock", value);
      },
    },
    disconnectOnQuit: {
      get() {
        return this.$store.state.settings.disconnectOnQuit;
      },
      set(value) {
        this.$store.dispatch("settings/disconnectOnQuit", value);
      },
    },
    quitWithoutConfirmation: {
      get() {
        return this.$store.state.settings.quitWithoutConfirmation;
      },
      set(value) {
        this.$store.dispatch("settings/quitWithoutConfirmation", value);
      },
    },
    logging: {
      get() {
        return this.$store.state.settings.daemonSettings?.IsLogging;
      },
      async set(value) {
        await sender.SetLogging(value);
      },
    },

    beta: {
      get() {
        return this.$store.state.settings.updates.isBetaProgram;
      },
      set(value) {
        let settingsUpdates = Object.assign(
          {},
          this.$store.state.settings.updates,
        );
        settingsUpdates.isBetaProgram = value;

        this.$store.dispatch("settings/updates", settingsUpdates);
      },
    },

    canViewDiagLogs() {
      return Platform() === PlatformEnum.Windows || sender.IsAbleToSendDiagnosticReport();
    },

    colorThemeEnum() {
      return ColorTheme;
    },
    colorTheme: {
      get() {
        return this.colorScheme;
      },
      set(value) {
        sender.ColorSchemeSet(value);
        this.colorScheme = value;
      },
    },
    isCanShowTrayIconTheme() {
      return (
        Platform() === PlatformEnum.Windows || Platform() === PlatformEnum.Linux
      );
    },
    isCanShowTrayIconThemeAuto() {
      return Platform() === PlatformEnum.Windows;
    },
    colorThemeTrayIconEnum() {
      return ColorThemeTrayIcon;
    },
    colorThemeTrayIcon: {
      get() {
        let ret = ColorThemeTrayIcon.auto;
        if (this.$store.state.settings.colorThemeTrayIcon != undefined)
          ret = this.$store.state.settings.colorThemeTrayIcon;
        if (!this.isCanShowTrayIconThemeAuto && ret === ColorThemeTrayIcon.auto)
          ret = ColorThemeTrayIcon.light;
        return ret;
      },
      set(value) {
        this.$store.dispatch("settings/colorThemeTrayIcon", value);
      },
    },
    diagnosticViewIsGeneral() {
      return !this.diagnosticViewIsBeta;
    },
    diagnosticViewIsBeta() {
      return this.diagnosticView === "beta";
    },
  },
};
</script>

<style scoped lang="scss">
@import "@/components/scss/constants";

.defColor {
  @extend .settingsDefaultTextColor;
}

div.param {
  @extend .flexRow;
  margin-top: 3px;
}

input:disabled {
  opacity: 0.5;
}
input:disabled + label {
  opacity: 0.5;
}

label {
  margin-left: 1px;
}

div.description {
  @extend .settingsGrayLongDescriptionFont;
  margin-left: 21px;
  max-width: 490px;
}

#diagnosticLogs {
  background: white;
  z-index: 99;
  position: absolute;
  left: 0%;
  top: 0%;
  width: 100%;
  height: 100%;
}

.viewControls {
  display: grid;
  grid-template-columns: minmax(96px, max-content) 186px;
  gap: 3px 6px;
  align-items: center;
  justify-content: start;
  margin-top: 3px;
}
.viewControls label { margin: 0; }
select {
  border: 0.5px solid rgba(0, 0, 0, 0.2);
  border-radius: 3.5px;
  width: 186px;
}
</style>
