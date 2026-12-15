import { useState, type ReactNode } from 'react';
import { supportedLocales, useI18n, type Locale } from '../i18n';
import { DemoRating, InstitutionalLinks, institutionalLabels } from './InstitutionalLinks';

const acceptanceKey = 'arcane-terms-acceptance';
const termsVersion = import.meta.env.VITE_ARCANE_TERMS_VERSION as string;

function hasAccepted(): boolean {
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      const raw = window[storage].getItem(acceptanceKey);
      if (raw && JSON.parse(raw)?.version === termsVersion) return true;
    } catch {
      // A new affirmative action is needed if the record is unavailable.
    }
  }
  return false;
}

export function InstitutionalGate({ children }: { children: ReactNode }) {
  const [accepted, setAccepted] = useState(hasAccepted);
  const [adultDeclared, setAdultDeclared] = useState(false);
  const { locale, changeLocale } = useI18n();
  if (accepted) return children;
  const language = locale === 'en-XA' ? 'en' : locale;
  const copy = institutionalLabels[language];
  return (
    <main className="menu-screen vh-threshold-screen">
      <section className="pixel-panel vh-threshold-panel vh-brass-clasp" aria-labelledby="institutional-title">
        <h1 className="vh-threshold-title" id="institutional-title">{copy.heading}</h1>
        <p className="vh-threshold-msg">{copy.intro}</p>
        <InstitutionalLinks locale={language} />
        <DemoRating locale={language} />
        <label className="institutional-language">
          {copy.language}
          <select value={language} onChange={event => void changeLocale(event.currentTarget.value as Locale)}>
            {supportedLocales.map(code => (
              <option key={code} value={code} lang={code}>
                {{ 'pt-BR': 'Português (Brasil)', en: 'English', 'es-419': 'Español (Latinoamérica)' }[code]}
              </option>
            ))}
          </select>
        </label>
        <label className="institutional-adult">
          <input type="checkbox" checked={adultDeclared} onChange={event => setAdultDeclared(event.currentTarget.checked)} />
          <span>{copy.adult}</span>
        </label>
        <button className="btn btn-primary" type="button" disabled={!adultDeclared} onClick={() => {
          const evidence = JSON.stringify({ version: termsVersion, acceptedAt: new Date().toISOString() });
          for (const storage of ['localStorage', 'sessionStorage'] as const) {
            try {
              window[storage].setItem(acceptanceKey, evidence);
              break;
            } catch {
              // The decision remains valid for this document if both writes fail.
            }
          }
          setAccepted(true);
        }}>{copy.accept}</button>
      </section>
    </main>
  );
}
