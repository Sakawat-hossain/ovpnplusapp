<template>
  <div class="flexColumn" :class="{ accountPage: windows }" style="height:auto">
    <div class="settingsTitle" tabindex="0">{{ $t('ACCOUNT SETTINGS') }}</div>

    <div class="flexColumn">
      <spinner :loading="isProcessing" />

      <div class="flexRowSpace identity">
        <div class="flexColumn identityText">
          <div class="settingsGrayDescriptionFont" tabindex="0">{{ $t('Account ID') }}</div>

          <div id="accountID" tabindex="0" class="flexRow">
              <label class="settingsBigBoldFont selectable" :class="{ blurred: isAccountIDBlurred, longAccountID: isLongAccountID }">
                {{ this.$store.state.account.session.AccountID }}
              </label>
              <button type="button" class="noBordersBtn reveal" :aria-label="$t('Account ID')" :aria-pressed="!isAccountIDBlurred" @click="toggleAccountIDBlur">
                <div v-if="isAccountIDBlurred">                  
                  <img style="vertical-align: middle;" src="@/assets/eye-slash.svg" />
                </div>
                <div v-if="!isAccountIDBlurred">
                  <img style="vertical-align: middle;" src="@/assets/eye.svg" />
                </div>
              </button>
          </div>
          <div tabindex="0">
            <div
              class="statusButtonActive"
              v-if="IsAccountStateExists && IsActive"
            >
              {{ $t('ACTIVE') }}
            </div>
            <div
              class="statusButtonNotActive"
              v-if="IsAccountStateExists && !IsActive"
            >
              {{ $t('NOT ACTIVE') }}
            </div>
          </div>
        </div>

        <div class="overlay-container" role="button" tabindex="0" :aria-pressed="!isAccountIDBlurred"
          @keydown.enter.prevent="toggleAccountIDBlur" @keydown.space.prevent="toggleAccountIDBlur"
          @click="toggleAccountIDBlur" title="Click to show or hide QR code">
          <div ref="qrcode" class="accountQr" :class="{ blurred: isAccountIDBlurred }"></div>
            <div v-if="isAccountIDBlurred" class="overlay">
              <svg xmlns="http://www.w3.org/2000/svg" width="32" fill="black" viewBox="0 0 512 512">
                <path d="M 36.01223241590214 59.49847094801223 Q 21.137614678899084 50.103975535168196 9.394495412844037 62.62996941896024 Q 0 77.5045871559633 12.525993883792049 89.24770642201835 L 475.98776758409787 452.50152905198775 L 475.98776758409787 452.50152905198775 Q 490.86238532110093 461.8960244648318 502.60550458715596 449.37003058103977 Q 512 434.4954128440367 499.47400611620793 422.7522935779817 L 417.27217125382265 358.5565749235474 L 417.27217125382265 358.5565749235474 Q 439.97553516819573 334.28746177370033 455.6330275229358 309.2354740061162 Q 471.2905198776758 284.9663608562691 479.9021406727829 265.39449541284404 Q 483.0336391437309 256 479.9021406727829 246.60550458715596 Q 470.50764525993884 224.68501529051989 452.50152905198775 197.28440366972478 Q 434.4954128440367 169.88379204892968 407.0948012232416 144.04892966360856 Q 378.91131498470946 117.43119266055047 341.3333333333333 99.42507645259938 Q 303.75535168195717 81.41896024464832 256 80.63608562691131 Q 216.07339449541286 81.41896024464832 182.40978593272172 93.94495412844037 Q 149.5290519877676 107.25382262996942 123.69418960244649 128.3914373088685 L 36.01223241590214 59.49847094801223 L 36.01223241590214 59.49847094801223 Z M 180.0611620795107 173.01529051987768 Q 211.37614678899084 144.04892966360856 256 143.26605504587155 Q 303.75535168195717 144.83180428134557 335.8532110091743 176.14678899082568 Q 367.16819571865443 208.2446483180428 368.73394495412845 256 Q 368.73394495412845 285.7492354740061 355.4250764525994 310.0183486238532 L 324.8929663608563 286.5321100917431 L 324.8929663608563 286.5321100917431 Q 335.0703363914373 263.04587155963304 328.8073394495413 236.42813455657492 Q 321.76146788990826 212.15902140672782 302.9724770642202 197.28440366972478 Q 283.40061162079513 182.40978593272172 259.13149847094803 180.8440366972477 Q 252.085626911315 182.40978593272172 253.651376146789 190.23853211009174 Q 256 197.28440366972478 256 205.8960244648318 Q 256 218.42201834862385 250.51987767584097 227.8165137614679 L 180.0611620795107 173.01529051987768 L 180.0611620795107 173.01529051987768 Z M 297.49235474006116 360.9051987767584 Q 277.9204892966361 368.73394495412845 256 368.73394495412845 Q 208.2446483180428 367.16819571865443 176.14678899082568 335.8532110091743 Q 144.83180428134557 303.75535168195717 143.26605504587155 256 Q 143.26605504587155 248.17125382262998 144.04892966360856 240.34250764525993 L 70.45871559633028 182.40978593272172 L 70.45871559633028 182.40978593272172 Q 43.84097859327217 218.42201834862385 32.88073394495413 246.60550458715596 Q 28.966360856269112 256 32.88073394495413 265.39449541284404 Q 41.49235474006116 287.31498470948014 59.49847094801223 314.7155963302752 Q 77.5045871559633 342.11620795107035 105.68807339449542 367.9510703363914 Q 133.0886850152905 394.56880733944956 170.66666666666666 412.5749235474006 Q 208.2446483180428 430.5810397553517 256 431.3639143730887 Q 312.3669724770642 429.79816513761466 354.64220183486236 406.3119266055046 L 297.49235474006116 360.9051987767584 L 297.49235474006116 360.9051987767584 Z" />
              </svg>
            </div>
        </div>
      </div>

      <div v-if="!windows && $store?.state?.account?.session?.DeviceName">
        <div class="settingsGrayDescriptionFont">{{ $t('Device Name') }}</div>
        <div class="defColor" style="margin-top: 5px; margin-bottom: 4px">
          {{ $store?.state?.account?.session?.DeviceName }}
        </div>
      </div>

      <!-- ACCOUNT EXPIRATION TEXT -->
      <div tabindex="0"
        style="margin-bottom: 12px; color: var(--danger-text)"
        v-if="$store.getters['account/messageAccountExpiration']"
      >
        {{ $store.getters["account/messageAccountExpiration"] }}
      </div>
      <!-- FREE TRIAL EXPIRATION TEXT -->
      <div tabindex="0"
        style="margin-bottom: 12px; color: var(--danger-text)"
        v-else-if="$store.getters['account/messageFreeTrial']"
      >
        {{ $store.getters["account/messageFreeTrial"] }}
      </div>

      <div class="subscriptionDetails" v-if="!windows && IsAccountStateExists" tabindex="0">
        <div class="settingsBoldFont" style="margin-bottom: 16px">
          {{ $t('Subscription details:') }}
        </div>

        <div class="flexRowAlignTop">
          <div style="min-width: 170px; margin-right: 17px">
            <div class="settingsGrayDescriptionFont">{{ $t('Subscription') }}</div>
            <div class="defColor" style="margin-top: 5px; margin-bottom: 4px">
              {{ CurrentPlan }}
            </div>

            <button
              class="noBordersTextBtn settingsLinkText"
              v-if="!windows && IsCanUpgradeToPro"
              v-on:click="upgrade"
            >
              {{ $t('Upgrade') }}
            </button>
          </div>
          <div v-if="IsActive && IsShowActiveUntil">
            <div class="settingsGrayDescriptionFont">{{ $t('Active until') }}</div>
            <div class="defColor" style="margin-top: 5px; margin-bottom: 4px">
              {{ ActiveUntil }}
            </div>

            <button
              class="noBordersTextBtn settingsLinkText"
              v-if="!windows"
              v-on:click="upgrade"
            >
              {{ $t('Add more time') }}
            </button>
          </div>
        </div>
      </div>      
    </div>

    <template v-if="windows">
      <PlanBar v-if="IsAccountStateExists" in-account class="accountPlan" />
      <button v-else class="settingsButton" @click="upgrade">{{ $t('Compare plans and renew') }}</button>
      <div class="actions">
        <AccountBenefits :key="'benefits-' + $store.state.account.session.AccountID" />
      </div>
      <div class="deviceHeading">
        <div class="deviceInfo">
          <strong>{{ $store.state.account.session.DeviceName || $t('This PC') }}</strong>
          <span v-if="deviceUsage">{{ deviceUsage }}</span>
        </div>
        <button class="addDevice" aria-controls="device-setup" :aria-expanded="showDeviceSetup"
          @click="showDeviceSetup = !showDeviceSetup">{{ $t('Add another device') }}</button>
      </div>
      <div v-if="showDeviceSetup" id="device-setup" class="deviceSetup">
        <img :src="deviceListQr" width="130" height="130" alt="QR code for the OVPNPlus device list" />
        <div>
          <p>{{ $t('Sign in to OVPNPlus on your other device with the same account.') }}</p>
          <p>{{ $t('Scan to manage devices. If your plan is full, sign out a device first.') }}</p>
        </div>
      </div>
      <div class="actions">
        <DeviceList :key="$store.state.account.session.AccountID" />
      </div>
    </template>
    <div class="flexRow">
      <button id="logoutButton" v-on:click="logOut()">{{ $t('LOG OUT') }}</button>
    </div>
  </div>
