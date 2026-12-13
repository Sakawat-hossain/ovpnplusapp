<template>
  <section>
    <p v-if="loadError" role="status">{{ $t("Statistics unavailable") }}</p>
    <table v-if="rows.length">
      <thead><tr><th>{{ $t('This PC') }}</th><th>{{ $t('Download') }}</th><th>{{ $t('Upload') }}</th></tr></thead>
      <tbody><tr v-for="(row,index) in rows" :key="index">
        <td>{{ $t(index ? 'This month' : 'Today') }}</td><td>{{ formatBytes(row.rx) }}</td><td>{{ formatBytes(row.tx) }}</td>
      </tr></tbody>
    </table>
    <p>{{ $t('Counts tunnel traffic while the app is running.') }}</p>
    <template v-if="supportsMeasurement">
    <button class="settingsButton" @click="measure" :disabled="busy || !available">{{ $t(busy ? 'Measuring…' : 'Test connection quality') }}</button>
    <p role="status" v-if="!available">{{ $t('Connect in All apps mode to measure latency and packet loss.') }}</p>
    <p role="status" v-else-if="result">{{ result }}</p>
    </template>
  </section>
</template>
<script>
import { Platform, PlatformEnum } from "@/platform/platform";
import { formatBytes } from '@/helpers/traffic';
export default {
  data() { return { rows: [], timer: null, loadError: false, loading: false, busy: false, result: '' }; },
  computed: {
    supportsMeasurement() { return Platform() === PlatformEnum.Windows; },
    available() {
      const vpn = this.$store.state.vpnState;
      return this.$store.getters['vpnState/isConnected'] && !vpn.connectionInfo?.IsPaused && !vpn.splitTunnelling?.IsEnabled;
    },
  },
  watch: { '$store.state.vpnState.connectionInfo'() { this.result = ''; } },
  mounted() {
    this.update();
    this.timer = setInterval(() => this.update(), 5000);
  },
  beforeUnmount() { clearInterval(this.timer); },
  methods: {
    formatBytes,
    async update() {
      if (this.loading) return;
      this.loading = true;
      try {
        this.rows = await window.ipcSender.NetworkTotals();
        this.loadError = false;
      } catch {
        this.loadError = true;
      } finally { this.loading = false; }
    },
    async measure() {
      this.result = '';
      this.busy = true;
      try {
        const {latency,jitter,lost} = await window.ipcSender.MeasureTunnel();
        this.result = latency === null ? 'No replies from 1.1.1.1. ICMP may be blocked.' :
          `1.1.1.1 · Latency ${latency} ms · Jitter ${jitter === null ? '—' : jitter + ' ms'} · Loss ${lost}/6 (${Math.round(lost*100/6)}%)`;
      } catch { this.result = 'Measurement interrupted. Try again.'; }
      finally { this.busy = false; }
    },
  },
};
</script>
<style scoped>
table { width: 100%; text-align: start; margin-top: 16px; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th,td { padding: 10px 0; border-bottom: 1px solid var(--surface-border); }
th { color: var(--text-muted); font-weight: 500; }
th:not(:first-child), td:not(:first-child) { text-align: end; }
p { color: var(--text-muted); line-height: 1.5; }
</style>
