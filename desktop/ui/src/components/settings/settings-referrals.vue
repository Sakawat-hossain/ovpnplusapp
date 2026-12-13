<template>
  <section class="referrals" :dir="locale === 'ar' ? 'rtl' : 'ltr'" aria-labelledby="refer-title">
    <h2 id="refer-title">{{ $t('Refer friends') }}</h2>
    <p v-if="error" role="status">{{ $t('Referral updates are unavailable. Retrying automatically.') }}</p>
    <div v-if="!data && !error" class="invite placeholder" aria-busy="true"></div>
    <template v-if="data">
      <div class="invite">
        <div class="actions">
          <div class="code">
            {{ $t('Your invite code') }}
            <strong dir="ltr">{{ data.code }}</strong>
          </div>
          <button class="inviteButton" @click="copy(data.invite_url, 'Invite link copied')">
            {{ $t('Copy invite link') }}
          </button>
          <button class="settingsButton" @click="copy(data.code, 'Code copied')">
            {{ $t('Copy code') }}
          </button>
        </div>
        <p aria-live="polite">{{ feedback }}</p>
        <button class="rulesLink" type="button" aria-haspopup="dialog" @click="$refs.rules.showModal()">
          <img src="@/assets/question.svg" alt="" />
          {{ $t('How rewards work') }}
        </button>
        <ComponentDialog ref="rules" :header="$t('How rewards work')">
          <p class="ruleText">{{ data.rules }}</p>
        </ComponentDialog>
      </div>
      <div class="overview">
        <dl>
          <div>
            <dt>{{ $t('Successfully referred') }}</dt>
            <dd>{{ data.referred.toLocaleString(locale) }} <small>{{ unitName(data.referred, 'person') }}</small></dd>
          </div>
          <div>
            <dt>{{ $t('Bonus obtained') }}</dt>
            <dd>{{ duration(data.bonus_seconds, 3600) }} <small>{{ unitName(data.bonus_seconds / 3600, 'hour') }}</small></dd>
          </div>
          <div>
            <dt>{{ $t('Total earned') }}</dt>
            <dd>{{ duration(data.bonus_seconds, 86400) }} <small>{{ unitName(data.bonus_seconds / 86400, 'day') }}</small></dd>
          </div>
        </dl>
        <section class="history" aria-labelledby="reward-title">
          <h3 id="reward-title">{{ $t('My rewards') }} <span>{{ $t('(Last 10 records)') }}</span></h3>
          <div v-if="!data.rewards.length" class="empty">
            <svg aria-hidden="true" viewBox="0 0 40 46" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
              <path d="M4 3h21l11 11v29H4zM25 3v11h11M12 23h16M12 31h12" />
            </svg>
            <p>{{ $t('No referral rewards yet. Invite friends now!') }}</p>
          </div>
          <ul v-else>
            <li v-for="item in data.rewards.slice(0, 10)" :key="item.id">
              <time>{{ new Date(item.date).toLocaleDateString(locale) }}</time>
              <b>+{{ duration(item.seconds, 3600) }} {{ unitName(item.seconds / 3600, 'hour') }}</b>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </section>
</template>
<script>
import { resolveLanguage } from "@/helpers/language";
import { usePanelData } from "@/helpers/usePanelData";

import ComponentDialog from '@/components/component-dialog.vue';

export default {
  components: { ComponentDialog },
  props: { accountID: { type: String, required: true }, visible: Boolean },
  setup(props) {
    return usePanelData(snapshot => window.ipcSender.GetReferrals(snapshot, props.accountID));
  },
  watch: {
    visible(show) {
      if (show) this.refresh();
      else this.feedback = "";
    },
  },
  data() {
    return { feedback: "" };
  },
  computed: {
    locale() {
      return resolveLanguage(this.$store.state.settings.displayLanguage, document.documentElement.lang);
    },
  },
  methods: {
    unitName(count, unit) {
      const form = new Intl.PluralRules(this.locale).select(count);
      if (this.locale === "ru" && unit === "day" && form === "few") return "дня";
      if (this.locale === "ar") {
        if (form === "two") return { person: "شخصان", hour: "ساعتان", day: "يومان" }[unit];
        if (form !== "few") return this.$t(unit);
      }
      return this.$t(form === "one" ? unit : unit === "person" ? "people" : unit + "s");
    },
    duration(seconds, unit) {
      const value = seconds / unit;
      if (value > 0 && value < 0.01) return "<0.01";
      return value.toLocaleString(this.locale, { maximumFractionDigits: 2 });
    },
    async copy(value, message) {
      try {
        await navigator.clipboard.writeText(value);
        this.feedback = this.$t(message);
      } catch {
        this.feedback = value;
      }
    },
  },
};
</script>
<style scoped>
.referrals {
  color: var(--text-color);
  font-variant-numeric: tabular-nums;
}
.placeholder { min-height: 68px; }
.actions, li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
h2, h3, dl, dd, ul, .empty p { margin: 0; }
h2 { font-size: 19px; line-height: 26px; }
.invite, dl > div, .history {
  background: var(--surface-color);
  border: 1px solid var(--surface-border);
  border-radius: 10px;
  padding: 14px 16px;
  min-width: 0;
}
.invite {
  margin: 14px 0 10px;
  border-top: 3px solid var(--accent-color);
}
.code { margin-right: auto; color: var(--text-muted); }
.code strong {
  display: block;
  margin-top: 4px;
  color: var(--text-color);
  font-size: 17px;
  line-height: 22px;
  letter-spacing: .06em;
  user-select: text;
}
.invite p { margin: 8px 0 0; line-height: 19px; overflow-wrap: anywhere; user-select: text; }
.invite p:empty { margin: 0; }
.inviteButton {
  padding: 8px 12px;
  background: var(--accent-color);
  color: #15120b;
  border: 0;
  border-radius: 7px;
  font-weight: 600;
  cursor: pointer;
}
.rulesLink {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  min-height: 26px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--link-color);
  cursor: pointer;
}
.rulesLink img { width: 14px; height: 14px; }
.rulesLink:hover { text-decoration: underline; }
.invite .ruleText { line-height: 1.6; max-width: 650px; }
.overview, dl { display: grid; gap: 10px; }
.overview { grid-template-columns: minmax(0, 36fr) minmax(0, 64fr); }
dl { grid-template-rows: repeat(3, minmax(100px, 1fr)); }
dd {
  margin-top: 20px;
  color: var(--link-color);
  font-size: 21px;
  line-height: 26px;
  overflow-wrap: anywhere;
}
dd small, h3 { font-size: 13px; font-weight: 500; }
dd small, .empty p, .empty svg, .empty path { color: inherit; }
.history { display: flex; flex-direction: column; }
h3 span { margin-left: 4px; color: var(--text-muted); font-weight: 400; }
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}
.empty svg { width: 38px; opacity: .55; }
ul { margin-top: 8px; padding: 0; }
li { padding: 5px 0; border-top: 1px solid var(--surface-border); }
time { color: var(--text-muted); }
li b { color: var(--link-color); font-weight: 600; }
</style>
