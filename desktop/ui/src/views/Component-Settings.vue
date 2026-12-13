<template>
  <transition name="fade-quick" appear>
    <div id="main" class="row">
      <div id="leftPanel" class="settingsLeftPanel">
        <div class="flexColumn">
          <div class="row settingsLeftPanelHeader" id="leftPanelHeader">
            <button id="backBtn" class="noBordersBtn" v-on:click="goBack" title="Back">
              <!-- ARROW LEFT -->
              <imgArrowLeft />
            </button>
            <div class="Header settingsHeader" tabindex="0">{{ $t('Settings') }}</div>
          </div>

          <!-- TABS -->
          <div class="row" style="flex: 1 1 auto; min-height: 0">
            <div id="tabsTitle" class="scrollEdges">
              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('account')"
                v-bind:class="{
                  activeBtn: view === 'account',
                }"
              >
                {{ $t('Account') }}
              </button>

              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('general')"
                v-bind:class="{
                  activeBtn: view === 'general',
                }"
              >
                {{ $t('General') }}
              </button>

              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('connection')"
                v-bind:class="{
                  activeBtn: view === 'connection',
                }"
              >
                {{ $t('Connection') }}
              </button>
              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('firewall')"
                v-bind:class="{
                  activeBtn: view === 'firewall',
                }"
              >
                {{ $t('OVPNPlus Firewall') }}
              </button>
              <button
                v-if="isLoggedIn && isSplitTunnelVisible"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('splittunnel')"
                v-bind:class="{
                  activeBtn: view === 'splittunnel',
                }"
              >
                {{ windows ? $t("Connection mode") : "Split Tunnel" }}
              </button>
              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('networks')"
                v-bind:class="{
                  activeBtn: view === 'networks',
                }"
              >
                {{ $t('Wi-Fi control') }}
              </button>

              <button
                v-if="isLoggedIn && features.AntiTracker"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('antitracker')"
                v-bind:class="{
                  activeBtn: view === 'antitracker',
                }"
              >
                AntiTracker
              </button>
              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('dns')"
                v-bind:class="{
                  activeBtn: view === 'dns',
                }"
              >
                DNS
              </button>

              <button
                v-if="isLoggedIn"
                class="noBordersBtn tabTitleBtn"
                v-on:click="onView('advanced')"
                v-bind:class="{
                  activeBtn: view === 'advanced',
                }"
              >
                {{ $t('Advanced') }}
              </button>

              <button v-if="desktopServices && isLoggedIn" class="noBordersBtn tabTitleBtn"
                :class="{ activeBtn: view === 'support' }"
                @click="onView('support')">{{ $t('Support') }}</button>
              <button v-if="desktopServices && isLoggedIn" class="noBordersBtn tabTitleBtn"
                :class="{ activeBtn: view === 'inbox' }" @click="onView('inbox')">
                {{ $t('Service inbox') }} <span v-if="unreadNotices" class="inboxCount" :aria-label="unreadNotices + ' unread'">{{ unreadNotices }}</span>
              </button>
              <button v-if="desktopServices && isLoggedIn" class="noBordersBtn tabTitleBtn"
                :class="{ activeBtn: view === 'referrals' }" @click="onView('referrals')">{{ $t('Refer friends') }}</button>
              <!--
          <button
            class="noBordersBtn tabTitleBtn"
            v-on:click="onView('openvpn')"
            v-bind:class="{
              activeBtn: view === 'openvpn'
            }"
          >
            OpenVPN
          </button>
          -->
            </div>
          </div>

          <!-- VERSION -->
          <div class="flexRow" style="flex-grow: 1">
            <div class="flexRow" style="margin: 20px; flex-grow: 1">
              <div
                style="flex-grow: 1; text-align: center; cursor: pointer"
                v-on:click="onVersionClick()"
              >
                <div class="versionRow">
                  <span class="poweredBy"
                    >Powered by
                    <span class="poweredBrand"
                      >OVPN<sup class="poweredPlus">+</sup></span
                    ></span
                  >
                  <div v-if="versionSingle" class="version">
                    <!-- single version -->
                    {{ versionSingle }}
                  </div>

                  <div v-else>
                    <!-- daemon and UI versions different-->
                    <div class="version">
                      {{ versionUI }}
                    </div>
                    <div class="version">daemon {{ versionDaemon }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div ref="settingsScroll" class="rightPanel scrollEdges">
        <ServiceInbox v-if="desktopServices && isLoggedIn" v-show="view === 'inbox'"
          :key="$store.state.account.session.AccountID" :visible="view === 'inbox'" @unread="unreadNotices = $event" />
        <ReferralsView v-if="desktopServices && isLoggedIn" v-show="view === 'referrals'"
          :key="'referrals-' + $store.state.account.session.AccountID" :accountID="$store.state.account.session.AccountID"
          :visible="view === 'referrals'" />
        <div class="flexColumn" v-if="view === 'connection'">
          <connectionView />
        </div>
        <SupportView v-else-if="desktopServices && view === 'support'" />
        <div class="flexColumn" v-else-if="view === 'account'">
          <accountView />
        </div>
        <div class="flexColumn" v-else-if="view === 'general'">
          <generalView />
        </div>
        <div class="flexColumn" v-else-if="view === 'firewall'">
          <firewallView
            :registerBeforeCloseHandler="doRegisterBeforeViewCloseHandler"
          />
        </div>
        <div class="flexColumn" v-else-if="view === 'splittunnel'">
          <splittunnelView />
        </div>
        <div class="flexColumn" v-else-if="view === 'networks'">
          <networksView />
        </div>
        <div class="flexColumn" v-else-if="view === 'antitracker' && features.AntiTracker">
          <antitrackerView />
        </div>
        <div class="flexColumn" v-else-if="view === 'dns'">
          <dnsView
            :registerBeforeCloseHandler="doRegisterBeforeViewCloseHandler"
          />
        </div>
        <div class="flexColumn" v-else-if="view === 'advanced'">
          <advancedView />
        </div>
      </div>
    </div>
  </transition>
</template>

<script>
const sender = window.ipcSender;

import connectionView from "@/components/settings/settings-connection.vue";
import accountView from "@/components/settings/settings-account.vue";
import generalView from "@/components/settings/settings-general.vue";
import firewallView from "@/components/settings/settings-firewall.vue";
import splittunnelView from "@/components/settings/settings-splittunnel.vue";
import networksView from "@/components/settings/settings-networks.vue";
import antitrackerView from "@/components/settings/settings-antitracker.vue";
import dnsView from "@/components/settings/settings-dns.vue";
import advancedView from "@/components/settings/settings-advanced.vue";

import imgArrowLeft from "@/components/images/arrow-left.vue";
import config from "@/config";
import { Platform, PlatformEnum } from "@/platform/platform";
import ReferralsView from "@/components/settings/settings-referrals.vue";
import ServiceInbox from "@/components/settings/settings-service-inbox.vue";
import SupportView from "@/components/settings/settings-support.vue";

export default {
  components: {
    connectionView,
    SupportView,
    ReferralsView,
    ServiceInbox,
    accountView,
    generalView,
    firewallView,
    splittunnelView,
    networksView,
    antitrackerView,
    dnsView,
    advancedView,
    imgArrowLeft,
  },
  mounted() {
    window.addEventListener("settings-select", this.selectFromMenu);
    if (this.$route.params.view != null) this.view = this.$route.params.view;
    if (this.view === "antitracker" && !config.Features.AntiTracker)
      this.view = "dns";
    this.$store.dispatch("uiState/currentSettingsViewName", this.view);
  },
  data: function () {
    return {
      view: "general",
      unreadNotices: 0,
      // Handler which will be called before closing current view (null - in case if no handler registered for current view).
      // Handler MUST be 'async' function and MUST return 'true' to allow to switch current view
      onBeforeViewCloseHandler: null,
    };
  },
  computed: {
    windows() { return Platform() === PlatformEnum.Windows; },
    desktopServices() { return this.windows || Platform() === PlatformEnum.macOS || Platform() === PlatformEnum.Linux; },
    features() {
      return config.Features;
    },
    isLoggedIn: function () {
      return this.$store.getters["account/isLoggedIn"];
    },
    isSplitTunnelVisible() {
      return Platform() !== PlatformEnum.macOS && this.$store.getters["isSplitTunnelEnabled"];
    },
    versionSingle: function () {
      if (this.versionDaemon === this.versionUI) return this.versionDaemon;
      return null;
    },
    versionDaemon: function () {
      try {
        let v = this.$store.state.daemonVersion;
        if (!v) return "version unknown";
        return `v${v}`;
      } catch (e) {
        return "version unknown";
      }
    },
    versionUI: function () {
      try {
        let v = sender.appGetVersion().Version;
        if (!v) return "version unknown";
        return `v${v}`;
      } catch (e) {
        return "version unknown";
      }
    },
  },
  beforeUnmount() {
    window.removeEventListener("settings-select", this.selectFromMenu);
  },
  async beforeRouteUpdate(to) {
    return this.onView(to.params.view);
  },
  async beforeRouteLeave() {
    return !this.onBeforeViewCloseHandler || await this.onBeforeViewCloseHandler();
  },
  methods: {
    selectFromMenu(event) {
      this.onView(event.detail);
    },
    onVersionClick: function () {
      let infoStr = "";

      infoStr += "Daemon: ";
      if (!this.versionDaemon) infoStr += "version unknown";
      else infoStr += this.versionDaemon;
      if (this.$store.state.daemonProcessorArch)
        infoStr += ` [${this.$store.state.daemonProcessorArch}]`;
      infoStr += "\n";

      const uiVer = sender.appGetVersion();
      infoStr += "UI: ";
      if (!uiVer || !uiVer.Version) infoStr += "version unknown";
      else infoStr += uiVer.Version;
      if (uiVer && uiVer.ProcessorArch) infoStr += ` [${uiVer.ProcessorArch}]`;
      infoStr += "\n";

      infoStr += "\n" + navigator.userAgent;

      sender.showMessageBoxSync({
        type: "info",
        buttons: ["OK"],
        message: "OVPNPlus version info",
        detail: infoStr,
      });
    },

    goBack: async function () {
      if (this.$store.state.settings.minimizedUI) {
        if (this.onBeforeViewCloseHandler && !(await this.onBeforeViewCloseHandler())) return;
        sender.closeCurrentWindow();
      } else if (await this.$router.push("/")) return;
      this.$store.dispatch("uiState/currentSettingsViewName", null);
    },
    onView: async function (viewName) {
      if (viewName === "antitracker" && !config.Features.AntiTracker) viewName = "dns";
      if (viewName === this.view) return true;
      if (this.onBeforeViewCloseHandler && !(await this.onBeforeViewCloseHandler())) return false;
      this.onBeforeViewCloseHandler = null;
      this.$refs.settingsScroll.scrollTop = 0;
      this.view = viewName;
      this.$store.dispatch("uiState/currentSettingsViewName", this.view);
      return true;
    },
    doRegisterBeforeViewCloseHandler: function (handler) {
      // Register handler which will be called before closing current view
      // Handler MUST be 'async' function and MUST return 'true' to allow to switch current view
      this.onBeforeViewCloseHandler = handler;
    },
  },
};
</script>

<style scoped lang="scss">
@import "@/components/scss/constants";

$back-btn-width: 50px;
$min-title-height: 26px;

div.row {
  display: flex;
  flex-direction: row;
  width: 100%;
}

#main {
  height: 100%;

  font-size: 13px;
  line-height: 16px;
  letter-spacing: -0.58px;
}
#leftPanel {
  padding-top: 50px;
  background: var(--background-color-alternate);
  min-width: 232px;
  max-width: 232px;
  height: 100vh;
}
#leftPanelHeader {
  padding-bottom: 23px;
}
#tabsTitle {
  max-height: calc(100vh - 166px);
  width: 100%;

  display: flex;
  flex-flow: column;
  overflow: auto;

  margin-left: $back-btn-width;
  margin-top: -6px; // the tab buttons have 6 px padding (hit target), text stays in place
}
.rightPanel {
  flex: 1 1 0;
  min-width: 0;
  overflow: auto;
  // Keep focus rings visible without shifting the controls.
  padding: 3px;
  margin: 55px 48px 17px 31px;
}

