<template>
  <section class="serviceInbox" :aria-label="$t('Service inbox')">
    <h2 class="settingsTitle">{{ $t('Service inbox') }}</h2>
    <p role="alert" v-if="syncError">Could not sync read status. Reopen the inbox to retry.</p>
    <p v-if="error" role="status">Inbox updates are unavailable. Retrying automatically.</p>
    <div v-else-if="!items" class="notice placeholder" aria-busy="true"></div>
    <p v-else-if="!notices.length" role="status">{{ $t('No service notices for your selected location.') }}</p>
    <div v-if="notices.length" class="noticeList">
      <details v-for="item in notices" :key="item.id" class="notice" @toggle="onToggle(item.id, $event)">
        <summary>
          <span class="noticeIcon" aria-hidden="true"></span>
          <span class="noticeTitle">{{ item.title }}</span>
          <span v-if="!readIds.includes(item.id)" class="unreadDot" role="img" aria-label="Unread"></span>
          <span class="preview">{{ item.body }}</span>
        </summary>
        <div class="noticeContent">
          <p class="message">{{ item.body }}</p>
          <p class="meta">{{ item.kind }} · {{ item.location || $t('All locations') }} · {{ date(item.published_at) }}</p>
        </div>
      </details>
    </div>
  </section>
</template>

<script>
import { usePanelData } from "@/helpers/usePanelData";

export default {
  props: { visible: Boolean },
  emits: ["unread"],
  setup() {
    const { data, error, refresh } = usePanelData(window.ipcSender.GetServiceNotices);
    return { items: data, error, refresh };
  },
  data() { return { readIds: [], syncError: false }; },
  computed: {
    storageKey() { return "service-inbox-read:" + this.$store.state.account.session.AccountID; },
    notices() {
      const vpn = this.$store.state.vpnState;
      const selected = this.$store.state.settings.serverEntry;
      const locations = [selected];
      if (this.$store.getters["vpnState/isConnected"]) {
        const serverIP = vpn.connectionInfo?.ServerIP;
        const servers = this.$store.getters["vpnState/activeServers"] || [];
        locations.push(servers.find(server => server.hosts?.some(host => host.host === serverIP)));
      }
      const hosts = new Set(locations.flatMap(server => (server?.hosts || []).map(host => host.hostname?.replace(/^wg-/, 'server-'))));
      return (this.items || []).filter(item => !item.host || hosts.has(item.host));
    },
    unread() { return this.notices.filter(item => !this.readIds.includes(item.id)).length; },
  },
  watch: {
    items(items) {
      if (!items?.length) return;
      const pending = items.filter(item => !item.read && this.readIds.includes(item.id)).map(item => item.id);
      this.readIds = [...new Set([...this.readIds, ...items.filter(item => item.read).map(item => item.id)])].slice(-200);
      if (pending.length) this.save({ read: pending });
    },
    unread: { immediate: true, handler(count) { this.$emit("unread", count); } },
    visible(show) { if (show) this.refresh(); },
  },
  mounted() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || "[]");
      if (Array.isArray(saved)) this.readIds = saved;
    } catch { /* Reading notices still works when local storage is unavailable. */ }
  },
  methods: {
    async save(data) {
      try {
        await window.ipcSender.Desktop(this.$store.state.account.session.AccountID, 'savePreferences', data);
        this.syncError = false;
      } catch { this.syncError = true; }
    },
    onToggle(id, event) {
      if (!event.target.open || this.readIds.includes(id)) return;
      this.readIds = [...this.readIds.slice(-199), id];
      this.save({ read: [id] });
      try { localStorage.setItem(this.storageKey, JSON.stringify(this.readIds)); } catch { /* Session-only read state. */ }
    },
    date(value) { return new Date(value).toLocaleString(); },
  },
};
</script>
<style scoped>
.settingsTitle { margin: 0; }
.placeholder { height: 90px; margin-top: 12px; }
.noticeList {
  display: grid;
  gap: 24px;
  margin-top: 12px;
}
.notice {
  min-width: 0;
  border-inline-start: 6px solid var(--accent-color);
  background: var(--surface-color);
  color: var(--text-color);
}
.notice summary {
  position: relative;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  align-content: start;
  column-gap: 11px;
  row-gap: 8px;
  min-height: 90px;
  padding: 10px 28px 14px 11px;
  cursor: pointer;
  list-style: none;
}
.notice summary::-webkit-details-marker { display: none; }
.notice summary:focus-visible {
  outline: 2px solid var(--link-color);
  outline-offset: -2px;
}
.noticeIcon {
  width: 18px;
  height: 18px;
  margin-top: 1px;
  background: var(--accent-color);
  mask: url("@/assets/inbox-info.svg") center / contain no-repeat;
}
.noticeTitle { font-size: 15px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
.unreadDot {
  position: absolute;
  inset-block-start: 10px;
  inset-inline-end: 10px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-color);
}
.preview {
  grid-column: 2;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 16px;
}
.notice[open] summary { min-height: 0; padding-bottom: 8px; }
.notice[open] .preview { display: none; }
.noticeContent { padding: 0 28px 14px 40px; }
.message { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; line-height: 1.5; }
.meta { color: var(--text-muted); font-size: 12px; margin: 12px 0 0; overflow-wrap: anywhere; }
</style>
