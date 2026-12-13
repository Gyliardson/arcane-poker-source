import type { Locale } from '../i18n/locale';
import audioProvenanceManifest from '../../../docs/AUDIO_PROVENANCE_MANIFEST.json';

export const AUTHOR_NAME = 'Gyliardson Keitison';
export const DOCUMENT_FORMAT = { html: 'HTML', json: 'JSON' };
export const FONT_SPECIMEN = 'Aa Bb Cc · 2+3 · Arcana';
export const formatVersion = (version: string) => `v${version}`;

export interface LegalDocumentOriginal {
  id: string;
  anchor: string;
  href: string;
  filename: string;
  sha256: string;
  lang: string;
  licenseTag: string;
}

export const PRESERVED_LEGAL_ORIGINALS: readonly LegalDocumentOriginal[] = [
  {
    id: 'polyform',
    anchor: 'polyform',
    href: '/licenses/PolyForm-Noncommercial-1.0.0.txt',
    filename: 'PolyForm-Noncommercial-1.0.0.txt',
    sha256: 'ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8',
    lang: 'en',
    licenseTag: 'PolyForm-Noncommercial-1.0.0',
  },
  {
    id: 'notice',
    anchor: 'notice',
    href: '/licenses/NOTICE.txt',
    filename: 'NOTICE.txt',
    sha256: 'facaddf53f695dc41dc21d2e8631a3fa3cb8d7a649b4808fb812dd9477328d20',
    lang: 'en',
    licenseTag: 'Required Notice',
  },
  {
    id: 'mit-historico',
    anchor: 'mit-historico',
    href: '/licenses/MIT.txt',
    filename: 'MIT.txt',
    sha256: 'a3158d1f44861a7c243cc33e840e2207c54f7a943db75c1ccd23c3bd1c39aaa6',
    lang: 'en',
    licenseTag: 'MIT (Historical Grant)',
  },
  {
    id: 'bibliotecas',
    anchor: 'bibliotecas',
    href: '/licenses/THIRD_PARTY_NOTICES.txt',
    filename: 'THIRD_PARTY_NOTICES.txt',
    sha256: '46a31f9d1897e500bcf69a2d957ef61f245c010ef389e133cddcb84257720398',
    lang: 'en',
    licenseTag: 'MIT · 0BSD · BSD-3-Clause',
  },
  {
    id: 'audio',
    anchor: 'audio',
    href: '/licenses/third-party-audio.md',
    filename: 'third-party-audio.md',
    sha256: 'db67c2f012191f54e387ce4bcc4a1ffb09e8787be0a49984ed5743a3ac7dce1f',
    lang: 'en',
    licenseTag: 'CC0-1.0 · CC-BY-3.0',
  },
];

export const AUDIO_PROVENANCE_ORIGINAL = {
  href: '/licenses/AUDIO_PROVENANCE_MANIFEST.json',
  filename: 'AUDIO_PROVENANCE_MANIFEST.json',
  sha256: 'e09f98a932d58a49a96a9f196f43c55471c68c90cb3b5943176e2bd654524043',
  schemaVersion: audioProvenanceManifest.schema_version,
  updatedAt: audioProvenanceManifest.updated_at,
  totalDerivedAssets: audioProvenanceManifest.total_derived_assets,
  creationSummary: audioProvenanceManifest.creation_type_summary,
  sourcePacks: audioProvenanceManifest.source_packs,
  productionTools: audioProvenanceManifest.production_tools,
};

export interface I18nRuntimeNotice {
  pkg: string;
  version: string;
  license: string;
  copyright: string;
  href: string;
  filename: string;
  sha256: string;
}

