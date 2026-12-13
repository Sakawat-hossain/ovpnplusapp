<template>
  <h1>{{ $t('Select membership') }}</h1>
  <div v-if="!catalog && !error" class="layout" aria-busy="true" aria-label="Membership plans">
    <div class="panel membership">
      <h2 class="tier">{{ $t('Premium membership') }}</h2>
      <div class="plans placeholders"><span v-for="n in 4" :key="n"></span></div>
    </div>
    <aside class="panel"><h2>{{ $t('Order information') }}</h2></aside>
  </div>
  <section v-else-if="!plans.length" class="panel" role="status">
    <p>{{ error ? "Plans are temporarily unavailable. Retrying automatically." : "No Premium plans are currently available." }}</p>
  </section>
  <div v-else class="layout">
    <div class="left">
      <section class="panel membership">
        <h2 class="tier">{{ $t('Premium membership') }}</h2>
        <fieldset class="plans"><legend>{{ $t('Membership period') }}</legend>
          <label v-for="p in plans" :key="p.id" class="choice">
            <input v-model="planId" type="radio" name="plan" :value="p.id">
            <span class="tile"><strong>{{ $t(periods[p.interval]) }}</strong><span class="price">{{ p.display }}</span><small>{{ dailyRate(p) }}</small></span>
          </label>
        </fieldset>
      </section>
      <h2>{{ $t('Select payment method') }}</h2>
      <section class="panel">
        <fieldset class="methods"><legend>{{ $t('Payment methods') }}</legend>
          <label v-for="m in eligible" :key="m.id" class="choice">
            <input v-model="methodId" type="radio" name="method" :value="m.id">
            <span class="tile"><span class="radio" aria-hidden="true"></span>{{ m.name }}<img v-if="m.logo" :src="m.logo" alt="" @error="$event.target.hidden = true"></span>
          </label>
        </fieldset>
        <p v-if="!eligible.length">{{ $t('No payment method is available for this plan.') }}</p>
        <p v-if="error" role="status">Rechecking prices automatically. Checkout will resume when connected.</p>
        <button class="primary" :disabled="!method || error" @click="checkout">{{ $t('Continue to checkout') }}</button>
      </section>
    </div>
    <aside class="panel"><h2>{{ $t('Order information') }}</h2>
      <dl aria-live="polite"><div><dt>{{ $t('Membership') }}</dt><dd>{{ plan.name }}</dd></div>
        <div v-if="method"><dt>{{ $t('Payment method') }}</dt><dd>{{ method.name }}</dd></div>
        <div class="total"><dt>{{ $t('Subtotal') }}</dt><dd>{{ plan.display }}</dd></div></dl>
      <p class="note">{{ $t('You can review taxes and the final total before paying.') }}</p>
      <a class="help" :href="support">{{ $t('Billing support') }} <span aria-hidden="true">›</span></a>
    </aside>
  </div>
</template>

<script>
import config from "@/config";
import { usePanelData } from "@/helpers/usePanelData";

const daysByPeriod = { 1: 30, 2: 365, 3: 7, 4: 182 };
export default {
  setup() {
    const { data, error } = usePanelData(window.readCatalog);
    return { catalog: data, error };
  },
  data() {
    return { planId: null, methodId: null,
      support: config.URLSupport, periods: { 1: "1 month", 2: "12 months", 3: "1 week", 4: "6 months" } };
  },
  computed: {
    plans() {
      return [...(this.catalog?.plans || [])].sort((a, b) => daysByPeriod[b.interval] - daysByPeriod[a.interval]);
    },
    plan() { return this.plans.find(p => p.id === this.planId); },
    eligible() { return (this.catalog?.methods || []).filter(m => this.plan && m.minimum <= this.plan.price); },
    method() { return this.eligible.find(m => m.id === this.methodId); },
  },
  watch: {
    plans(items) {
      if (!items.some(p => p.id === this.planId)) {
        this.planId = (items.find(p => p.interval === 1) || items[0])?.id ?? null;
      }
    },
    eligible(items) {
      if (!items.some(m => m.id === this.methodId)) this.methodId = items[0]?.id ?? null;
    },
  },
  methods: {
    dailyRate(plan) {
      const days = daysByPeriod[plan.interval];
      const currency = plan.display.match(/\b[A-Z]{3}\b/)?.[0];
      return days && currency ? "≈ " + currency + " " + (plan.price / days).toFixed(2) + "/day" : plan.name;
    },
    checkout() {
      if (!this.plan || !this.method || this.error) return;
      const url = new URL("user/membership", config.PanelURL);
      url.searchParams.set("plan", this.plan.id);
      url.searchParams.set("method", this.method.id);
      window.location.assign(url.href);
    },
  },
};
</script>