</template>

<script>
import PlanBar from '../blocks/block-plan-bar.vue';
import AccountBenefits from './account-benefits.vue';
import DeviceList from './settings-devices.vue';
import spinner from "@/components/controls/control-spinner.vue";
import { dateDefaultFormat } from "@/helpers/helpers";
import config from "@/config";
import { Platform, PlatformEnum } from "@/platform/platform";

import qrcode from "qrcode-generator";

const sender = window.ipcSender;

export default {
  components: {
    AccountBenefits, DeviceList, PlanBar,
    spinner,
  },
  data: function () {
    return {
      isAccountIDBlurred: true,
      isProcessing: false,
      showDeviceSetup: false,
    };
  },
  mounted() {
    // generating QRcode
    // (0 = smallest size that fits: an e-mail account ID can be longer than the 26 bytes of size 2)
    const typeNumber = 0;
    const errorCorrectionLevel = "M";
    const qr = qrcode(typeNumber, errorCorrectionLevel);

    let accId = "";
    if (
      this.$store.state.account != null &&
      this.$store.state.account.session != null &&
      this.$store.state.account.session.AccountID != null
    ) {
      accId = this.$store.state.account.session.AccountID;
    }

    qr.addData(accId);
    qr.make();
    this.$refs.qrcode.innerHTML = qr.createSvgTag(3, 10);

    this.accountStatusRequest();
  },
  methods: {
    toggleAccountIDBlur() {
      this.isAccountIDBlurred = !this.isAccountIDBlurred;
    },
    async logOut() {
      // check: is it is necessary to warn user about enabled firewall?
      let isNeedPromptFirewallStatus = false;
      if (this.$store.state.vpnState.firewallState.IsEnabled == true) {
        isNeedPromptFirewallStatus = true;
        if (
          this.$store.state.vpnState.firewallState.IsPersistent === false &&
          this.$store.state.settings.firewallDeactivateOnDisconnect === true &&
          this.$store.getters["vpnState/isDisconnected"] === false
        ) {
          isNeedPromptFirewallStatus = false;
        }
      }

      // show dialog ("confirm to logout")
      let needToDisableFirewall = true;
      let needToResetSettings = false;
      const mes = "Do you really want to log out OvpnPlus account?";
      const mesResetSettings = "Reset application settings to defaults";

      if (isNeedPromptFirewallStatus == true) {
        // LOGOUT message: Firewall is enabled
        let ret = await sender.showMessageBox(
          {
            type: "question",
            message: mes,
            detail:
              "The Firewall is enabled. All network access will be blocked.",
            checkboxLabel: mesResetSettings,
            buttons: ["Turn Firewall off and log out", "Log out", "Cancel"],
          },
          true,
        );
        if (ret.response == 2) return; // cancel
        if (ret.response != 0) needToDisableFirewall = false;
        needToResetSettings = ret.checkboxChecked;
      } else {
        // LOGOUT message: Firewall is disabled
        let ret = await sender.showMessageBox(
          {
            type: "question",
            message: mes,
            checkboxLabel: mesResetSettings,
            buttons: ["Log out", "Cancel"],
          },
          true,
        );
        if (ret.response == 1) return; // cancel
        needToResetSettings = ret.checkboxChecked;
      }

      // LOGOUT
      try {
        this.isProcessing = true;

        const isCanDeleteSessionLocally = false;
        await sender.Logout(
          needToResetSettings,
          needToDisableFirewall,
          isCanDeleteSessionLocally,
        );
      } catch (e) {
        this.isProcessing = false;
        console.error(e);

        try {
          let ret = sender.showMessageBoxSync({
            type: "error",
            message:
              "Unable to contact server to log out. Please check Internet connectivity.\nDo you want to force log out?",
            detail:
              "This device will continue to count towards your device limit.",
            buttons: ["Force log out", "Cancel"],
          });
          if (ret == 1) return; // Cancel

          this.isProcessing = true;
          // FORCE LOGOUT
          const isCanDeleteSessionLocally = true;
          await sender.Logout(
            needToResetSettings,
            needToDisableFirewall,
            isCanDeleteSessionLocally,
          );
        } catch (e) {
          sender.showMessageBoxSync({
            type: "error",
            message: "Failed to log out.",
            detail: e,
            buttons: ["OK"],
          });
        }
      } finally {
        this.isProcessing = false;
      }
    },
    async accountStatusRequest() {
      await sender.SessionStatus();
    },
    upgrade() {
      sender.shellOpenExternal(this.windows ? config.URLPlans : config.URLPricing);
    },
  },
  computed: {
    deviceUsage() {
      const status = this.$store.state.account.accountStatus;
      if (!Number.isInteger(status?.DevicesUsed)) return "";
      const text = status.Limit > 0
        ? this.$t('{used} of {limit} devices in use')
        : this.$t('Signed-in devices · {used}');
      return text.replace('{used}', status.DevicesUsed).replace('{limit}', status.Limit);
    },
    deviceListQr() {
      const qr = qrcode(0, "M");
      qr.addData(config.URLDevices);
      qr.make();
      return qr.createDataURL(4, 16);
    },
    windows() { return [PlatformEnum.Windows, PlatformEnum.macOS, PlatformEnum.Linux].includes(Platform()); },
    IsAccountStateExists: function () {
      return this.$store.getters["account/isAccountStateExists"];
    },
    // the account ID is the e-mail address: a long one gets a smaller font so it stays on one line
    isLongAccountID: function () {
      const id = this.$store.state.account.session.AccountID;
      return typeof id === "string" && id.length > 22;
    },
    CurrentPlan: function () {
      return this.$store.state.account.accountStatus.CurrentPlan;
    },
    ActiveUntil: function () {
      return dateDefaultFormat(
        new Date(this.$store.state.account.accountStatus.ActiveUntil * 1000),
      );
    },
    IsActive: function () {
      return this.$store.state.account.accountStatus.Active;
    },
    IsShowActiveUntil: function () {
      // Disable active until and Add more time when product name = Member VPN Pro Account
      // https://github.com/ivpn/desktop-app-shadow/issues/135
      // TODO: this is bad practice. The team account attribute have to be provideded by backend
      if (this.CurrentPlan == "Member VPN Pro Account") return false;
      // ActiveUntil = 0: the plan has no end date (the panel sends 0 for the free plan);
      // without this the page showed "Active until 1970-Jan-01"
      if (!this.$store.state.account.accountStatus.ActiveUntil) return false;

      return true;
    },
    IsCanUpgradeToPro: function () {
      // The upgrade option for legacy accounts ("ivpn*" accounts) is not available anymore.
      let acc = this.$store.state.account.session.AccountID;
      if (acc?.startsWith("ivpn")) {
        return false;
      }      

      return (
        this.IsAccountStateExists &&
        this.$store.state.account.accountStatus.Upgradable
      );
    },
  },
};
</script>

