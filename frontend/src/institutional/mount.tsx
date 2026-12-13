import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { loadLanguage, readLocalePreference, type Locale } from '../i18n/locale';
import type english from './copy/en/englishInstitutional';
import type { C22Copy } from './copyTypes';
import './institutional.css';

export type InstitutionalCopy = C22Copy & Pick<typeof english, 'approved' | 'portalShowcaseAlt' | 'services' | 'sectionTitles'>;
export interface InstitutionalPageProps {
  locale: Locale;
  copy: InstitutionalCopy;
}

export async function mountInstitution(
  Page: ComponentType<InstitutionalPageProps>,
  title: (copy: InstitutionalCopy) => string,
) {
  const { locale, catalog: copy } = await loadLanguage(
    readLocalePreference(),
    async (language) => (language === 'es-419'
      ? await import('./copy/es-419/about')
      : await import('./copy/pt-BR/about')).default,
    async () => (await import('./copy/en/englishInstitutional')).default,
    true,
  );
  const displayLocale = locale === 'en-XA' ? 'pt-BR' : locale;
  document.documentElement.lang = displayLocale;
  document.title = title(copy);
  const root = document.getElementById('institution');
  if (root) createRoot(root).render(<Page locale={displayLocale} copy={copy} />);
}
