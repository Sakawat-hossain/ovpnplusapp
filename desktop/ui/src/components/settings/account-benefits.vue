<template>
  <section v-if="options.frozen_until">
    <p>{{ $t('Membership paused until') }} {{ new Date(options.frozen_until * 1000).toLocaleString() }}</p>
    <button class="settingsButton" :disabled="busy" @click="apply('resume')">{{ $t('Resume membership') }}</button>
  </section>
  <details v-else>
    <summary>{{ $t('Redeem a code') }}</summary>
    <form @submit.prevent="apply('redeem')">
      <input v-model.trim="code" :placeholder="$t('Trial or promotion code')" :aria-label="$t('Trial or promotion code')" maxlength="48" required />
      <button class="settingsButton" :disabled="busy || !code">{{ $t('Redeem') }}</button>
    </form>
  </details>
  <details v-if="options.can_freeze && !options.frozen_until">
    <summary>{{ $t('Pause membership') }}</summary>
    <p>{{ $t('VPN access stops during a pause. Your expiry extends by the time paused. You can pause once every {interval} days for up to {days} days.').replace('{interval}', options.freeze_interval).replace('{days}', options.freeze_days) }}</p>
    <p v-if="!disconnected">{{ $t('Disconnect the VPN first.') }}</p>
    <form v-else @submit.prevent="apply('freeze')">
      <label>{{ $t('Days') }} <input type="number" min="1" :max="options.freeze_days" required v-model.number="days" /></label>
      <button class="settingsButton" :disabled="busy">{{ $t('Pause membership') }}</button>
    </form>
  </details>
  <p v-if="message" role="status">{{ message }}</p>
</template>
<script>
export default {
  data() { return { days: 1, code: '', busy: false, message: '' }; },
  computed: {
    options() { return this.$store.state.vpnState.desktopOptions; },
    disconnected() { return this.$store.getters['vpnState/isDisconnected']; },
  },
  methods: {
    async apply(action) {
      if (this.busy) return;
      const account = this.$store.state.account.session.AccountID;
      const data = { action };
      this.busy = true;
      this.message = '';
      try {
        if (action === 'freeze') {
          data.days = this.days;
          const choice = await window.ipcSender.showMessageBoxSync({ type: 'question',
            message: `Pause VPN access on all devices for ${data.days} day(s)?`,
            buttons: ['Cancel', 'Pause'], defaultId: 0, cancelId: 0 });
          if (choice !== 1 || !this.disconnected) return;
        }
        if (action === 'redeem') data.code = this.code;
        const result = await window.ipcSender.Desktop(account, 'benefits', data);
        this.code = '';
        this.message = 'Membership updated. Expires ' + new Date(result.expires * 1000).toLocaleString();
        await window.ipcSender.SessionStatus().catch(() => {});
      } catch {
        this.message = action === 'redeem' ? 'Could not redeem this code. Check your code and plan eligibility.' : 'Check your membership status and try again.';
      } finally { this.busy = false; }
    },
  },
};
</script>
<style scoped>
form { display:flex; align-items:center; gap:12px; margin:8px 0; }
input { padding:6px; min-width:0; }
</style>
