import { useEffect, useRef, useState } from 'react';
import { PRESERVED_LEGAL_ORIGINALS } from './legalData';
import { BrassExternalGlyph } from './primitives';
import { Folio, type CodexSpineItem } from './Folio';
import { buildLicenseDescriptors, LicenseReadingBody, resolveLicenseDoc, type LicenseDocId } from './LicenseReadingBody';
import { handleTabKeys } from './tabs';
import type { InstitutionalPageProps } from './mount';

export function LicenseCatalog({ copy }: InstitutionalPageProps) {
  const c22 = copy.licenses;
  const docs = buildLicenseDescriptors(copy);
  const [selectedId, setSelectedId] = useState<LicenseDocId>(() => resolveLicenseDoc(location.hash) ?? 'polyform');
  const stageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateFromLocation = () => {
      const id = resolveLicenseDoc(location.hash);
      if (id) setSelectedId(id);
      else if (!location.hash) setSelectedId('polyform');
    };
    if (resolveLicenseDoc(location.hash)) stageRef.current?.scrollIntoView({ block: 'start' });
    window.addEventListener('hashchange', updateFromLocation);
    window.addEventListener('popstate', updateFromLocation);
    return () => {
      window.removeEventListener('hashchange', updateFromLocation);
      window.removeEventListener('popstate', updateFromLocation);
    };
  }, []);

  const activeDoc = docs.find((d) => d.id === selectedId) ?? docs[0];

  const spineItems: CodexSpineItem[] = [
    { id: 'c22-lic-a-catalog', label: c22.catalogLabel },
    { id: 'c22-lic-a-stage', label: activeDoc.shortTitle },
  ];

  const handleSelect = (id: LicenseDocId) => {
    if (id === selectedId) return;
    history.pushState(null, '', `#${id}`);
    setSelectedId(id);
  };

  return (
    <Folio
      nav={copy.nav}
      activeSurface="licenses"
      spineItems={spineItems}
      activeSpineId="c22-lic-a-catalog"
    >
      {/* Semantic Anchor Sentinels so #polyform..#audio always resolve */}
      <div className="sr-only" aria-hidden="true">
        {docs.map((d) => (
          <span key={d.id} id={d.id} />
        ))}
      </div>

      <header className="c22-page-head c22-stagger-1">
        <span className="c22-eyebrow">{c22.eyebrow}</span>
        <h1 className="c22-h1">{c22.title}</h1>
        <p className="c22-page-intro">{c22.intro}</p>
        <div className="c22-lic-note-line">
          <span>{c22.editorialNote}</span>
          <a href="/credits.html" className="c22-text-action">{c22.backToCreditsLink}</a>
        </div>
      </header>

      {/* Compact Illuminated 2x3 Archival Catalog */}
      <section
        id="c22-lic-a-catalog"
        className="c22-catalog-section c22-stagger-2"
        aria-label={c22.catalogLabel}
      >
        <div className="c22-catalog-grid" role="tablist" aria-label={c22.catalogLabel} onKeyDown={handleTabKeys}>
          {docs.map((doc) => {
            const isSelected = doc.id === activeDoc.id;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`c22-catalog-plate ${isSelected ? 'is-selected vh-mat-felt' : ''}`}
                id={`license-tab-${doc.id}`}
                tabIndex={isSelected ? 0 : -1}
                aria-controls="c22-lic-a-stage"
                onClick={() => handleSelect(doc.id)}
                data-testid={`c22-alta-card-${doc.id}`}
              >
                <div className="c22-catalog-plate-top">
                  <span className="c22-catalog-group">{doc.groupLabel}</span>
                  <span className="c22-catalog-code">{doc.codeTag}</span>
                </div>
                <strong className="c22-catalog-title">{doc.shortTitle}</strong>
                <span className="c22-catalog-scope">{doc.scope}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Contextual Reading Stage */}
      <section
        ref={stageRef}
        id="c22-lic-a-stage"
        className="c22-stage-frame c22-stagger-3"
        role="tabpanel"
        aria-labelledby={`license-tab-${activeDoc.id}`}
        tabIndex={0}
      >
        <LicenseReadingBody copy={copy} doc={activeDoc} />
      </section>

      {/* Quiet Direct-Originals Footer Strip (also serves as complete raw-file index) */}
      <footer className="c22-originals-strip" aria-label={c22.allOriginalsFallbackTitle}>
        <span className="c22-originals-strip-label">{c22.allOriginalsFallbackTitle}</span>
        <div className="c22-originals-strip-links">
          {PRESERVED_LEGAL_ORIGINALS.map((orig) => (
            <a
              key={orig.id}
              href={orig.href}
              target="_blank"
              rel="noopener noreferrer"
              className="c22-text-action"
            >
              <span>{orig.filename}</span>
              <BrassExternalGlyph />
            </a>
          ))}
        </div>
      </footer>
    </Folio>
  );
}
