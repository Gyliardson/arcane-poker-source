import { DOCUMENT_FORMAT, FONT_CREDITS, I18N_RUNTIME_NOTICES, PRESERVED_LEGAL_ORIGINALS } from './legalData';
import { DesktopGlyph, DocumentGlyph } from './glyphs';
import { ArchivalLedgerToggle, BrassExternalGlyph, CodexChapterHead, CodexDivider } from './primitives';
import { Folio, type CodexSpineItem } from './Folio';
import { InstitutionalLinks } from './InstitutionalLinks';
import { INSTITUTIONAL_CONTACT } from './contact';
import type { InstitutionalPageProps } from './mount';

import pEscolhaMd from '../assets/pixel/powers/escolha_arcana-md.png';
import pPressagioMd from '../assets/pixel/powers/pressagio-md.png';
import pEscudoMd from '../assets/pixel/powers/escudo_arcano-md.png';
import suitS from '../assets/pixel/cards/suit-S-sm.png';
import suitH from '../assets/pixel/cards/suit-H-sm.png';
import suitD from '../assets/pixel/cards/suit-D-sm.png';
import suitC from '../assets/pixel/cards/suit-C-sm.png';

export function AboutFolio({ locale, copy }: InstitutionalPageProps) {
  const { approved, common, services, portalShowcaseAlt, about: c22 } = copy;

  const spineItems: CodexSpineItem[] = [
    { id: 'c22-how', label: c22.chapters.game },
    { id: 'c22-privacy', label: c22.chapters.privacy },
    { id: 'c22-retention', label: c22.chapters.retention },
    { id: 'c22-credits', label: c22.chapters.credits },
    { id: 'c22-feedback', label: c22.chapters.feedback },
  ];

  const primaryLabels: Record<string, string> = {
    polyform: approved['about.codeLicense'],
    notice: approved['about.rightsNotice'],
    'mit-historico': approved['about.historicalMit'],
    bibliotecas: approved['about.javascriptLicenses'],
    audio: approved['about.audioCredits'],
  };

  return (
    <Folio
      nav={copy.nav}
      activeSurface="about"
      spineItems={spineItems}

    >
      {/* Opening Illuminated Spread */}
      <header className="c22-hero c22-stagger-1">
        <div className="c22-hero-copy">
          <div className="c22-eyebrow-row">
            <span className="c22-eyebrow">{c22.eyebrow}</span>
            <span className="c22-eyebrow-dot" aria-hidden="true" />
            <span className="c22-stamp">{c22.noBettingStamp}</span>
          </div>
          <h1 className="c22-h1">{approved['about.heading']}</h1>
          <p className="c22-hero-lead">{approved['about.game']}</p>
          <p className="c22-hero-sub">{c22.heroSummary}</p>
          <div className="c22-suit-strip" aria-hidden="true">
            <img src={suitS} width={12} height={12} alt="" className="pixel-art" />
            <img src={suitH} width={12} height={12} alt="" className="pixel-art" />
            <img src={suitD} width={12} height={12} alt="" className="pixel-art" />
            <img src={suitC} width={12} height={12} alt="" className="pixel-art" />
          </div>
        </div>

        <figure className="c22-hero-figure">
          <div className="c22-hero-frame">
            <img
              src="/arcane-poker-share.png"
              alt={portalShowcaseAlt}
              className="c22-hero-img"
            />
          </div>
          <figcaption>{c22.portalCaption}</figcaption>
        </figure>
      </header>

      {/* Inlaid Emerald Baize-Felt Device Ribbon — strictly BEFORE Privacy & Progress */}
      <aside className="c22-felt-ribbon vh-mat-felt c22-stagger-2" aria-label={c22.deviceTitle}>
        <div className="c22-felt-icon">
          <DesktopGlyph />
        </div>
        <div className="c22-felt-copy">
          <strong>{c22.deviceTitle}</strong>
          <p>{approved['about.desktopRecommendation']}</p>
        </div>
      </aside>

      {/* Chapter I: How Arcane Poker Works — Real Pixel-Art Medallions */}
      <section id="c22-how" aria-labelledby="c22-h-how" className="c22-section c22-stagger-3">
        <CodexChapterHead roman="I" id="c22-h-how" title={c22.chapters.game} />
        <p className="c22-prose">{c22.howIntro}</p>

        <div className="c22-pillars">
          <article className="c22-pillar">
            <div className="c22-pillar-medallion">
              <img src={pEscolhaMd} width={32} height={32} alt="" aria-hidden="true" className="pixel-art" />
            </div>
            <h3>{c22.pillars.duelTitle}</h3>
            <p>{c22.pillars.duelDesc}</p>
          </article>
          <article className="c22-pillar">
            <div className="c22-pillar-medallion">
              <img src={pPressagioMd} width={32} height={32} alt="" aria-hidden="true" className="pixel-art" />
            </div>
            <h3>{c22.pillars.journeyTitle}</h3>
            <p>{c22.pillars.journeyDesc}</p>
          </article>
          <article className="c22-pillar">
            <div className="c22-pillar-medallion">
              <img src={pEscudoMd} width={32} height={32} alt="" aria-hidden="true" className="pixel-art" />
            </div>
            <h3>{c22.pillars.craftTitle}</h3>
            <p>{c22.pillars.craftDesc}</p>
          </article>
        </div>
      </section>

      <CodexDivider />

      {/* Chapter II: Privacy & Progress — De-Boxed Editorial Split */}
      <section id="c22-privacy" aria-labelledby="c22-h-privacy" className="c22-section">
        <CodexChapterHead roman="II" id="c22-h-privacy" title={approved['about.privacyHeading']} />
        <InstitutionalLinks locale={locale} />

        <div className="c22-editorial-split">
          <article className="c22-split-col">
            <h3>{c22.visitorCardTitle}</h3>
            <p>{c22.visitorShort}</p>
          </article>
          <article className="c22-split-col c22-split-col--accent">
            <h3>{c22.googleCardTitle}</h3>
            <p>{c22.googleShort}</p>
          </article>
        </div>

        <p className="c22-prose">{approved['about.visitorPrivacy']}</p>
        <p className="c22-prose">{approved['about.servicePrivacy']}</p>
        <p className="c22-prose">
          <a className="c22-text-action" href={`/feedback-privacy#${locale}`}>
            {approved['about.feedbackPrivacy']}
          </a>
        </p>

        <div className="c22-infra-ledger" role="region" aria-label={c22.servicesTitle}>
          <div className="c22-ledger-kicker">{c22.servicesTitle}</div>
          <dl className="c22-infra-grid">
            <div>
              <dt>{services.cloudflare.name}</dt>
              <dd>{services.cloudflare.role}</dd>
            </div>
            <div>
              <dt>{services.render.name}</dt>
              <dd>{services.render.role}</dd>
            </div>
            <div>
              <dt>{services.supabase.name}</dt>
              <dd>{services.supabase.role}</dd>
            </div>
          </dl>
        </div>
      </section>

      <CodexDivider />

      {/* Chapter III: Retention & Deletion */}
      <section id="c22-retention" aria-labelledby="c22-h-retention" className="c22-section">
        <CodexChapterHead roman="III" id="c22-h-retention" title={approved['about.retentionHeading']} />
        <p className="c22-prose">{approved['about.retention']}</p>
        <div className="c22-deletion-strip">
          <div className="c22-deletion-left">
            <span className="c22-deletion-kicker">{c22.deletionBoxTitle}</span>
            <code className="c22-deletion-path">{c22.deletionPath}</code>
          </div>
          <span className="c22-deletion-note">{c22.recoveryNote}</span>
        </div>
      </section>

      <CodexDivider />

      {/* Chapter IV: Credits & Licenses — Dark Tabletop Destination Plaques */}
      <section id="c22-credits" aria-labelledby="c22-h-credits" className="c22-section">
        <CodexChapterHead roman="IV" id="c22-h-credits" title={approved['about.creditsHeading']} />
        <p className="c22-prose">{approved['about.credits']}</p>
        <p className="c22-prose">{approved['about.sourceLicenseScope']}</p>

        <div className="c22-plaque-grid">
          <article className="c22-plaque c22-plaque--felt vh-mat-felt">
            <div>
              <h3>{c22.creditsCardTitle}</h3>
              <p>{c22.creditsCardDesc}</p>
            </div>
            <a
              href="/credits.html"
              className="btn vh-btn-emerald btn-sm"
            >
              {c22.creditsCardCta}
            </a>
          </article>
          <article className="c22-plaque c22-plaque--wood vh-mat-wood">
            <div>
              <h3>{c22.licensesCardTitle}</h3>
              <p>{c22.licensesCardDesc}</p>
            </div>
            <a
              href="/licenses/"
              className="btn btn-primary btn-sm"
            >
              {c22.licensesCardCta}
            </a>
          </article>
        </div>

        {/* Clean Typographic Ledger of Direct Original Files */}
        <div className="c22-originals-ledger">
          <div className="c22-ledger-kicker">{c22.directOriginalsTitle}</div>
          <ul className="c22-originals-rows">
            {PRESERVED_LEGAL_ORIGINALS.map((doc) => (
              <li key={doc.id} className="c22-originals-row">
                <a
                  href={doc.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="c22-original-title"
                >
                  <DocumentGlyph />
                  <span>{primaryLabels[doc.id]}</span>
                </a>
                <div className="c22-original-links">
                  <a
                    href={`/licenses/#${doc.anchor}`}
                    className="c22-text-action"
                  >
                    {DOCUMENT_FORMAT.html}
                  </a>
                  <span className="c22-sep" aria-hidden="true">·</span>
                  <a
                    href={doc.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="c22-text-action"
                  >
                    <span>{common.openOriginalShort}</span>
                    <BrassExternalGlyph />
                  </a>
                </div>
              </li>
            ))}
          </ul>

          <div className="c22-sub-toggles">
            <ArchivalLedgerToggle
              label={approved['about.runtimeLicenses']}
              meta={`${I18N_RUNTIME_NOTICES.length} · FormatJS`}
            >
              <ul className="c22-inline-file-list">
                {I18N_RUNTIME_NOTICES.map((item) => (
                  <li key={item.pkg}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer">
                      {item.pkg}
                    </a>
                    <span>{item.license}</span>
                  </li>
                ))}
              </ul>
            </ArchivalLedgerToggle>

            <ArchivalLedgerToggle
              label={approved['about.fontLicenses']}
              meta={`${FONT_CREDITS.length} · SIL OFL 1.1`}
            >
              <ul className="c22-inline-file-list">
                {FONT_CREDITS.map((font) => (
                  <li key={font.slug}>
                    <a href={font.href} target="_blank" rel="noopener noreferrer">
                      {font.name}
                    </a>
                    <span>{font.license}</span>
                  </li>
                ))}
              </ul>
            </ArchivalLedgerToggle>
          </div>
        </div>
      </section>

      <CodexDivider />

      {/* Chapter V: Feedback — Inlaid Walnut Seal Plaque */}
      <section id="c22-feedback" aria-labelledby="c22-h-feedback" className="c22-section">
        <CodexChapterHead roman="V" id="c22-h-feedback" title={approved['about.feedbackHeading']} />

        <div className="c22-feedback-plaque vh-mat-wood">
          <div className="c22-feedback-row">
            <p>{c22.feedbackIntro}</p>
            <a href="/feedback?from=about" className="btn btn-primary btn-sm">
              {c22.feedbackCta}
            </a>
          </div>
          <div className="c22-feedback-row c22-feedback-row--sub">
            <p>{c22.feedbackEmailIntro}</p>
            <a href={`mailto:${INSTITUTIONAL_CONTACT}`} className="c22-gold-link">
              {approved['about.feedbackLink']}
            </a>
          </div>
        </div>
      </section>
    </Folio>
  );
}
