<template>
  <div id="main" class="row">
    <div id="leftPanel">
      <div style="margin: 20px">
        <div class="large_text">{{ $t('Device limit reached') }}</div>
        <div style="height: 22px"></div>
        <div class="small_text">
          {{ $t('Your OVPNPlus device limit') }} · {{ devicesMaxLimit }}
        </div>

        <div style="height: 24px"></div>

        <button class="master limitAction" v-if="isCanUpgrade" v-on:click="onUpgrade">
          {{ $t('Upgrade your subscription') }}
        </button>

        <div style="height: 16px"></div>

        <button
          class="limitAction"
          v-bind:class="{
            master: isCanUpgrade !== true,
            slave: isCanUpgrade === true,
          }"
          v-if="isCanForceLogout"
          v-on:click="onForceLogout"
        >
          {{ $t('Sign out the least recently used device') }}
        </button>

        <div style="height: 16px"></div>
        <div>
          <button class="slave limitAction" v-on:click="onVisitDeviceManagement">
            {{ $t('Manage signed-in devices') }}
          </button>
        </div>

        <div style="height: 16px"></div>
        <div class="centered">
          <button class="link linkFont" v-on:click="onTryAgain">{{ $t('Return to sign in') }}</button>
        </div>
      </div>

      <div class="elementFooter">
        <div class="small_text2">{{ $t('Need help?') }}</div>
        <div style="height: 2px"></div>
        <button class="link linkFont" v-on:click="onContactSupport">
          {{ $t('Contact Support Team') }}
        </button>
        <span class="linkFont" dir="ltr">{{ supportEmail }}</span>
      </div>
    </div>

    <div id="rightPanel">
      <DeviceLimitIllustration />
    </div>
  </div>
</template>

<script>
import { approveRetry, clearRetry } from "@/helpers/device-retry";
import { isValidURL } from "@/helpers/helpers";
import { Platform, PlatformEnum } from "@/platform/platform";
import config from "@/config";
import DeviceLimitIllustration from "@/components/DeviceLimitIllustration.vue";
const sender = window.ipcSender;

export default {
  components: { DeviceLimitIllustration },
  mounted() {
    const params = history.state?.params;
    if (params) {
      this.accountID = params.accountID;
      this.devicesMaxLimit = params.devicesMaxLimit;
      this.CurrentPlan = params.CurrentPlan;
      this.PaymentMethod = params.PaymentMethod;
      this.Upgradable = params.Upgradable;
      this.UpgradeToPlan = params.UpgradeToPlan;
      this.UpgradeToURL = params.UpgradeToURL;
      this.DeviceManagement = params.DeviceManagement;
      this.DeviceManagementURL = params.DeviceManagementURL;
    } else {
      console.error("AccountLimit view: history params are not defined!");
    }
  },
  beforeUnmount() {
    if (!this.retrying) clearRetry();
  },
  data: function () {
    return {
      accountID: null,
      supportEmail: config.SupportEmail,
      devicesMaxLimit: 0,
      CurrentPlan: null,
      PaymentMethod: null,
      Upgradable: null,
      UpgradeToPlan: null,
      UpgradeToURL: null,
      DeviceManagement: false,
      DeviceManagementURL: "",
      retrying: false,
    };
  },
  computed: {
    isCanUpgrade: function () {
      // The upgrade option for legacy accounts is not available anymore.
      if (this.isLegacyAccount) {
        return false;
      }

      // No sense to show upgrade option for "IVPN Plus" accounts, 
      // because it already includes the maximum number of devices allowed.
      if (this.CurrentPlan === "IVPN Plus") {
        return false;
      }

      return this.Upgradable;
    },

    isCanForceLogout: function () {
      if (this.accountID == null || this.accountID === "") return false;
      return true;
    },
    isLegacyAccount: function () {      
      return typeof this.accountID === "string" &&
        this.accountID?.startsWith("ivpn") &&
        this.accountID?.length <= 12
        ? true
        : false;
    },
  },
  methods: {
    onTryAgain: function () {
      this.$router.push("/");
    },
    onForceLogout: async function () {
      if (this.retrying) return;
      this.retrying = approveRetry(this.accountID);
      if (!this.retrying) {
        sender.showMessageBoxSync({ type: "info", buttons: ["OK"], message: this.$t("Please sign in again.") });
      }
      try {
        if (await this.$router.replace({ name: "Main" })) {
          this.retrying = false;
          clearRetry();
        }
      } catch {
        this.retrying = false;
        clearRetry();
      }
    },
    onUpgrade: function () {
      if (Platform() !== PlatformEnum.Windows && isValidURL(this.UpgradeToURL))
        sender.shellOpenExternal(this.UpgradeToURL);
      else sender.shellOpenExternal(config.URLPricing);
    },
    onContactSupport: function () {
      sender.shellOpenExternal(config.URLSupport);
    },
    onVisitDeviceManagement: function () {
      if (isValidURL(this.DeviceManagementURL))
        sender.shellOpenExternal(this.DeviceManagementURL);
      else sender.shellOpenExternal(config.URLDevices);
    },
  },
};
</script>

<style scoped lang="scss">
@import "@/components/scss/constants";

#main {
  height: 100%;
  display: flex;
  flex-direction: row;
}

#leftPanel {
  min-width: 320px;
  max-width: 320px;

  flex-direction: column;
  display: flex;
  justify-content: center;
  align-items: center;
}
#rightPanel {
  flex-direction: row;
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  background: var(--accent-color);
}

.large_text {
  font-weight: 600;
  font-size: 18px;
  line-height: 120%;

  text-align: center;
}

.small_text {
  font-size: 15px;
  line-height: 18px;
  text-align: center;
  letter-spacing: -0.3px;

  color: var(--text-muted);
}

.small_text2 {
  font-size: 14px;
  line-height: 17px;
  text-align: center;
  letter-spacing: -0.3px;

  color: var(--text-muted);
}

#leftPanel .limitAction {
  box-sizing: border-box;
  height: auto;
  min-height: 36px;
  padding: 7px 10px;
  line-height: 20px;
  white-space: normal;
  border-radius: 6px;
}

#leftPanel .limitAction.slave {
  background: var(--neutral-tint);
  color: var(--text-color);
  border: 1px solid var(--control-border);
}

#leftPanel .limitAction:focus-visible {
  outline: 2px solid var(--accent-color);
  outline-offset: 2px;
}

.verticalSpace {
  margin-top: auto;
  margin-right: 0;
}
.linkFont {
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  letter-spacing: -0.4px;
}
button.linkFont {
  padding: 5px 8px; // 28 px hit target
}

.centered {
  flex-direction: column;
  display: flex;
  justify-content: center;
  align-items: center;
}

.elementFooter {
  @extend .centered;
  position: fixed;
  bottom: 0%;
  margin-bottom: 36px;
}
</style>
