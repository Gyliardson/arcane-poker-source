import { useEffect, useState } from 'react';
import {
  AUDIO_PROVENANCE_ORIGINAL,
  FONT_CREDITS,
  I18N_RUNTIME_NOTICES,
  PRESERVED_LEGAL_ORIGINALS,
} from './legalData';
import { DocumentGlyph } from './glyphs';
import type { InstitutionalCopy } from './mount';
import { ArchivalHashColophon, BrassExternalGlyph, type HashColophonItem } from './primitives';
import { handleTabKeys } from './tabs';

export type LicenseDocId =
  | 'polyform'
  | 'notice'
  | 'mit-historico'
  | 'bibliotecas'
  | 'fontes'
  | 'audio';

export const LICENSE_DOC_ORDER: LicenseDocId[] = [
  'polyform',
  'notice',
  'mit-historico',
  'bibliotecas',
  'fontes',
  'audio',
];

export function resolveLicenseDoc(hash: string): LicenseDocId | undefined {
  return LICENSE_DOC_ORDER.find(id => id === hash.replace(/^#/, ''));
}

export interface LicenseDocDescriptor {
  id: LicenseDocId;

  groupLabel: string;

  shortTitle: string;
  fullTitle: string;
  scope: string;
  codeTag: string;
  originalHref?: string;
  secondaryHref?: string;
  secondaryLabel?: string;

  hashItems: HashColophonItem[];
}

export function buildLicenseDescriptors(copy: InstitutionalCopy): LicenseDocDescriptor[] {
  const { licenses: c22, common, sectionTitles: legacyTitles } = copy;
  const byId = Object.fromEntries(PRESERVED_LEGAL_ORIGINALS.map((doc) => [doc.id, doc]));

  return [
    {
      id: 'polyform',

      groupLabel: c22.tocGroups.game,

      shortTitle: c22.docShortTitles.polyform,
      fullTitle: legacyTitles.polyform,
      scope: c22.docScopes.polyform,
      codeTag: 'PolyForm 1.0.0',
      originalHref: byId.polyform.href,

      hashItems: [
        { label: common.fileLabel, path: byId.polyform.href, sha256: byId.polyform.sha256 },
      ],
    },
    {
      id: 'notice',

      groupLabel: c22.tocGroups.notices,

      shortTitle: c22.docShortTitles.notice,
      fullTitle: legacyTitles.notice,
      scope: c22.docScopes.notice,
      codeTag: 'NOTICE',
      originalHref: byId.notice.href,

      hashItems: [
        { label: common.fileLabel, path: byId.notice.href, sha256: byId.notice.sha256 },
      ],
    },
    {
      id: 'mit-historico',

      groupLabel: c22.tocGroups.historical,

      shortTitle: c22.docShortTitles.mitHistorico,
      fullTitle: legacyTitles.mitHistorico,
      scope: c22.docScopes.mitHistorico,
      codeTag: 'MIT',
      originalHref: byId['mit-historico'].href,

      hashItems: [
        {
          label: common.fileLabel,
          path: byId['mit-historico'].href,
          sha256: byId['mit-historico'].sha256,
        },
      ],
    },
    {
      id: 'bibliotecas',

      groupLabel: c22.tocGroups.thirdParty,

      shortTitle: c22.docShortTitles.bibliotecas,
      fullTitle: c22.docShortTitles.bibliotecas,
      scope: c22.docScopes.bibliotecas,
      codeTag: '9 JS · 4 i18n',
      originalHref: byId.bibliotecas.href,

      hashItems: [
        { label: common.fileLabel, path: byId.bibliotecas.href, sha256: byId.bibliotecas.sha256 },
      ],
    },
    {
      id: 'fontes',

      groupLabel: c22.tocGroups.thirdParty,

      shortTitle: c22.docShortTitles.fontes,
      fullTitle: c22.docShortTitles.fontes,
      scope: c22.docScopes.fontes,
      codeTag: 'SIL OFL 1.1 · 7',
      hashItems: [],
    },
    {
      id: 'audio',

      groupLabel: c22.tocGroups.thirdParty,

      shortTitle: c22.docShortTitles.audio,
      fullTitle: c22.docShortTitles.audio,
      scope: c22.docScopes.audio,
      codeTag: 'CC0 · CC-BY-3.0',
      originalHref: byId.audio.href,
      secondaryHref: AUDIO_PROVENANCE_ORIGINAL.href,
      secondaryLabel: c22.openJsonBtn,

      hashItems: [
        { label: common.fileLabel, path: byId.audio.href, sha256: byId.audio.sha256 },
        {
          label: 'JSON',
          path: AUDIO_PROVENANCE_ORIGINAL.href,
          sha256: AUDIO_PROVENANCE_ORIGINAL.sha256,
        },
      ],
    },
  ];
}

export function LicenseReadingBody({ copy, doc }: {
  copy: InstitutionalCopy;
  doc: LicenseDocDescriptor;
}) {
  const { common, licenses: c22 } = copy;

  const [libSubTab, setLibSubTab] = useState<string>('consolidated');
  const [fontSubTab, setFontSubTab] = useState<string>(FONT_CREDITS[0].slug);

  const activeI18n = I18N_RUNTIME_NOTICES.find((item) => item.pkg === libSubTab);
  const activeFont = FONT_CREDITS.find((f) => f.slug === fontSubTab) ?? FONT_CREDITS[0];

  const activeOriginalHref =
    doc.id === 'bibliotecas'
      ? activeI18n
        ? activeI18n.href
        : doc.originalHref
      : doc.id === 'fontes'
        ? activeFont.href
        : doc.originalHref;

  const [original, setOriginal] = useState<{ href: string; text: string | null }>();
  useEffect(() => {
    if (!activeOriginalHref) return;
    const aborter = new AbortController();
    async function load(href: string) {
      try {
        const response = await fetch(href, { signal: aborter.signal });
        if (!response.ok || response.headers.get('Content-Type')?.startsWith('text/html')) {
          throw new Error('Original license document unavailable');
        }
        const text = await response.text();
        if (!aborter.signal.aborted) setOriginal({ href, text });
      } catch {
        if (!aborter.signal.aborted) setOriginal({ href, text: null });
      }
    }
    void load(activeOriginalHref);
    return () => aborter.abort();
  }, [activeOriginalHref]);
  const activeText = original?.href === activeOriginalHref ? original?.text : undefined;

  const activeHashItems: HashColophonItem[] =
    doc.id === 'bibliotecas' && activeI18n
      ? [{ label: activeI18n.pkg, path: activeI18n.href, sha256: activeI18n.sha256 }]
      : doc.hashItems;

  return (
    <div
      key={doc.id}
      className="c22-reader-body c22-reader-body--stage"
      data-testid={`c22-active-doc-${doc.id}`}
    >
      {/* Document Header Banner */}
      <div className="c22-doc-masthead c22-doc-masthead--stage">
        <div className="c22-doc-masthead-copy">
          <div className="c22-doc-eyebrow-line">
            <span className="c22-doc-group-kicker">{doc.groupLabel}</span>
            <span className="c22-eyebrow-dot" aria-hidden="true" />
            <span className="c22-doc-lang-note">{common.originalLangBadge}</span>
          </div>
          <h2 className="c22-doc-heading">{doc.fullTitle}</h2>
          <p className="c22-doc-scope">{doc.scope}</p>
        </div>

        <div className="c22-doc-masthead-actions">
          {activeOriginalHref && (
            <a
              href={activeOriginalHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm vh-btn-emerald"
              data-testid="c22-doc-open-original"
            >
              <DocumentGlyph />
              <span>{common.openOriginal}</span>
            </a>
          )}
          {doc.secondaryHref && doc.secondaryLabel && (
            <a
              href={doc.secondaryHref}
              target="_blank"
              rel="noopener noreferrer"
              className="c22-doc-secondary-link"
              data-testid="c22-doc-open-secondary"
            >
              <span>{doc.secondaryLabel}</span>
              <BrassExternalGlyph />
            </a>
          )}
        </div>
      </div>

      {/* Sub-document index strip for #bibliotecas (Consolidated + 4 FormatJS notices) */}
      {doc.id === 'bibliotecas' && (
        <div className="c22-subtabs" role="tablist" aria-label={c22.i18nPackagesLabel} onKeyDown={handleTabKeys}>
          <button
            type="button"
            role="tab"
            aria-selected={libSubTab === 'consolidated'}
            aria-controls="license-manuscript"
            tabIndex={libSubTab === 'consolidated' ? 0 : -1}
            className={`c22-subtab ${libSubTab === 'consolidated' ? 'is-active' : ''}`}
            onClick={() => setLibSubTab('consolidated')}
          >
            {c22.consolidatedTab}
          </button>
          {I18N_RUNTIME_NOTICES.map((item) => (
            <button
              key={item.pkg}
              type="button"
              role="tab"
              aria-selected={libSubTab === item.pkg}
              aria-controls="license-manuscript"
              tabIndex={libSubTab === item.pkg ? 0 : -1}
              className={`c22-subtab ${libSubTab === item.pkg ? 'is-active' : ''}`}
              onClick={() => setLibSubTab(item.pkg)}
            >
              {item.pkg}
            </button>
          ))}
        </div>
      )}

      {/* Sub-document index strip for #fontes (7 SIL OFL font families) */}
      {doc.id === 'fontes' && (
        <div className="c22-subtabs" role="tablist" aria-label={c22.fontFamiliesLabel} onKeyDown={handleTabKeys}>
          {FONT_CREDITS.map((font) => (
            <button
              key={font.slug}
              type="button"
              role="tab"
              aria-selected={activeFont.slug === font.slug}
              aria-controls="license-manuscript"
              tabIndex={activeFont.slug === font.slug ? 0 : -1}
              className={`c22-subtab ${activeFont.slug === font.slug ? 'is-active' : ''}`}
              onClick={() => setFontSubTab(font.slug)}
            >
              {font.name}
            </button>
          ))}
        </div>
      )}

      {/* Unconstrained, Naturally Flowing Verbatim Legal Text (Zero Competing Inner Scrollbar!) */}
      <div id="license-manuscript" aria-busy={activeText === undefined}>
        {typeof activeText === 'string' && <pre className="c22-manuscript-pre" lang="en">{activeText}</pre>}
        {activeText === null && activeOriginalHref && (
          <p className="c22-prose" role="status">
            <a href={activeOriginalHref} className="c22-text-action">{common.openOriginal}</a>
          </p>
        )}
      </div>

      {/* Quiet Hairline SHA-256 Verification Colophon */}
      {activeHashItems.length > 0 && (
        <div className="c22-doc-colophon">
          <ArchivalHashColophon
            toggleLabel={common.integrityToggle}
            fileLabel={common.fileLabel}
            shaLabel={common.shaLabel}
            copyLabel={common.copyHash}
            copiedLabel={common.copiedHash}
            items={activeHashItems}
            testId={`c22-hash-${doc.id}`}
          />
        </div>
      )}
    </div>
  );
}