<style scoped lang="scss">
@import "@/components/scss/constants";

.accountPage {
  gap: 12px;
  padding-bottom: 8px;
  > * { flex: none; height: auto; }
  .settingsTitle { margin: 0; }
  .identity { gap: 14px; align-items: center; min-height: 84px; }
  .identityText { min-width: 0; height: auto; }
  #accountID label { min-width: 0; font-size: 17px; line-height: 21px; }
  .overlay-container { flex: none; }
  .accountQr :deep(svg) { display: block; width: 84px; height: 84px; border-radius: 6px; }
  .accountPlan { margin: 0; border-radius: 10px; }
  .accountPlan :deep(.planName), .accountPlan :deep(.planUntil) { white-space: normal; overflow-wrap: anywhere; }
  #logoutButton {
    margin: 2px 0 0;
    padding: 8px 0;
    font-size: 12px;
    letter-spacing: .3px;
    color: var(--text-muted);
    &:hover { color: var(--danger-text); }
  }
}
.reveal { padding: 6px; margin-inline-start: 4px; cursor: pointer; }
.actions {
  border-radius: 10px;
  background: var(--surface-color);
  box-shadow: inset 0 0 0 1px var(--surface-border);
  &:empty { display: none; }
  :deep(details) { padding: 0 14px; }
  :deep(details + details) { border-top: 1px solid var(--surface-border); }
  :deep(summary) {
    cursor: pointer;
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 40px;
    color: var(--text-color);
    font-weight: 500;
  }
  :deep(summary:hover) { color: var(--link-color); }
  :deep(summary::after) {
    content: "";
    width: 6px;
    height: 6px;
    flex: none;
    margin-inline-end: 3px;
    border: solid var(--text-muted);
    border-width: 1.5px 1.5px 0 0;
    transform: rotate(45deg);
  }
  :deep(details[open] > summary::after) { transform: rotate(135deg); }
  :deep(details[open]) { padding-bottom: 8px; }
  :deep(p) { margin: 0; padding: 6px 0; line-height: 1.5; }
  :deep(section), :deep(p[role="status"]) { padding: 10px 14px; }
  :deep(form) { flex-wrap: wrap; }
}
.deviceHeading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 6px;
}
.deviceInfo {
  min-width: 0;
  overflow-wrap: anywhere;
  strong { font-size: 14px; font-weight: 600; }
  span { display: block; color: var(--text-muted); font-size: 12px; margin-top: 4px; }
}
.addDevice {
  max-width: 50%;
  flex-shrink: 0;
  background: transparent;
  border: 1px solid var(--control-border);
  border-radius: 7px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  &:hover, &[aria-expanded="true"] { color: var(--link-color); border-color: var(--link-color); }
}

