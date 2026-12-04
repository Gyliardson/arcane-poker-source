import source from './i18n/catalogs/pt-BR/about.json';
import { loadInitialLocale, type DisplayLocale } from './i18n/locale';
import { createTranslator, type Catalog } from './i18n/translate';

const translations = import.meta.glob<Catalog>(
  ['./i18n/catalogs/*/about.json', '!./i18n/catalogs/pt-BR/about.json'], { import: 'default' },
);

async function loadAbout(locale: DisplayLocale): Promise<Catalog> {
  if (locale === 'pt-BR' || locale === 'en-XA') return source;
  return translations[`./i18n/catalogs/${locale}/about.json`]();
}

void loadInitialLocale(loadAbout, source).then(({ locale, catalog }) => {
  const translate = createTranslator(locale, catalog, source);
  document.documentElement.lang = locale;
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset.i18n;
    if (key) element.textContent = translate(key, undefined, element.textContent ?? undefined);
  }
});