.rightPanel {
  @extend .settingsDefaultText;
}

#backBtn {
  min-width: $back-btn-width;
  max-width: $back-btn-width;
  min-height: 28px;
  margin: -2px 0;

  display: flex;
  justify-content: center;
  align-items: center;
}

.Header {
  font-style: normal;
  font-weight: 800;
  font-size: 24px;
  line-height: 29px;

  letter-spacing: -0.3px;
  text-transform: capitalize;
}

button.noBordersBtn {
  border: none;
  background-color: inherit;
  outline-width: 0;
  cursor: pointer;
  width: 100%;
}
button.tabTitleBtn {
  display: flex;
  padding: 6px 0px;

  margin-bottom: 7px;

  font-size: 14px;
  line-height: 17px;

  color: var(--text-color-settings-menu);
}
button.activeBtn {
  font-weight: 500;
  color: var(--link-color);
}
div.version {
  color: var(--text-muted);
}
.versionRow {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 12px;
  line-height: 16px;
}
.poweredBy {
  color: var(--text-muted);
  white-space: nowrap;
}
.poweredBrand {
  color: var(--text-color);
  font-weight: 700;
  letter-spacing: 0.02em;
}
// the "+" of OVPN+ sits raised, as in the brand mark
.poweredPlus {
  color: var(--link-color);
  font-size: 0.85em;
  font-weight: 700;
  vertical-align: super;
  line-height: 0;
  margin-left: 1px;
}
.inboxCount { margin-left: 8px; padding: 0 6px; border-radius: 8px; background: var(--accent-tint); color: var(--link-color); }
</style>
