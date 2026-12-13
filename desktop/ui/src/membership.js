import { createApp } from "vue";
import Membership from "./views/Membership.vue";
import "./components/scss/scrollbars.css";

import { labelFor, resolveLanguage } from "./helpers/language";

window.membershipLanguage().catch(() => ({})).then(({ preference, system, translations }) => {
  const language = resolveLanguage(preference, system);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  const app = createApp(Membership);
  app.config.globalProperties.$t = key => labelFor(key, language, translations);
  app.mount("#membership");
});