export const I18N_RUNTIME_NOTICES: readonly I18nRuntimeNotice[] = [
  {
    pkg: 'intl-messageformat',
    version: '12.2.1',
    license: 'BSD-3-Clause',
    copyright: 'Copyright (c) 2023, Oath Inc.',
    href: '/licenses/intl-messageformat-BSD-3-Clause.txt',
    filename: 'intl-messageformat-BSD-3-Clause.txt',
    sha256: 'cc4143615b27c66eafbe913f132a9e41ac14c1e2ec6b2df24dafeaa97f028850',
  },
  {
    pkg: '@formatjs/icu-messageformat-parser',
    version: '3.5.23',
    license: 'MIT',
    copyright: 'Copyright (c) 2023 FormatJS',
    href: '/licenses/formatjs-icu-messageformat-parser-MIT.txt',
    filename: 'formatjs-icu-messageformat-parser-MIT.txt',
    sha256: 'b1cc980e28e9e48f377db191578a9361494ca7117185b69dd66cabaf5b460fb7',
  },
  {
    pkg: '@formatjs/icu-skeleton-parser',
    version: '2.1.13',
    license: 'MIT',
    copyright: 'Copyright (c) 2023 FormatJS',
    href: '/licenses/formatjs-icu-skeleton-parser-MIT.txt',
    filename: 'formatjs-icu-skeleton-parser-MIT.txt',
    sha256: 'b1cc980e28e9e48f377db191578a9361494ca7117185b69dd66cabaf5b460fb7',
  },
  {
    pkg: '@formatjs/fast-memoize',
    version: '3.1.8',
    license: 'MIT',
    copyright: 'Copyright (c) 2023 FormatJS',
    href: '/licenses/formatjs-fast-memoize-MIT.txt',
    filename: 'formatjs-fast-memoize-MIT.txt',
    sha256: 'b1cc980e28e9e48f377db191578a9361494ca7117185b69dd66cabaf5b460fb7',
  },
];

export interface FontCreditItem {
  slug: string;
  name: string;
  pkg: string;
  version: string;
  license: string;
  authorLine: string;
  upstreamUrl: string;
  href: string;
  filename: string;
  cssFamily: string;
  role: Record<Locale, string>;
}