.deviceSetup {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin: 8px 0 16px;

  div { flex: 1 1 180px; }
  img { image-rendering: pixelated; }
}

.defColor {
  @extend .settingsDefaultTextColor;
}

.statusButton {
  border-radius: 4px;

  display: inline-block;

  font-weight: 500;
  font-size: 10px;
  line-height: 12px;
  letter-spacing: 1px;

  padding-top: 4px;
  padding-bottom: 4px;
  padding-left: 8px;
  padding-right: 8px;
}

.statusButtonActive {
  @extend .statusButton;
  background: var(--good-background);
  color: var(--good-text);
}

.statusButtonNotActive {
  @extend .statusButton;
  background: rgba(229, 72, 77, 0.12);
  color: var(--danger-text);
}

.subscriptionDetails {
  margin-bottom: 40px;
}

#accountID {
  margin-top: 3px;
  margin-bottom: 7px;
}
// a long e-mail account ID wraps instead of pushing the QR code out of the window
#accountID label {
  overflow-wrap: anywhere;
}
#accountID label.longAccountID {
  font-size: 18px;
  line-height: 24px;
}

#logoutButton {
  @extend .noBordersBtn;
  padding: 8px 12px;
  margin-right: auto;
  margin-left: auto;

  font-weight: 500;
  font-size: 10px;
  line-height: 12px;

  letter-spacing: 1px;

  color: var(--text-muted);
}

// Blur effect for the QR code
.blurred {
  filter: blur(5px); /* Adjust the blur radius as needed */
  transition: filter 0.3s ease; /* Smooth transition for the blur effect */
}

.overlay-container {
  position: relative;
  display: inline-block;
  cursor: pointer;
}

// QR code overlay
.overlay {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: rgba(255, 255, 255, 0.5);  
  padding: 5px 5px 2px 5px;  
  border-radius: 4px;
}
</style>
