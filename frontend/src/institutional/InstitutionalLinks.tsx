import type { Locale } from '../i18n/locale';
import ratingSymbol from '../assets/classind-a10.png';

export const institutionalLabels = {
  'pt-BR': {
    heading: 'Antes de jogar',
    terms: 'Termos de Uso',
    privacy: 'Política de Privacidade',
    intro: 'Leia os Termos de Uso antes de jogar. A Política de Privacidade explica como tratamos seus dados e como exercer seus direitos.',
    adult: 'Declaro ter 18 anos ou mais.',
    accept: 'Aceitar os Termos e jogar',
    documents: 'Documentos institucionais',
    language: 'Idioma',
    rating: 'Autoclassificação da demonstração: 10 anos',
  },
  en: {
    heading: 'Before you play',
    terms: 'Terms of Use',
    privacy: 'Privacy Policy',
    intro: 'Read the Terms of Use before playing. The Privacy Policy explains how we handle your data and how to exercise your rights.',
    adult: 'I declare that I am 18 or older.',
    accept: 'Accept the Terms and play',
    documents: 'Institutional documents',
    language: 'Language',
    rating: 'Brazilian demo self-rating: ages 10 and up',
  },
  'es-419': {
    heading: 'Antes de jugar',
    terms: 'Términos de Uso',
    privacy: 'Política de Privacidad',
    intro: 'Lee los Términos de Uso antes de jugar. La Política de Privacidad explica cómo tratamos tus datos y cómo ejercer tus derechos.',
    adult: 'Declaro que tengo 18 años o más.',
    accept: 'Aceptar los Términos y jugar',
    documents: 'Documentos institucionales',
    language: 'Idioma',
    rating: 'Autoclasificación de la demo en Brasil: a partir de 10 años',
  },
} satisfies Record<Locale, Record<string, string>>;

export function DemoRating({ locale }: { locale: Locale }) {
  return (
    <a className="institutional-rating" href={`/terms#rating-${locale}`}>
      <img src={ratingSymbol} width={70} height={70} alt={institutionalLabels[locale].rating} />
    </a>
  );
}

export function InstitutionalLinks({ locale }: { locale: Locale }) {
  const copy = institutionalLabels[locale];
  return (
    <nav className="institutional-links" aria-label={copy.documents}>
      <a href={`/terms#${locale}`}>{copy.terms}</a>
      <a href={`/privacy#${locale}`}>{copy.privacy}</a>
    </nav>
  );
}
