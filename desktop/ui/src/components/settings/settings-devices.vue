<template>
  <details @toggle="toggle">
    <summary>{{ $t('Manage signed-in devices') }}</summary>
    <p v-if="error" role="alert">{{ $t('Could not update devices. Reopen to retry.') }}</p>
    <template v-if="data">
      <div class="device" v-for="device of data.sessions" :key="device.id">
        <div>{{ device.device_name || $t('Device') }}<br><small>{{ new Date(device.last_seen_at).toLocaleString() }}</small></div>
        <strong v-if="device.id === data.current">{{ $t('This PC') }}</strong>
        <button v-else class="settingsButton" :disabled="busy" @click="revoke(device)">{{ $t('Sign out') }}</button>
      </div>
      <details><summary>{{ $t('Recent sign-ins') }}</summary>
        <p v-for="item of data.history" :key="item.id">{{ item.device || $t('Device') }} · {{ item.created_at }}
          <strong v-if="item.unusual">{{ $t('Multiple sign-ins within 10 minutes') }}</strong></p>
      </details>
    </template>
  </details>
</template>
<script>
export default {
  data() { return { data: null, error: false, busy: false, timer: null }; },
  beforeUnmount() { clearInterval(this.timer); },
  methods: {
    toggle(event) {
      clearInterval(this.timer);
      if (event.target.open) {
        this.load();
        this.timer = setInterval(() => this.load(), 30000);
      }
    },
    async revoke(device) {
      const response = await window.ipcSender.showMessageBoxSync({ type: 'question', buttons: [this.$t('Cancel'), this.$t('Sign out')],
        defaultId: 0, cancelId: 0, message: this.$t('Sign out') + ' · ' + (device.device_name || this.$t('Device')) + '?' });
      if (response === 1) await this.load(device.id);
    },
    async load(id) {
      if (this.busy) return;
      this.busy = true;
      try {
        this.data = await window.ipcSender.Desktop(this.$store.state.account.session.AccountID, id ? 'revoke' : 'devices', { id: id || '' });
        this.error = false;
        if (id) await window.ipcSender.SessionStatus();
      } catch { this.error = true; }
      finally { this.busy = false; }
    },
  },
};
</script>
<style scoped>
.device { display:flex; align-items:center; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--surface-border); overflow-wrap:anywhere; }
.device button, strong { flex:none; margin-left:8px; }
small { color:var(--text-muted); }
</style>
