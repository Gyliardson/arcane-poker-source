import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadLanguage, persistLocale, readLocalePreference, type DisplayLocale, type LocalePreference } from './locale';
import { createTranslator, type Catalog, type Translate } from './translate';

export { localeDefinitions, supportedLocales, type Locale, type LocalePreference } from './locale';
export type { MessageParams, Translate } from './translate';

const imports = import.meta.glob<Catalog>('./catalogs/*/index.ts', { import: 'default' });
const catalogs = new Map<string, Promise<Catalog>>();

async function loadCatalog(locale: DisplayLocale): Promise<Catalog> {
  if (locale === 'en-XA') return loadCatalog('pt-BR');
  const cached = catalogs.get(locale);
  if (cached) return cached;
  const pending = imports[`./catalogs/${locale}/index.ts`]().catch(error => {
    catalogs.delete(locale);
    throw error;
  });
  catalogs.set(locale, pending);
  return pending;
}

const loadEnglish = () => loadCatalog('en');

interface I18n {
  locale: DisplayLocale;
  preference: LocalePreference;
  languageFailed: boolean;
  t: Translate;
  changeLocale(preference: LocalePreference): Promise<void>;
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
}

const I18nContext = createContext<I18n | null>(null);

export async function getInitialLanguage() {
  const preference = readLocalePreference();
  return { preference, ...await loadLanguage(preference, loadCatalog, loadEnglish, true) };
}

export function I18nProvider({ initial, children }: { initial: Awaited<ReturnType<typeof getInitialLanguage>>; children: ReactNode }) {
  const [{ locale, catalog, preference, languageFailed }, setLanguage] = useState(initial);
  const revision = useRef(0);
  const fallbackRequested = useRef(false);
  const [english, setEnglish] = useState<Catalog | undefined>(initial.locale === 'en' ? initial.catalog : undefined);
  const t = useMemo(() => createTranslator(locale, catalog, english, () => {
    if (fallbackRequested.current) return;
    fallbackRequested.current = true;
    void loadEnglish().then(setEnglish, () => undefined);
  }), [catalog, english, locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t('app.title');
  }, [locale, t]);
  const i18n = useMemo<I18n>(() => ({
    locale,
    preference,
    languageFailed,
    t,
    async changeLocale(requested) {
      const nextRevision = ++revision.current;
      persistLocale(requested);
      try {
        const next = await loadLanguage(requested, loadCatalog, loadEnglish);
        if (nextRevision !== revision.current) return;
        if (next.locale === 'en') setEnglish(next.catalog);
        setLanguage({ preference: requested, ...next });
      } catch {
        if (nextRevision === revision.current) {
          setLanguage(current => ({ ...current, preference: requested, languageFailed: true }));
        }
      }
    },
    formatNumber: (value, options) => new Intl.NumberFormat(locale === 'en-XA' ? 'pt-BR' : locale, options).format(value),
  }), [languageFailed, locale, preference, t]);
  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('Missing I18nProvider');
  return i18n;
}
