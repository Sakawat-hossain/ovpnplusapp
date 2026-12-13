<template>
  <section class="check">
    <p>{{ $t('Check DNS, direct HTTPS, public IP and system proxy settings.') }}</p>
    <button class="settingsButton" :disabled="checking" @click="run">{{ $t(checking ? "Checking…" : "Check connection") }}</button>
    <div aria-live="polite">
      <p v-if="error" role="alert">{{ error }}</p>
      <template v-if="report">
        <label for="connection-report">{{ $t('Results to review before sharing') }}</label>
        <textarea id="connection-report" ref="reportField" readonly :value="report" rows="8"></textarea>
        <button class="settingsButton" @click="copyReport">{{ $t(copyLabel) }}</button>
      </template>
    </div>
  </section>
</template>
<script>
const sender = window.ipcSender;
export default {
  data() {
    return { checking: false, report: "", error: "", copyLabel: "Copy results" };
  },
  methods: {
    async run() {
      if (this.checking) return;
      this.checking = true;
      this.error = this.report = "";
      this.copyLabel = "Copy results";
      try {
        this.report = await sender.CheckWindowsConnectivity();
      } catch (err) {
        this.error = err.message || "The check could not finish. Try again.";
      } finally {
        this.checking = false;
      }
    },
    async copyReport() {
      try {
        await navigator.clipboard.writeText(this.report);
        this.copyLabel = "Copied";
      } catch {
        this.$refs.reportField.select();
        this.copyLabel = "Use the copy shortcut";
      }
    },
  },
};
</script>
<style scoped>
.check p { margin: 16px 0 12px; line-height: 1.5; }
.check label { display: block; margin: 18px 0 8px; }
.check textarea {
  box-sizing: border-box; width: 100%; resize: vertical; padding: 10px;
  background: var(--surface-color); color: var(--text-color); border: 1px solid var(--control-border);
  border-radius: 6px; margin: 0 0 8px; font: 12px/1.5 Consolas, monospace;
}
.check button { min-height: 32px; padding: 4px 12px; }
</style>