<style>
:root{color-scheme:light;--base:#f7f7f7;--panel:#fff;--fg:#17171a;--muted:#54545c;--border:#dedee3;--gold:#ffb000;--ink:#875000;--tint:#fff8e8}
*{box-sizing:border-box}body{margin:0;background:var(--base);color:var(--fg);font:15px/1.45 "Segoe UI",sans-serif}
main{max-width:1120px;padding:26px clamp(20px,4vw,48px) 36px;margin:auto}
h1,h2,p{margin:0}h1{font-size:25px;font-weight:600;margin-bottom:20px}h2{font-size:17px;font-weight:600}
.layout{display:grid;grid-template-columns:minmax(0,2.15fr) minmax(225px,1fr);gap:24px;align-items:start}
.left{display:grid;gap:14px;min-width:0}.left>h2{margin-top:8px}
.panel{padding:20px;background:var(--panel);border:1px solid var(--border);border-radius:9px;min-width:0}
.membership h2{color:var(--ink);padding:0 0 12px;border-bottom:2px solid var(--gold);margin-bottom:18px}
fieldset{min-width:0;border:0;margin:0;padding:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(104px,1fr))}
legend{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.choice{position:relative;cursor:pointer}.choice input{position:absolute;opacity:0}
.tile{display:flex;height:100%;min-height:95px;flex-direction:column;justify-content:center;gap:4px;border:1px solid var(--border);border-radius:6px;padding:12px;overflow-wrap:anywhere}
.tile strong{font-size:14px}.tile small,.note{color:var(--muted)}input:checked+.tile{border-color:var(--gold);background:var(--tint)}
input:checked+.tile .price,.total dd,a{color:var(--ink)}input:focus-visible+.tile,:is(a,button):focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.methods .tile{min-height:48px;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px}
.methods img{max-width:42px;height:22px;margin-inline-start:auto;object-fit:contain;background:#fff;border-radius:3px}
.radio{width:14px;height:14px;border:1px solid var(--muted);border-radius:50%}input:checked+.tile .radio{border:4px solid var(--gold)}
button{font:inherit;cursor:pointer;border:0;border-radius:6px;padding:10px 24px;margin-top:20px}.primary{background:var(--gold);color:#181818;font-weight:600}.primary:disabled{opacity:.5;cursor:default}
dl{margin:12px 0}dl div{display:flex;justify-content:space-between;gap:12px;padding:14px 0;border-bottom:1px solid var(--border)}dd{margin:0;text-align:right;font-weight:600}.total dd{font-size:21px}.note{font-size:13px;margin-bottom:18px}
main{padding:24px clamp(20px,4.8vw,48px) 36px}
h1{font-size:21px;font-weight:500;margin-bottom:22px}
h2{font-weight:500}
.panel{border:0;border-radius:0;padding:18px 16px}
.membership{padding:0}
.membership .tier{margin:0;padding:12px 16px;text-align:center;font-size:15px}
.plans{padding:24px;gap:12px;grid-template-columns:repeat(4,minmax(0,1fr))}
.plans .tile{align-items:center;text-align:center;min-height:104px;padding:8px;font-size:14px;gap:3px}
.plans .tile strong{font-weight:500}
.methods{gap:12px}.methods .tile{min-height:45px}
.placeholders { display: grid; }
.placeholders span { height: 104px; border-radius: 6px; background: var(--base); }
.primary{display:block;min-width:232px;margin-top:20px;border-radius:4px}
.help{display:flex;align-items:center;justify-content:space-between;background:var(--base);font-weight:500;padding:12px;text-decoration:none}
@media(max-width:750px){.layout{grid-template-columns:1fr}.plans{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
