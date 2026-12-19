import type { Locale } from '../i18n/locale';

export const institutionalLabels = {
  'pt-BR': {
    terms: 'Termos de Uso',
    privacy: 'Política de Privacidade',
    documents: 'Documentos institucionais',
  },
  en: {
    terms: 'Terms of Use',
    privacy: 'Privacy Policy',
    documents: 'Institutional documents',
  },
  'es-419': {
    terms: 'Términos de Uso',
    privacy: 'Política de Privacidad',
    documents: 'Documentos institucionales',
  },
} satisfies Record<Locale, Record<string, string>>;

function ScrollDocGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M5 3.5h8.5l2.5 2.5v10.5H5V3.5z" fill="currentColor" fillOpacity="0.12" />
      <polyline points="13.5,3.5 13.5,6 16,6" />
      <line x1="7.6" y1="9" x2="13.4" y2="9" />
      <line x1="7.6" y1="12" x2="13.4" y2="12" />
      <line x1="7.6" y1="14.6" x2="11.2" y2="14.6" />
    </svg>
  );
}

function ShieldDocGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path
        d="M10 2.6L16 5.1v4.4c0 3.8-2.4 6.6-6 7.9-3.6-1.3-6-4.1-6-7.9V5.1L10 2.6z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M10 6.8v3.6M10 12.8h.01" strokeLinecap="round" strokeWidth="1.6" />
    </svg>
  );
}

function ChevronCueGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true">
      <path d="M5 2.8L9.2 7L5 11.2" />
    </svg>
  );
}

export function InstitutionalLinks({ locale }: { locale: Locale }) {
  const copy = institutionalLabels[locale];
  return (
    <nav className="institutional-links mdp-doc-strip" aria-label={copy.documents}>
      <a className="mdp-doc-plaque vh-mat-felt" href={`/terms#${locale}`}>
        <span className="mdp-doc-plaque-icon" aria-hidden="true">
          <ScrollDocGlyph />
        </span>
        <span className="mdp-doc-plaque-label">{copy.terms}</span>
        <span className="mdp-doc-plaque-cue" aria-hidden="true">
          <ChevronCueGlyph />
        </span>
      </a>
      <a className="mdp-doc-plaque vh-mat-felt" href={`/privacy#${locale}`}>
        <span className="mdp-doc-plaque-icon" aria-hidden="true">
          <ShieldDocGlyph />
        </span>
        <span className="mdp-doc-plaque-label">{copy.privacy}</span>
        <span className="mdp-doc-plaque-cue" aria-hidden="true">
          <ChevronCueGlyph />
        </span>
      </a>
    </nav>
  );
}