export const FONT_CREDITS: readonly FontCreditItem[] = [
  {
    slug: 'cinzel',
    name: 'Cinzel',
    pkg: '@fontsource/cinzel',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Copyright 2020 The Cinzel Project Authors',
    upstreamUrl: 'https://github.com/NDISCOVER/Cinzel',
    href: '/licenses/cinzel-OFL.txt',
    filename: 'cinzel-OFL.txt',
    cssFamily: 'var(--font-display)',
    role: {
      'pt-BR': 'Títulos heráldicos, logomarca e faixas de fase',
      en: 'Heraldic headings, wordmark, and phase banners',
      'es-419': 'Títulos heráldicos, logotipo y franjas de fase',
    },
  },
  {
    slug: 'crimson-pro',
    name: 'Crimson Pro',
    pkg: '@fontsource/crimson-pro',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Copyright 2018 The Crimson Pro Project Authors',
    upstreamUrl: 'https://github.com/Fonthausen/CrimsonPro',
    href: '/licenses/crimson-pro-OFL.txt',
    filename: 'crimson-pro-OFL.txt',
    cssFamily: 'var(--font-serif)',
    role: {
      'pt-BR': 'Leitura editorial, cartas, botões e títulos de poderes',
      en: 'Editorial reading, cards, buttons, and spell titles',
      'es-419': 'Lectura editorial, cartas, botones y títulos de poderes',
    },
  },
  {
    slug: 'inter',
    name: 'Inter',
    pkg: '@fontsource/inter',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Copyright 2016 The Inter Project Authors',
    upstreamUrl: 'https://github.com/rsms/inter',
    href: '/licenses/inter-OFL.txt',
    filename: 'inter-OFL.txt',
    cssFamily: 'var(--font-ui)',
    role: {
      'pt-BR': 'Interface compacta, regras, Crônica e documentação web',
      en: 'Compact UI copy, rules, Chronicle, and web disclosures',
      'es-419': 'Interfaz compacta, reglas, Crónica y documentación web',
    },
  },
  {
    slug: 'jetbrains-mono',
    name: 'JetBrains Mono',
    pkg: '@fontsource/jetbrains-mono',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Copyright 2020 The JetBrains Mono Project Authors',
    upstreamUrl: 'https://github.com/JetBrains/JetBrainsMono',
    href: '/licenses/jetbrains-mono-OFL.txt',
    filename: 'jetbrains-mono-OFL.txt',
    cssFamily: 'var(--font-mono)',
    role: {
      'pt-BR': 'Identificadores técnicos, sementes, hashes e marcadores tabulares',
      en: 'Technical identifiers, seeds, hashes, and tabular readouts',
      'es-419': 'Identificadores técnicos, semillas, hashes y lecturas tabulares',
    },
  },
  {
    slug: 'alfa-slab-one',
    name: 'Alfa Slab One',
    pkg: '@fontsource/alfa-slab-one',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Copyright 2016 The Alfa Slab One Project Authors (Reserved Font Name "Alfa Slab")',
    upstreamUrl: 'http://www.jmsole.cl',
    href: '/licenses/alfa-slab-one-OFL.txt',
    filename: 'alfa-slab-one-OFL.txt',
    cssFamily: "'Alfa Slab One', Georgia, serif",
    role: {
      'pt-BR': 'Pacote tipográfico distribuído no acervo local de fontes',
      en: 'Bundled font package in the local self-hosted font archive',
      'es-419': 'Paquete tipográfico distribuido en el acervo local de fuentes',
    },
  },
  {
    slug: 'im-fell-english',
    name: 'IM Fell English',
    pkg: '@fontsource/im-fell-english',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Google Inc. (SIL Open Font License 1.1)',
    upstreamUrl: 'https://fontsource.org/fonts/im-fell-english',
    href: '/licenses/im-fell-english-OFL.txt',
    filename: 'im-fell-english-OFL.txt',
    cssFamily: "'IM Fell English', Georgia, serif",
    role: {
      'pt-BR': 'Acervo tipográfico histórico para inscrições editoriais',
      en: 'Historical serif archive for editorial inscriptions',
      'es-419': 'Acervo tipográfico histórico para inscripciones editoriales',
    },
  },
  {
    slug: 'im-fell-english-sc',
    name: 'IM Fell English SC',
    pkg: '@fontsource/im-fell-english-sc',
    version: '5.3.0',
    license: 'OFL-1.1',
    authorLine: 'Google Inc. (SIL Open Font License 1.1)',
    upstreamUrl: 'https://fontsource.org/fonts/im-fell-english-sc',
    href: '/licenses/im-fell-english-sc-OFL.txt',
    filename: 'im-fell-english-sc-OFL.txt',
    cssFamily: "'IM Fell English SC', Georgia, serif",
    role: {
      'pt-BR': 'Versaletes clássicos distribuídos no acervo local',
      en: 'Classical small-caps bundled in the local font archive',
      'es-419': 'Versalitas clásicas distribuidas en el acervo local',
    },
  },
];

export interface JsLibraryCredit {
  name: string;
  version: string;
  license: string;
  author: string;
  upstreamUrl: string;
  noticeHref: string;
  role: Record<Locale, string>;
}

