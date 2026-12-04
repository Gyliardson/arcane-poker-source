import definitions from './locales.json';

export type Locale = keyof typeof definitions;
export type DisplayLocale = Locale | 'en-XA';
export const localeDefinitions = definitions;
export const supportedLocales = Object.keys(definitions) as Locale[];

const storageKey = 'arcane_poker_locale';

function detectLocale(): DisplayLocale {
  if (import.meta.env.MODE !== 'web' && new URLSearchParams(location.search).get('pseudo') === '1') return 'en-XA';
  try {
    const saved = localStorage.getItem(storageKey);
    const preference = supportedLocales.find(locale => locale === saved);
    if (preference) return preference;
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
  for (const preference of navigator.languages) {
    const normalized = preference.toLowerCase();
    const language = normalized.split('-')[0];
    const locale = supportedLocales.find(code => code.toLowerCase() === normalized)
      ?? supportedLocales.find(code => definitions[code].language === language);
    if (locale) return locale;
  }
  return 'pt-BR';
}

export async function loadInitialLocale<T>(load: (locale: DisplayLocale) => Promise<T>, source: T) {
  const locale = detectLocale();
  try {
    return { locale, catalog: await load(locale) };
  } catch {
    return { locale: 'pt-BR' as const, catalog: source };
  }
}

export function persistLocale(locale: Locale) {
  try {
    localStorage.setItem(storageKey, locale);
  } catch {
    // The selection remains active for this page even without storage.
  }
}
