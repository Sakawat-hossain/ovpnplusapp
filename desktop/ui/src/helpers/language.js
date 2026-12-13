import labels from './translations.json';

const canonical = new Map(Object.keys(labels).map(key => [key.toLowerCase(), key]));
const index = { bn: 0, zh: 1, ru: 2, ar: 3 };
export function resolveLanguage(preference, system) {
  const requested = !preference || preference === 'system'
    ? (system || globalThis.navigator?.language || 'en').toLowerCase().split(/[-_]/)[0]
    : preference;
  return Object.hasOwn(index, requested) ? requested : 'en';
}

export function labelFor(key, language, translations) {
  if (typeof key !== 'string') return key;
  const id = canonical.get(key.toLowerCase()) || key;
  const override = translations?.[language]?.[key] ?? translations?.[language]?.[id];
  if (typeof override === 'string' && override.trim()) return override;
  const value = labels[id]?.[index[language]];
  return value || key;
}

export function translate(store, key, system) {
  return labelFor(key, resolveLanguage(store.state.settings.displayLanguage, system),
    store.state.vpnState.desktopOptions?.translations);
}
