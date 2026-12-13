<template>
  <section class="support flexColumn">
    <h2 class="settingsTitle">{{ $t('Support') }}</h2>
    <label for="help-search" class="helpTitle">{{ $t('Search help') }}</label>
    <input dir="auto" id="help-search" v-model="query" type="search" autocomplete="off"
      :placeholder="$t('Search by topic or app')" />
    <p v-if="query.trim()" role="status">
      {{ matches.length ? $t('Results') + ' · ' + matches.length : $t('No matching topics. Try a different search or contact support below.') }}
    </p>
    <button v-for="topic in matches" :key="topic.title" type="button" class="topicLink"
      aria-haspopup="dialog" @click="showTopic(topic)">
      {{ $t(topic.title) }} <img src="@/assets/question.svg" alt="" />
    </button>
    <ComponentDialog ref="topicInfo" :header="$t(selectedTopic?.title || 'Info')">
      <p v-if="selectedTopic">{{ $t(selectedTopic.body) }}</p>
    </ComponentDialog>
    <SupportChat :key="$store.state.account.session.AccountID" />
  </section>
</template>

<script>
import ComponentDialog from '@/components/component-dialog.vue';
import SupportChat from './support-chat.vue';

export default {
  components: { ComponentDialog, SupportChat },
  data() {
    return { selectedTopic: null, query: "" };
  },
  computed: {
    topics() {
      return [
        {
          title: "VPN connected but an app is offline",
          keywords: "OneDrive sync Chrome browser proxy split tunnel Microsoft Store",
          body: "Run Settings → Connection → Connection check. Review the system and environment proxy entries. In Connection mode, check how the affected app is routed, then reopen the app.",
        },
        {
          title: "Cannot connect to a server",
          keywords: "timeout UDP TCP port handshake login authentication",
          body: "If the server declines your login, check your account and the server tier. If the connection times out, try Auto transport in Connection settings.",
        },
        {
          title: "Websites fail to load by name",
          keywords: "DNS domain lookup resolver",
          body: "Run Settings → Connection → Connection check and look at the DNS result. If you set a custom server under Settings → DNS, verify its address and try the check again.",
        },
        {
          title: "Device limit reached",
          keywords: "sign out add another device phone Android QR",
          body: "In Settings → Account, choose Manage signed-in devices and sign out a device you no longer use. On your new device, sign in with the same account.",
        },
        {
          title: "Payments and renewal",
          keywords: "upgrade billing subscription expired Free Premium",
          body: "In Settings → Account, choose Upgrade or Renew to see current prices and payment options.",
        },
        {
          title: "Pick a server with lower latency",
          keywords: "slow speed ping fastest lag",
          body: "In the server list, choose Fastest or sort by latency to see the lowest measured ping first. Check Fastest server settings if a location you want is excluded.",
        },
      ];
    },
    matches() {
      const terms = this.query.trim().normalize().toLowerCase().split(/\s+/).filter(Boolean);
      return this.topics.filter(({ title, body, keywords }) => {
        const text = [title, body, keywords, this.$t(title), this.$t(body)].join(" ").normalize().toLowerCase();
        return terms.every(term => text.includes(term));
      });
    },
  },
  methods: {
    async showTopic(topic) {
      this.selectedTopic = topic;
      await this.$nextTick();
      this.$refs.topicInfo.showModal();
    },
  },
};
</script>

<style scoped>
.support { align-items: stretch; gap: 8px; height: auto; }
.support > * { flex-shrink: 0; }
.support p { margin: 2px 0 6px; line-height: 1.5; }
.support label { display: block; margin: 8px 0; }
.support .helpTitle { margin: 16px 0 0; font-size: 15px; font-weight: 600; }
.support input[type="search"] {
  width: 100%; min-height: 36px; box-sizing: border-box; padding: 6px 10px;
  background: var(--surface-color); color: inherit; border: 1px solid var(--surface-border);
  border-radius: 6px;
}
.support input[type="search"]:focus-visible { outline: 2px solid var(--link-color); }
.support button.topicLink {
  width: 100%;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
  padding: 7px 0;
  border: 0;
  border-bottom: 1px solid var(--surface-border);
  background: transparent;
  color: var(--text-color);
  text-align: start;
  cursor: pointer;
}
.support button.topicLink:hover { color: var(--link-color); }
.topicLink img { width: 14px; height: 14px; }
.support button { align-self: flex-start; min-height: 32px; padding: 4px 12px; }
</style>
