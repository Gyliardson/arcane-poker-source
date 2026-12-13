import definitions from './locales.json';

export type Locale = keyof typeof definitions;
export type DisplayLocale = Locale | 'en-XA';
export type LocalePreference = Locale | 'auto';
export const localeDefinitions = definitions;
export const supportedLocales = Object.keys(definitions) as Locale[];
export const fallbackLocale = 'en';

const storageKey = 'arcane_poker_locale';
let pagePreference: LocalePreference | undefined;

// A session value can supersede a previously saved choice when a persistent write fails.
export function readLocalePreference(): LocalePreference {
  if (pagePreference) return pagePreference;
  for (const name of ['sessionStorage', 'localStorage'] as const) {
    try {
      const saved = window[name].getItem(storageKey);
      if (saved === 'auto') return saved;
      const supported = supportedLocales.find(locale => locale === saved);
      if (supported) return supported;
    } catch {
      // Access or reads can be denied independently for each storage.
    }
  }
  return 'auto';
}

function negotiateLocale(): Locale {
  for (const tag of [...(navigator.languages ?? []), navigator.language]) {
    if (!tag) continue;
    try {
      const { language } = new Intl.Locale(tag);
      const locale = supportedLocales.find(code => definitions[code].language === language);
      if (locale) return locale;
    } catch {
      // Skip malformed language tags and continue in browser preference order.
    }
  }
  return fallbackLocale;
}

export async function loadLanguage<T>(
  preference: LocalePreference,
  load: (locale: Exclude<DisplayLocale, typeof fallbackLocale>) => Promise<T>,
  fallback: () => T | Promise<T>,
  initial = false,
): Promise<{ locale: DisplayLocale; catalog: T; languageFailed: boolean }> {
  const pseudo = initial && import.meta.env.MODE !== 'web' && new URLSearchParams(location.search).get('pseudo') === '1';
  const locale = pseudo ? 'en-XA' : preference === 'auto' ? negotiateLocale() : preference;
  if (locale === fallbackLocale) return { locale, catalog: await fallback(), languageFailed: false };
  try {
    return { locale, catalog: await load(locale), languageFailed: false };
  } catch {
    return { locale: fallbackLocale, catalog: await fallback(), languageFailed: true };
  }
}

export function persistLocale(preference: LocalePreference) {
  pagePreference = preference;
  let persisted = false;
  try {
    window.localStorage.setItem(storageKey, preference);
    persisted = true;
  } catch {
    // A session write can still retain the choice across same-tab navigation.
  }
  try {
    if (persisted) window.sessionStorage.removeItem(storageKey);
    else window.sessionStorage.setItem(storageKey, preference);
  } catch {
    // The module retains the preference for this page when storage is blocked.
  }
}