export const JS_LIBRARY_CREDITS: readonly JsLibraryCredit[] = [
  {
    name: 'react',
    version: '19.3.1',
    license: 'MIT',
    author: 'Meta Platforms, Inc. and affiliates',
    upstreamUrl: 'https://react.dev/',
    noticeHref: '/licenses/THIRD_PARTY_NOTICES.txt',
    role: {
      'pt-BR': 'Composição declarativa da interface do cliente web',
      en: 'Declarative UI component runtime for the web client',
      'es-419': 'Composición declarativa de la interfaz del cliente web',
    },
  },
  {
    name: 'react-dom',
    version: '19.3.1',
    license: 'MIT',
    author: 'Meta Platforms, Inc. and affiliates',
    upstreamUrl: 'https://react.dev/',
    noticeHref: '/licenses/THIRD_PARTY_NOTICES.txt',
    role: {
      'pt-BR': 'Renderização DOM no navegador',
      en: 'Browser DOM rendering bindings',
      'es-419': 'Renderizado DOM en el navegador',
    },
  },
  {
    name: 'scheduler',
    version: '0.28.0',
    license: 'MIT',
    author: 'Meta Platforms, Inc. and affiliates',
    upstreamUrl: 'https://github.com/facebook/react',
    noticeHref: '/licenses/THIRD_PARTY_NOTICES.txt',
    role: {
      'pt-BR': 'Agendamento cooperativo interno do React',
      en: 'Internal cooperative scheduling runtime for React',
      'es-419': 'Programación cooperativa interna de React',
    },
  },
  {
    name: '@supabase/auth-js',
    version: '2.119.2',
    license: 'MIT',
    author: 'Supabase',
    upstreamUrl: 'https://github.com/supabase/auth-js',
    noticeHref: '/licenses/THIRD_PARTY_NOTICES.txt',
    role: {
      'pt-BR': 'Sessões de visitante, entrada Google (PKCE) e renovação de token',
      en: 'Guest sessions, Google OAuth (PKCE), and token refresh',
      'es-419': 'Sesiones de visitante, acceso con Google (PKCE) y renovación de token',
    },
  },
  {
    name: 'tslib',
    version: '2.8.1',
    license: '0BSD',
    author: 'Microsoft Corporation',
    upstreamUrl: 'https://github.com/microsoft/tslib',
    noticeHref: '/licenses/THIRD_PARTY_NOTICES.txt',
    role: {
      'pt-BR': 'Auxiliares de runtime gerados pelo compilador TypeScript',
      en: 'Runtime helper library emitted by TypeScript',
      'es-419': 'Auxiliares de ejecución emitidos por TypeScript',
    },
  },
  {
    name: 'intl-messageformat',
    version: '12.2.1',
    license: 'BSD-3-Clause',
    author: 'Oath Inc. / FormatJS',
    upstreamUrl: 'https://formatjs.io/',
    noticeHref: '/licenses/intl-messageformat-BSD-3-Clause.txt',
    role: {
      'pt-BR': 'Formatação ICU de mensagens, plurais e variáveis em pt-BR, en e es-419',
      en: 'ICU message, plural, and parameter formatting across locales',
      'es-419': 'Formato ICU de mensajes, plurales y parámetros por idioma',
    },
  },
  {
    name: '@formatjs/icu-messageformat-parser',
    version: '3.5.23',
    license: 'MIT',
    author: 'FormatJS',
    upstreamUrl: 'https://formatjs.io/',
    noticeHref: '/licenses/formatjs-icu-messageformat-parser-MIT.txt',
    role: {
      'pt-BR': 'Análise sintática de mensagens ICU',
      en: 'ICU MessageFormat syntax parser',
      'es-419': 'Analizador sintáctico de mensajes ICU',
    },
  },
  {
    name: '@formatjs/icu-skeleton-parser',
    version: '2.1.13',
    license: 'MIT',
    author: 'FormatJS',
    upstreamUrl: 'https://formatjs.io/',
    noticeHref: '/licenses/formatjs-icu-skeleton-parser-MIT.txt',
    role: {
      'pt-BR': 'Análise de esqueletos numéricos e temporais ICU',
      en: 'ICU number and date-time skeleton parser',
      'es-419': 'Analizador de esqueletos numéricos y temporales ICU',
    },
  },
  {
    name: '@formatjs/fast-memoize',
    version: '3.1.8',
    license: 'MIT',
    author: 'FormatJS',
    upstreamUrl: 'https://formatjs.io/',
    noticeHref: '/licenses/formatjs-fast-memoize-MIT.txt',
    role: {
      'pt-BR': 'Cache em memória de formatadores localizados',
      en: 'In-memory memoization for localized formatters',
      'es-419': 'Caché en memoria para formateadores localizados',
    },
  },
];
