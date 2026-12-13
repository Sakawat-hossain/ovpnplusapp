<template>
  <div>
    <div class="settingsTitle" tabindex="0">{{ $t('FIREWALL SETTINGS') }}</div>

    <div class="settingsBoldFont" tabindex="0">{{ $t('Non-VPN traffic blocking:') }}</div>

    <div>
      <div class="settingsRadioBtn" tabindex="0">
        <input
          ref="radioFWOnDemand"
          type="radio"
          id="onDemand"
          name="firewall"
          value="false"
          :disabled="changingFirewall"
          @change="onPersistentFWChange(false)"
        />
        <label class="defColor" for="onDemand">{{ $t('On-demand') }}</label>
      </div>
      <div class="fwDescription" tabindex="0">
        When this option is enabled the OVPNPlus Firewall can be either manually
        activated or automatically activated when the VPN connection is
        established - see On-demand Firewall options below
      </div>

      <div >
        <div class="settingsRadioBtn" tabindex="0">
          <input
            ref="radioFWPersistent"
            type="radio"
            id="alwaysOn"
            name="firewall"
            value="true"
            :disabled="changingFirewall"
            @change="onPersistentFWChange(true)"
          />
          <label class="defColor" for="alwaysOn">{{ $t('Always-on firewall') }}</label>
        </div>
        <div class="fwDescription" tabindex="0">
          When the option is enabled the OVPNPlus Firewall is started during system
          boot time before any other process. OVPNPlus Firewall will always be
          active even when OVPNPlus is not running
        </div>
      </div>
    </div>

    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="firewallAllowApiServers"
        :checked="firewallAllowApiServers" :disabled="changingFirewall"
        @change="changeFirewallFlag($event, 'KillSwitchSetAllowApiServers', firewallAllowApiServers)"
      />
      <label class="defColor" for="firewallAllowApiServers"
        >{{ $t('Allow access to OVPNPlus servers when Firewall is enabled') }}</label
      >
    </div>

    <!-- On-demand Firewall -->
    <div class="settingsBoldFont" tabindex="0">On-demand Firewall:</div>

    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="firewallActivateOnConnect"
        :disabled="IsPersistent === true"
        v-model="firewallActivateOnConnect"
      />
      <label class="defColor" for="firewallActivateOnConnect"
        >{{ $t('Activate OVPNPlus Firewall on connect to VPN') }}</label
      >
    </div>
    <div class="param" tabindex="0">
      <input
        type="checkbox"
        id="firewallDeactivateOnDisconnect"
        :disabled="IsPersistent === true"
        v-model="firewallDeactivateOnDisconnect"
      />
      <label class="defColor" for="firewallDeactivateOnDisconnect"
        >{{ $t('Deactivate OVPNPlus Firewall on disconnect from VPN') }}</label
      >
    </div>

    <!-- TAB-view Extra config header -->

    <div class="flexRow" style="margin-top: 15px">
      <button
        v-on:click="onExtraCfgViewLan"
        class="selectableButtonOff"
        v-bind:class="{ selectableButtonOn: extraCfgViewIsLan }"
      >
        {{ $t('LAN settings') }}
      </button>
      <button
        v-on:click="onExtraCfgViewExceptions"
        class="selectableButtonOff"
        v-bind:class="{ selectableButtonOn: extraCfgViewIsExceptions }"
      >
        {{ $t('Exceptions') }}
      </button>
      <button
        style="cursor: auto; flex-grow: 1"
        class="selectableButtonSeparator"
      ></button>
    </div>

    <!-- TAB: LAN settings -->
    <div style="margin-top: 12px">
      <div v-if="extraCfgViewIsLan">
        <div class="param" tabindex="0">
          <input
            type="checkbox"
            id="firewallAllowLan"
            :checked="firewallAllowLan" :disabled="changingFirewall"
            @change="changeFirewallFlag($event, 'KillSwitchSetAllowLAN', firewallAllowLan)"
          />
          <label class="defColor" for="firewallAllowLan"
            >{{ $t('Allow LAN traffic when OVPNPlus Firewall is enabled') }}</label
          >

          <button
            class="noBordersBtn flexRow"
            title="Help"
            v-on:click="$refs.helpAllowLAN.showModal()"
          >
            <img src="@/assets/question.svg" />
          </button>
          <ComponentDialog ref="helpAllowLAN" header="Info">
            <div>
              <p>
                This includes traffic to all private address spaces in RFC 1918,
                3927, 4291, 4193.
              </p>
              <div class="settingsGrayLongDescriptionFont">
                'Wi-Fi control' actions for untrusted networks will override this
                option.
              </div>
            </div>
          </ComponentDialog>
        </div>
        <div class="param" tabindex="0">
          <input
            type="checkbox"
            id="firewallAllowMulticast"
            :disabled="changingFirewall || !firewallAllowLan" :checked="firewallAllowMulticast"
            @change="changeFirewallFlag($event, 'KillSwitchSetAllowLANMulticast', firewallAllowMulticast)"
          />
          <label class="defColor" for="firewallAllowMulticast"
            >Allow Multicast when LAN traffic is allowed</label
          >
        </div>
      </div>
      <!-- TAB: Exceptions -->
      <div v-if="extraCfgViewIsExceptions">
        <div>
          <input
            class="settingsTextInput"
            style="width: calc(100% - 5px)"
            v-bind:class="{ badData: isExceptionsStringError === true }"
            placeholder="192.0.2.0/24, 198.51.100.1"
            v-model="firewallExceptions"
          />
          <button v-if="isExceptionsValueChanged" :disabled="saving"
            class="settingsButton" @click="discardExceptions">{{ $t('Discard changes') }}</button>
          <div class="fwDescription" style="margin-left: 0px; margin-top: 4px" tabindex="0">
            Enter a comma-separated list of IP addresses or subnets (using CIDR
            notation) that will be allowed through the firewall when enabled.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { isValidIpOrMask } from "@/helpers/helpers";
