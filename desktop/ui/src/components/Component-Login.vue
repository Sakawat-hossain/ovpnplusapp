<template>
  <div class="flexColumn">
    <div class="flexRow flexRowRestSpace">
      <spinner :loading="isProcessing" />

      <div class="column">
        <div class="centered" style="margin-top: -50px; margin-bottom: 50px">
          <img :src="isDarkTheme ? logoDark : logoLight" alt="OVPNPlus" style="max-width: 240px; width: 100%" />
        </div>

        <div v-if="isCaptchaRequired">
          <!-- CAPTCHA -->
          <div class="centered">
            <div class="large_text">{{ $t('Captcha Required') }}</div>
            <div style="height: 12px" />
            <div class="small_text">{{ $t('Enter the number shown below') }}</div>
          </div>

          <div style="height: 21px" />
          <img :style="capchaImageStyle" :src="captchaImage" />
          <div style="height: 12px" />
          <input
            class="styledBig"
            ref="captcha"
            style="text-align: center"
            placeholder="xxxxxx"
            v-model="captcha" :disabled="isProcessing"
            v-on:keyup="keyup($event)"
          />
        </div>
        <div v-else-if="is2FATokenRequired">
          <!-- 2FA TOKEN -->
          <div class="centered">
            <div class="large_text">{{ $t('2-Factor Authentication') }}</div>
            <div style="height: 12px" />
            <div class="small_text">
              {{ $t('Enter the code from your authenticator app.') }}
            </div>
          </div>

          <div style="height: 21px" />

          <input
            class="styledBig"
            ref="accountid"
            style="text-align: center"
            placeholder="xxxxxx"
            v-model="confirmation2FA" :disabled="isProcessing"
            v-on:keyup="keyup($event)"
          />
        </div>
        <div v-else>
          <!-- E-MAIL + PASSWORD -->
          <div class="centered">
            <div class="large_text">{{ $t('Log in to your account') }}</div>
            <div style="height: 12px" />
          </div>

          <div style="height: 21px" />

          <input
            class="styledBig"
            ref="accountid"
            type="email"
            autocomplete="username"
            :placeholder="$t('E-mail')" :disabled="isProcessing"
            v-model="accountID"
            v-on:keyup="keyup($event)"
          />
          <div style="height: 12px" />
          <input
            class="styledBig"
            ref="password"
            type="password"
            autocomplete="current-password"
            :placeholder="$t('Password')" :disabled="isProcessing"
            v-model="password"
            v-on:keyup="keyup($event)"
          />
        </div>

        <div style="height: 24px" />
        <button class="master" :disabled="isProcessing" @click="Login()">{{ $t('Log In') }}</button>
        <div style="height: 12px" />

        <button
          v-if="!isCaptchaRequired && !is2FATokenRequired"
          class="slave"
          v-on:click="CreateAccount" :disabled="isProcessing"
        >
          {{ $t('Create an account') }}
        </button>
        <button v-else class="slave" :disabled="isProcessing" v-on:click="Cancel">{{ $t('Cancel') }}</button>
      </div>
    </div>

    <div class="flexRow leftright_margins" style="margin-bottom: 20px">
      <div role="status"
        class="flexRow flexRowRestSpace switcher_small_text"
        style="margin-right: 10px"
      >
        {{ $t(firewallStatusText) }}
      </div>

      <SwitchProgress
        :title="$t($store.state.vpnState.firewallState.IsEnabled ? 'Disable firewall' : 'Enable firewall')"
        :onChecked="firewallOnChecked"
        :isChecked="this.$store.state.vpnState.firewallState.IsEnabled"
        :isProgress="firewallIsProgress"
      />
    </div>
  </div>
</template>

<script>
import { prepareRetry, clearRetry, consumeRetry } from "@/helpers/device-retry";
import spinner from "@/components/controls/control-spinner.vue";
import SwitchProgress from "@/components/controls/control-switch-small2.vue";

import { IsOsDarkColorScheme } from "@/helpers/renderer";
import { ColorTheme } from "@/store/types";
import config from "@/config";
import logoLight from "@/assets/logo.png";
import logoDark from "@/assets/logo_dark.png";

const sender = window.ipcSender;
import {
  API_SUCCESS,
  API_SESSION_LIMIT,
  API_CAPTCHA_REQUIRED,
  API_CAPTCHA_INVALID,
  API_2FA_REQUIRED,
  API_2FA_TOKEN_NOT_VALID,
} from "@/api/statuscode";

