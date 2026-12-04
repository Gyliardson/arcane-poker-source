import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadInitialLocale, persistLocale, type DisplayLocale, type Locale } from './locale';
import { createTranslator, type Catalog, type Translate } from './translate';

export { localeDefinitions, supportedLocales, type Locale } from './locale';
export type { MessageParams, Translate } from './translate';

const imports = import.meta.glob<Catalog>('./catalogs/*/index.ts', { import: 'default' });
const catalogs = new Map<Locale, Promise<Catalog>>();

function loadCatalog(locale: DisplayLocale): Promise<Catalog> {
  if (locale === 'en-XA') return loadCatalog('pt-BR');
  const cached = catalogs.get(locale);
  if (cached) return cached;
  const load = imports[`./catalogs/${locale}/index.ts`];
  const pending = load().catch(error => {
    catalogs.delete(locale);
    throw error;
  });
  catalogs.set(locale, pending);
  return pending;
}

interface I18n {
  locale: DisplayLocale;
  t: Translate;
  changeLocale(locale: Locale): Promise<boolean>;
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
}

const I18nContext = createContext<I18n | null>(null);

export async function getInitialLanguage() {
  const [initial, source] = await Promise.all([
    loadInitialLocale<Catalog | null>(loadCatalog, null),
    loadCatalog('pt-BR').catch((): Catalog => ({})),
  ]);
  return { locale: initial.locale, catalog: initial.catalog ?? source, source };
}

export function I18nProvider({ initial, children }: { initial: Awaited<ReturnType<typeof getInitialLanguage>>; children: ReactNode }) {
  const { source } = initial;
  const [{ locale, catalog }, setLanguage] = useState({ locale: initial.locale, catalog: initial.catalog });
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const i18n = useMemo<I18n>(() => ({
    locale,
    t: createTranslator(locale, catalog, source),
    async changeLocale(requested) {
      try {
        const nextCatalog = await loadCatalog(requested);
        setLanguage({ locale: requested, catalog: nextCatalog });
      } catch {
        return false;
      }
      persistLocale(requested);
      return true;
    },
    formatNumber: (value, options) => new Intl.NumberFormat(locale === 'en-XA' ? 'pt-BR' : locale, options).format(value),
  }), [catalog, locale, source]);
  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('Missing I18nProvider');
  return i18n;
}