import ComponentDialog from "@/components/component-dialog.vue";

const sender = window.ipcSender;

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
    ComponentDialog,
  },
  props: { registerBeforeCloseHandler: Function },
  created() {
    window.addEventListener("beforeunload", this.onWindowClose);

    if (this.registerBeforeCloseHandler != null) {
      // Register handler which will be called before closing current view
      // Handler MUST be 'async' function and MUST return 'true' to allow to switch current view
      this.registerBeforeCloseHandler(this.applyUserExceptions);
    }
  },
  beforeUnmount() {
    window.removeEventListener("beforeunload", this.onWindowClose);
  },

  data: function () {
    return {
      extraCfgViewName: "", // possible values: "" or "lan" (LAN settings), "exceptions" (firewall exceptions)
      saving: false,
      changingFirewall: false,
      exceptionsDraft: "",
      isExceptionsValueChanged: false,
    };
  },
  mounted() {
    this.updatePersistentFwUiState();
  },

  methods: {
    async changeFirewallFlag(event, method, current) {
      const requested = event.target.checked;
      // The daemon's status notification is authoritative, even on failure.
      event.target.checked = current;
      if (this.changingFirewall || requested === current) return;
      this.changingFirewall = true;
      try {
        await sender[method](requested);
      } catch (error) {
        processError(error);
      } finally {
        this.changingFirewall = false;
      }
    },
    discardExceptions() {
      if (this.saving) return;
      this.exceptionsDraft = "";
      this.isExceptionsValueChanged = false;
    },
    async onWindowClose(event) {
      if (!this.isExceptionsValueChanged) return;
      event.preventDefault();
      event.returnValue = "";
      if (await this.applyUserExceptions()) sender.closeCurrentWindow();
    },
    async applyUserExceptions() {
      if (this.saving) return false;
      if (!this.isExceptionsValueChanged) return true;
      // when component closing ->  update changed user exceptions (if necessary)

      if (this.isExceptionsStringError) {
        // activate 'exceptions' view
        this.extraCfgViewName = "exceptions";

        sender.showMessageBoxSync({
          type: "warning",
          buttons: ["OK"],
          message: this.$t("Invalid firewall exceptions"),
          detail: this.$t("Check the IP addresses and subnet masks."),
        });

        return false;
      }

      const snapshot = this.firewallExceptions;
      this.saving = true;
      try {
        await sender.KillSwitchSetUserExceptions(snapshot);
        if (this.firewallExceptions !== snapshot) return false;
        this.isExceptionsValueChanged = false;
        return true;
      } catch (err) {
        this.extraCfgViewName = "exceptions";
        processError(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    updatePersistentFwUiState() {
      if (!this.$refs.radioFWPersistent || !this.$refs.radioFWOnDemand) return;
      if (this.$store.state.vpnState.firewallState.IsPersistent) {
        this.$refs.radioFWPersistent.checked = true;
        this.$refs.radioFWOnDemand.checked = false;
      } else {
        this.$refs.radioFWPersistent.checked = false;
        this.$refs.radioFWOnDemand.checked = true;
      }
    },
    async onPersistentFWChange(value) {
      this.updatePersistentFwUiState();
      if (this.changingFirewall || value === this.IsPersistent) return;
      this.changingFirewall = true;
      try {
        await sender.KillSwitchSetIsPersistent(value);
      } catch (e) {
        processError(e);
      } finally {
        this.changingFirewall = false;
        this.updatePersistentFwUiState();
      }
    },

    async onExtraCfgViewLan() {
      let isOK = true;
      if (this.extraCfgViewIsExceptions) {
        isOK = await this.applyUserExceptions();
      }
      if (isOK) this.extraCfgViewName = "lan";
    },
    onExtraCfgViewExceptions() {
      this.extraCfgViewName = "exceptions";
    },
  },
  watch: {
    IsPersistent() {
      this.updatePersistentFwUiState();
    },
  },
  computed: {
    IsPersistent: function () {
      return this.$store.state.vpnState.firewallState.IsPersistent;
    },
    firewallAllowApiServers() {
      return this.$store.state.vpnState.firewallState.IsAllowApiServers;
    },
    firewallAllowLan() {
      return this.$store.state.vpnState.firewallState.IsAllowLAN;
    },
    firewallAllowMulticast() {
      return this.$store.state.vpnState.firewallState.IsAllowMulticast;
    },

    isExceptionsStringError() {
      if (!this.firewallExceptions) return false;

      let masks = this.firewallExceptions.split(/[\s,;]+/);
      for (const m of masks) {
        if (!m) continue;
        if (!isValidIpOrMask(m)) return true;
      }
      return false;
    },

    firewallExceptions: {
      get() {
        return this.isExceptionsValueChanged
          ? this.exceptionsDraft : (this.$store.state.settings.firewallCfg.userExceptions || "");
      },
      set(value) {
        this.exceptionsDraft = value;
        this.isExceptionsValueChanged = true;
      },
    },

    firewallActivateOnConnect: {
      get() {
        return this.$store.state.settings.firewallActivateOnConnect;
      },
      set(value) {
        this.$store.dispatch("settings/firewallActivateOnConnect", value);
      },
    },
    firewallDeactivateOnDisconnect: {
      get() {
        return this.$store.state.settings.firewallDeactivateOnDisconnect;
      },
      set(value) {
        this.$store.dispatch("settings/firewallDeactivateOnDisconnect", value);
      },
    },

    extraCfgViewIsLan() {
      return this.extraCfgViewName === "" || this.extraCfgViewName === "lan";
    },
    extraCfgViewIsExceptions() {
      return this.extraCfgViewName === "exceptions";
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

div.fwDescription {
  @extend .settingsGrayLongDescriptionFont;
  margin-bottom: 17px;
  margin-left: 22px;
  max-width: 425px;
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
</style>