function processError(e) {
  console.error(e);
  sender.showMessageBox({
    type: "error",
    buttons: ["OK"],
    message: e.toString(),
  });
}

export default {
  components: {
    spinner,
    SwitchProgress,
  },
  data: function () {
    return {
      firewallIsProgress: false,

      accountID: "",
      password: "",
      isProcessing: false,

      rawResponse: null,
      apiResponseStatus: 0,

      capchaImageStyle: "",
      isDarkTheme: false,
      logoLight,
      logoDark,

      isForceLogoutRequested: false,
      captcha: "",
      confirmation2FA: "",
    };
  },
  mounted() {
    this.schemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    this.schemeQuery.addEventListener("change", this.updateColorScheme);
    this.updateColorScheme();

    if (this.$refs.accountid) this.$refs.accountid.focus();

    const retry = consumeRetry();
    if (retry) {
      this.accountID = retry.account;
      this.password = retry.password;
      this.isForceLogoutRequested = true;
      this.Login();
    } else {
      if (this.$store.state.settings.isExpectedAccountToBeLoggedIn === true) {
        this.$store.dispatch("settings/isExpectedAccountToBeLoggedIn", false);
        setTimeout(() => {
          if (this.disposed) return;
          sender.showMessageBox({
            type: "info",
            buttons: ["OK"],
            message: this.$t("Please sign in again."),
          });
        }, 0);
      }
    }
  },
  beforeUnmount() {
    this.disposed = true;
    this.schemeQuery?.removeEventListener("change", this.updateColorScheme);
    this.password = this.confirmation2FA = this.captcha = "";
  },
  methods: {
    async Login() {
      if (this.isProcessing || this.disposed) return;
      try {
        // check credentials
        if (this.accountID) this.accountID = this.accountID.trim();
        if (!this.accountID || !this.password) {
          throw new Error(this.$t("Please enter your e-mail and password."));
        }

        if (this.is2FATokenRequired && !this.confirmation2FA) {
          sender.showMessageBoxSync({
            type: "warning",
            buttons: ["OK"],
            message: this.$t("Failed to login"),
            detail: this.$t("Please enter 6-digit verification code"),
          });
          return;
        }

        this.isProcessing = true;
        const resp = await sender.Login(
          this.accountID,
          this.password,
          this.isForceLogoutRequested,
          this.captchaID,
          this.captcha,
          this.confirmation2FA,
        );
        if (this.disposed) return;
        this.captcha = "";
        this.confirmation2FA = "";
        this.apiResponseStatus = resp.APIStatus;
        if (![API_CAPTCHA_REQUIRED, API_CAPTCHA_INVALID, API_2FA_REQUIRED, API_2FA_TOKEN_NOT_VALID].includes(resp.APIStatus))
          this.isForceLogoutRequested = false;
        this.rawResponse = resp.APIStatus === API_SUCCESS ? null : JSON.parse(resp.RawResponse || "{}");

        if (resp.APIStatus !== API_SUCCESS) {
          if (resp.APIStatus === API_CAPTCHA_INVALID) {
            throw new Error(this.$t("Invalid captcha, please try again"));
          } else if (resp.APIStatus === API_CAPTCHA_REQUIRED) {
            // UI should be updated automatically based on data from 'resp.RawResponse'
          } else if (resp.APIStatus === API_2FA_TOKEN_NOT_VALID) {
            throw new Error(
              this.$t("Specified two-factor authentication token is not valid"),
            );
          } else if (resp.APIStatus === API_2FA_REQUIRED) {
            // UI should be updated automatically based on data from 'resp.RawResponse'
          } else if (
            resp.APIStatus === API_SESSION_LIMIT &&
            resp.Account != null
          ) {
            prepareRetry(this.accountID, this.password);
            this.password = "";
            const failure = await this.$router.push({
              name: "AccountLimit",
              state: {
                params: {
                  accountID: this.accountID,
                  devicesMaxLimit: resp.Account.Limit,
                  CurrentPlan: resp.Account.CurrentPlan,
                  PaymentMethod: resp.Account.PaymentMethod,
                  Upgradable: resp.Account.Upgradable,
                  UpgradeToPlan: resp.Account.UpgradeToPlan,
                  UpgradeToURL: resp.Account.UpgradeToURL,
                  DeviceManagement: resp.Account.DeviceManagement,
                  DeviceManagementURL: resp.Account.DeviceManagementURL,
                },
              },
            });
            if (failure) clearRetry();
          } else throw new Error(`[${resp.APIStatus}] ${resp.APIErrorMessage}`);
        } else {
          clearRetry();
          this.password = "";
          try {
            await sender.GeoLookup();
          } catch (e) {
            console.error(e);
          }
        }
      } catch (e) {
        clearRetry();
        if (!this.is2FATokenRequired && !this.isCaptchaRequired) this.isForceLogoutRequested = false;
        this.confirmation2FA = "";
        if (this.disposed) return;
        sender.showMessageBoxSync({
          type: "error",
          buttons: ["OK"],
          message: this.$t("Failed to login"),
          detail: `${e}`,
        });
      } finally {
        this.isProcessing = false;
      }
    },
    CreateAccount() {
      sender.shellOpenExternal(config.URLSignUp);
    },
    Cancel() {
      clearRetry();
      this.password = "";
      this.rawResponse = null;
      this.apiResponseStatus = 0;
      this.captcha = "";
      this.confirmation2FA = "";
      this.isForceLogoutRequested = false;
    },
    keyup(event) {
      if (event.keyCode === 13 && !this.isProcessing && !this.$store.getters["account/isLoggedIn"]) {
        // Cancel the default action, if needed
        event.preventDefault();
        this.Login();
      }
    },
    updateColorScheme() {
      let isDarkTheme = false;
      let scheme = sender.ColorScheme();
      if (scheme === ColorTheme.system) {
        isDarkTheme = IsOsDarkColorScheme();
      } else isDarkTheme = scheme === ColorTheme.dark;
      this.isDarkTheme = isDarkTheme;

      if (isDarkTheme)
        this.capchaImageStyle =
          "filter: grayscale(100%) brightness(0%) invert(100%); display: block; margin-left: auto; margin-right: auto; max-width:240px; max-height:80px";
      else
        this.capchaImageStyle =
          "filter: grayscale(100%) brightness(0%); display: block; margin-left: auto; margin-right: auto; max-width:240px; max-height:80px";
    },
    async firewallOnChecked(isEnabled) {
      this.firewallIsProgress = true;
      try {
        if (
          isEnabled === false &&
          this.$store.state.vpnState.firewallState.IsPersistent
        ) {
          let ret = await sender.showMessageBoxSync(
            {
              type: "question",
              message:
                "The always-on firewall is enabled. If you disable the firewall the 'always-on' feature will be disabled.",
              buttons: ["Disable Always-on firewall", "Cancel"],
            },
            true,
          );

          if (ret == 1) return; // cancel
          await sender.KillSwitchSetIsPersistent(false);
        }

        this.firewallIsProgress = true;
        await sender.EnableFirewall(isEnabled);
      } catch (e) {
        processError(e);
      } finally {
        this.firewallIsProgress = false;
      }
    },
  },
  computed: {
    isCaptchaRequired: function () {
      return (
        (this.apiResponseStatus === API_CAPTCHA_REQUIRED ||
          this.apiResponseStatus === API_CAPTCHA_INVALID) &&
        this.captchaImage &&
        this.captchaID &&
        this.accountID
      );
    },
    isCaptchaInvalid: function () {
      return this.apiResponseStatus === API_CAPTCHA_INVALID;
    },
    is2FATokenRequired: function () {
      return (
        (this.apiResponseStatus === API_2FA_REQUIRED ||
          this.apiResponseStatus === API_2FA_TOKEN_NOT_VALID) &&
        this.accountID
      );
    },
    captchaImage: function () {
      return this.rawResponse?.captcha_image;
    },
    captchaID: function () {
      return this.rawResponse?.captcha_id;
    },
    firewallStatusText: function () {
      if (this.$store.state.vpnState.firewallState.IsEnabled)
        return "Firewall enabled and blocking all traffic";
      return "Firewall disabled";
    },
  },
  watch: {
    apiResponseStatus() {
      this.$nextTick(() => {
        if (!this.disposed) (this.$refs.captcha || this.$refs.accountid)?.focus();
      });
    },
  },
};
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped lang="scss">
.leftright_margins {
  margin-left: 20px;
  margin-right: 20px;
}

.column {
  @extend .leftright_margins;
  width: 100%;
}

.centered {
  margin-top: auto;
  margin-bottom: auto;
  text-align: center;
}

.large_text {
  font-weight: 600;
  font-size: 18px;
  line-height: 120%;
}

.small_text {
  font-size: 13px;
  line-height: 17px;
  letter-spacing: -0.208px;
  color: var(--text-muted);
}

.switcher_small_text {
  font-size: 11px;
  line-height: 13px;
  color: var(--text-muted);
}
</style>
