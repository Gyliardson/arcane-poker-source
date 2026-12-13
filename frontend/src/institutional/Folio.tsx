import { useEffect, useState, type ReactNode } from 'react';
import { version } from '../../package.json';
import type { C22Copy } from './copyTypes';
import { ReturnArrowGlyph } from './glyphs';
import { formatVersion } from './legalData';
import { ArchivalPlusMinusGlyph, BrassArrowGlyph } from './primitives';
import tableSigil from '../assets/pixel/scenes/table-sigil.png';
import chronicleCompass from '../assets/pixel/scenes/chronicle-compass.png';

const surfaceRoutes = { about: '/about.html', credits: '/credits.html', licenses: '/licenses/' };

export interface CodexSpineItem {
  id: string;
  label: string;
}

interface FolioProps {
  nav: C22Copy['nav'];
  activeSurface: keyof typeof surfaceRoutes;
  spineItems: CodexSpineItem[];
  activeSpineId?: string;
  children: ReactNode;
}

export function Folio({ nav: copy, activeSurface, spineItems, activeSpineId, children }: FolioProps) {
  const [observedId, setObservedId] = useState<string>(spineItems[0]?.id ?? '');
  const versionLabel = `${copy.betaTag} · ${formatVersion(version)}`;

  useEffect(() => {
    setObservedId(spineItems[0]?.id ?? '');
  }, [activeSurface, spineItems]);

  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (activeSurface !== 'licenses' && anchor) document.getElementById(anchor)?.scrollIntoView();
  }, [activeSurface]);

  useEffect(() => {
    if (activeSpineId) return;
    const ids = spineItems.map((t) => t.id);
    const updateActive = () => {
      let current = ids[0] ?? '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 160) {
          current = id;
        }
      }
      setObservedId((prev) => (prev === current ? prev : current));
    };
    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    document.addEventListener('scroll', updateActive, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', updateActive);
      document.removeEventListener('scroll', updateActive, { capture: true });
    };
  }, [activeSpineId, spineItems]);

  const currentId = activeSpineId ?? observedId;

  const primaryTabs: { id: keyof typeof surfaceRoutes; label: string }[] = [
    { id: 'about', label: copy.about },
    { id: 'credits', label: copy.credits },
    { id: 'licenses', label: copy.licenses },
  ];

  return (
    <div className="c22-desk vh-mat-wood" data-c22-surface={activeSurface}>
      {/* Subtle etched pixel-art table sigil aura behind the open codex */}
      <img
        src={tableSigil}
        alt=""
        aria-hidden="true"
        className="c22-desk-sigil pixel-art"
      />

      {/* Unified Open Codex Artifact */}
      <div className="c22-codex-vessel">
        {/* Inlaid Walnut & Brass Header fused to the Codex top edge */}
        <header className="c22-header">
          <div className="c22-header-inner">
            <div className="c22-brand">
              <span className="c22-crest-socket">
                <img
                  src="/favicon-32x32.png"
                  width={28}
                  height={28}
                  alt=""
                  aria-hidden="true"
                  className="pixel-art"
                />
              </span>
              <div className="c22-brand-copy">
                <span className="c22-brand-name">ARCANE POKER</span>
                <span className="c22-brand-beta">{versionLabel}</span>
              </div>
            </div>

            <nav className="c22-nav" aria-label={copy.institutionalNavLabel}>
              {primaryTabs.map((tab) => {
                const isCurrent = activeSurface === tab.id;
                return (
                  <a
                    key={tab.id}
                    href={surfaceRoutes[tab.id]}
                    className={`c22-nav-tab ${isCurrent ? 'is-current' : ''}`}
                    aria-current={isCurrent ? 'page' : undefined}
                  >
                    <span>{tab.label}</span>
                    <span className="c22-nav-fillet" aria-hidden="true" />
                  </a>
                );
              })}
              <a
                href={activeSurface === 'about' ? '#c22-feedback' : '/feedback?from=about'}
                className="c22-nav-link"
              >
                {copy.feedback}
              </a>
            </nav>

            <a href="/" className="btn btn-primary btn-sm c22-portal-btn">
              <ReturnArrowGlyph />
              <span>{copy.backToPortal}</span>
            </a>
          </div>
        </header>

        {/* Codex Body: Dark Walnut & Brass Spine + Illuminated Parchment Folio */}
        <div className="c22-codex-spread">
          <aside className="c22-spine" aria-label={copy.localNavLabel}>
            <div className="c22-spine-sticky">
              <div className="c22-spine-heading">{copy.inThisPage}</div>
              <nav className="c22-spine-nav" aria-label={copy.localNavLabel}>
                <ol className="c22-spine-list">
                  {spineItems.map((item, idx) => {
                    const isActive = currentId === item.id;
                    return (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          className={`c22-spine-link ${isActive ? 'is-active' : ''}`}
                          aria-current={isActive ? 'location' : undefined}
                          onClick={() => setObservedId(item.id)}
                          data-testid={`c22-spine-${item.id}`}
                        >
                          <span className="c22-spine-num">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="c22-spine-label-wrap">
                            <span className="c22-spine-label">{item.label}</span>
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </nav>
              <div className="c22-spine-related">
                  <div className="c22-spine-heading">{copy.relatedPages}</div>
                  <div className="c22-spine-related-list">
                    {primaryTabs
                      .filter((t) => t.id !== activeSurface)
                      .map((t) => (
                        <a
                          key={t.id}
                          href={surfaceRoutes[t.id]}
                          className="c22-spine-crosslink"
                        >
                          <span>{t.label}</span>
                          <BrassArrowGlyph className="c22-spine-arrow" />
                        </a>
                      ))}
                  </div>
                </div>
            </div>
          </aside>

          {/* Warm Illuminated Parchment Folio with Etched Compass Watermark */}
          <main className="c22-sheet vh-mat-parchment">
            <img
              src={chronicleCompass}
              alt=""
              aria-hidden="true"
              className="c22-sheet-compass pixel-art"
            />
            <span className="c22-folio-corner c22-folio-corner--tr" aria-hidden="true" />
            <span className="c22-folio-corner c22-folio-corner--br" aria-hidden="true" />

            {/* Compact Mobile Book-Spine Drawer (hidden on desktop) */}
            <details className="c22-mobile-drawer">
              <summary className="c22-mobile-drawer-summary">
                <ArchivalPlusMinusGlyph />
                <span className="c22-mobile-drawer-title">
                  {copy.mobileMenuHint}
                </span>
                <span className="c22-mobile-drawer-active">
                  {spineItems.find((i) => i.id === currentId)?.label ?? spineItems[0]?.label}
                </span>
              </summary>
              <nav className="c22-mobile-drawer-list" aria-label={copy.localNavLabel}>
                {spineItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`c22-mobile-drawer-item ${currentId === item.id ? 'is-active' : ''}`}
                    onClick={() => setObservedId(item.id)}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </details>

            <div className="c22-sheet-inner">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
