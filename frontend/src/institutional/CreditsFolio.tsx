import {
  AUDIO_PROVENANCE_ORIGINAL, AUTHOR_NAME, DOCUMENT_FORMAT, FONT_CREDITS, FONT_SPECIMEN, JS_LIBRARY_CREDITS, formatVersion,
} from './legalData';
import { BrassExternalGlyph, CodexChapterHead, CodexDivider } from './primitives';
import { Folio, type CodexSpineItem } from './Folio';
import type { InstitutionalPageProps } from './mount';
import brandCrest64 from '../assets/pixel/hud/brand-crest.png';
import laurelLeft from '../assets/pixel/hud/laurel-left.png';
import laurelRight from '../assets/pixel/hud/laurel-right.png';

function shortHostLabel(url: string): string {
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, '');
  const githubOwner = pathname.split('/')[1];
  return host === 'github.com' && githubOwner ? `github.com/${githubOwner}` : host;
}

export function CreditsFolio({ locale, copy }: InstitutionalPageProps) {
  const c22 = copy.credits;

  const requiredAudio = AUDIO_PROVENANCE_ORIGINAL.sourcePacks.filter((p) => p.attribution_required);
  const cc0Audio = AUDIO_PROVENANCE_ORIGINAL.sourcePacks.filter((p) => !p.attribution_required);

  const spineItems: CodexSpineItem[] = [
    { id: 'autoria', label: c22.toc.author },
    { id: 'audio', label: c22.toc.audio },
    { id: 'fontes', label: c22.toc.fonts },
    { id: 'bibliotecas', label: c22.toc.libraries },
    { id: 'ferramentas-offline', label: c22.toc.offline },
  ];

  return (
    <Folio
      nav={copy.nav}
      activeSurface="credits"
      spineItems={spineItems}

    >
      <header className="c22-page-head c22-stagger-1">
        <span className="c22-eyebrow">{c22.eyebrow}</span>
        <h1 className="c22-h1">{c22.title}</h1>
        <p className="c22-page-intro">{c22.intro}</p>
      </header>

      {/* I. Heraldic Author Plaque */}
      <section id="autoria" aria-labelledby="c22-cred-author" className="c22-section c22-stagger-2">
        <CodexChapterHead roman="I" id="c22-cred-author" title={c22.authorHeading} />

        <article className="c22-author-plaque">
          <div className="c22-author-banner vh-mat-felt">
            <div className="c22-laurel-crest" aria-hidden="true">
              <img src={laurelLeft} width={16} height={32} alt="" className="pixel-art" />
              <img src={brandCrest64} width={48} height={48} alt="" className="pixel-art" />
              <img src={laurelRight} width={16} height={32} alt="" className="pixel-art" />
            </div>
            <div>
              <h3>{AUTHOR_NAME}</h3>
              <span>{c22.authorSubtitle}</span>
            </div>
          </div>
          <div className="c22-author-body">
            <p className="c22-prose">{c22.authorRole}</p>
            <p className="c22-author-scope">{c22.authorLicenseSummary}</p>
            <div className="c22-inline-actions">
              <a
                href="/licenses/#polyform"
                className="c22-text-action"
              >
                {c22.readGameLicense}
              </a>
              <span className="c22-sep" aria-hidden="true">·</span>
              <a
                href="/licenses/#notice"
                className="c22-text-action"
              >
                {c22.readCopyrightNotice}
              </a>
            </div>
          </div>
        </article>
      </section>

      <CodexDivider />

      {/* II. Music & Sound Effects */}
      <section id="audio" aria-labelledby="c22-cred-audio" className="c22-section">
        <CodexChapterHead
          roman="II"
          id="c22-cred-audio"
          title={c22.audioHeading}
          action={
            <a
              href="/licenses/#audio"
              className="c22-text-action"
            >
              {c22.readAllAudioTerms}
            </a>
          }
        />

        <p className="c22-prose">{c22.audioIntro}</p>

        {/* De-boxed Brass-Ruled Numeric Ledger */}
        <div className="c22-metrics-bar">
          <div>
            <strong>{AUDIO_PROVENANCE_ORIGINAL.creationSummary.original_synthesis}</strong>
            <span>{c22.audioStats.original}</span>
          </div>
          <div>
            <strong>{AUDIO_PROVENANCE_ORIGINAL.creationSummary.hybrid_composition}</strong>
            <span>{c22.audioStats.hybrid}</span>
          </div>
          <div>
            <strong>{AUDIO_PROVENANCE_ORIGINAL.creationSummary.external_recording}</strong>
            <span>{c22.audioStats.external}</span>
          </div>
          <div>
            <strong>{AUDIO_PROVENANCE_ORIGINAL.totalDerivedAssets}</strong>
            <span>{c22.audioStats.total}</span>
          </div>
        </div>

        {/* Required CC-BY-3.0 Artists */}
        <div id="audio-obrigatorio" className="c22-subblock">
          <h3 className="c22-h3">{c22.audioRequiredTitle}</h3>
          <p className="c22-sub-desc">{c22.audioRequiredDesc}</p>
          <div className="c22-ccby-grid">
            {requiredAudio.map((pack) => (
              <article key={pack.pack_id} className="c22-ccby-card">
                <div className="c22-ccby-head">
                  <h4>{pack.title}</h4>
                  <span className="c22-stamp c22-stamp--crimson">{pack.license}</span>
                </div>
                <p className="c22-ccby-byline">
                  <strong>{pack.author}</strong> · {pack.audio_file_count} {c22.filesLabel}
                </p>
                <blockquote className="c22-ccby-quote" lang="en">
                  {pack.attribution_text}
                </blockquote>
                <div className="c22-ccby-foot">
                  <a
                    href={pack.page_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="c22-text-action"
                    title={pack.page_url}
                  >
                    <span>{shortHostLabel(pack.page_url)}</span>
                    <BrassExternalGlyph />
                  </a>
                  <a
                    href="/licenses/AUDIO_PROVENANCE_MANIFEST.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="c22-text-action"
                  >
                    <span>{DOCUMENT_FORMAT.json}</span>
                    <BrassExternalGlyph />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* CC0-1.0 Audio Archive */}
        <div id="audio-cc0" className="c22-subblock">
          <h3 className="c22-h3">{c22.audioCc0Title}</h3>
          <p className="c22-sub-desc">{c22.audioCc0Desc}</p>

          <div className="c22-ledger c22-ledger--audio" role="region" aria-label={c22.audioCc0Title}>
            <div className="c22-ledger-head" aria-hidden="true">
              <span>{c22.colPack}</span>
              <span>{c22.colLicense}</span>
              <span>{c22.colSource}</span>
            </div>
            {cc0Audio.map((pack) => (
              <article key={pack.pack_id} className="c22-ledger-row c22-audio-row">
                <div className="c22-cell-main">
                  <strong>{pack.title}</strong>
                  <span>
                    {pack.author} · {pack.audio_file_count} {c22.filesLabel}
                  </span>
                </div>
                <div className="c22-cell-badge">
                  <span className="c22-mono-tag">{pack.license}</span>
                </div>
                <div className="c22-cell-source">
                  <a
                    href={pack.page_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="c22-text-action"
                    title={pack.page_url}
                  >
                    {shortHostLabel(pack.page_url)}
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <CodexDivider />

      {/* III. Typography */}
      <section id="fontes" aria-labelledby="c22-cred-fonts" className="c22-section">
        <CodexChapterHead
          roman="III"
          id="c22-cred-fonts"
          title={c22.fontsHeading}
          action={
            <a
              href="/licenses/#fontes"
              className="c22-text-action"
            >
              {c22.readAllFontTerms}
            </a>
          }
        />

        <p className="c22-prose">{c22.fontsIntro}</p>

        <div className="c22-fonts-grid">
          {FONT_CREDITS.map((font) => (
            <article key={font.slug} className="c22-font-plate">
              <div className="c22-font-head">
                <h3>{font.name}</h3>
                <span className="c22-mono-tag">{font.license}</span>
              </div>
              <div className="c22-font-specimen" style={{ fontFamily: font.cssFamily }}>
                {FONT_SPECIMEN}
              </div>
              <p className="c22-font-role">{font.role[locale]}</p>
              <div className="c22-font-foot">
                <code>{font.pkg}@{font.version}</code>
                <a
                  href={font.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="c22-text-action"
                >
                  <span>{c22.originalBtn}</span>
                  <BrassExternalGlyph />
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      <CodexDivider />

      {/* IV. Web Client Libraries — Exact 4-Column Uniform Ledger (intl-messageformat <= 1px) */}
      <section id="bibliotecas" aria-labelledby="c22-cred-libs" className="c22-section">
        <CodexChapterHead
          roman="IV"
          id="c22-cred-libs"
          title={c22.librariesHeading}
          action={
            <a
              href="/licenses/#bibliotecas"
              className="c22-text-action"
            >
              {c22.readAllLibraryTerms}
            </a>
          }
        />

        <p className="c22-prose">{c22.librariesIntro}</p>

        <div className="c22-ledger c22-ledger--libs" role="region" aria-label={c22.librariesHeading}>
          <div className="c22-ledger-head" aria-hidden="true">
            <span>{c22.colLibrary}</span>
            <span>{c22.colLicense}</span>
            <span>{c22.colSource}</span>
            <span>{c22.colTerms}</span>
          </div>

          {JS_LIBRARY_CREDITS.map((lib) => (
            <article
              key={lib.name}
              className="c22-ledger-row c22-lib-row"
              data-lib-name={lib.name}
            >
              <div className="c22-cell-main">
                <div className="c22-lib-title-line">
                  <code className="c22-lib-name">{lib.name}</code>
                  <span className="c22-lib-ver">{formatVersion(lib.version)}</span>
                </div>
                <span className="c22-lib-role">
                  {c22.jsRoles[lib.name] ?? lib.role[locale]}
                </span>
                <span className="c22-lib-author">{lib.author}</span>
              </div>
              <div className="c22-cell-badge">
                <span className="c22-mono-tag">{lib.license}</span>
              </div>
              <div className="c22-cell-source">
                <a
                  href={lib.upstreamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="c22-text-action"
                  title={lib.upstreamUrl}
                >
                  {shortHostLabel(lib.upstreamUrl)}
                </a>
              </div>
              <div className="c22-cell-action">
                <a
                  href={lib.noticeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="c22-text-action"
                >
                  <span>{c22.originalBtn}</span>
                  <BrassExternalGlyph />
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      <CodexDivider />

      {/* V. Offline Production Tools — Clean 3-Column Typographic Colophon */}
      <section id="ferramentas-offline" aria-labelledby="c22-cred-offline" className="c22-section">
        <CodexChapterHead roman="V" id="c22-cred-offline" title={c22.offlineHeading} />
        <p className="c22-prose">{c22.offlineIntro}</p>

        <div className="c22-offline-columns">
          {AUDIO_PROVENANCE_ORIGINAL.productionTools.map((tool) => (
            <article key={tool.name} className="c22-offline-col">
              <h3>{tool.name}</h3>
              <p className="c22-offline-role" lang="en">{tool.role}</p>
              <p className="c22-offline-lic" lang="en">{tool.license}</p>
              {'output_ownership' in tool && tool.output_ownership && (
                <p className="c22-offline-own" lang="en">{tool.output_ownership}</p>
              )}
              <a
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="c22-text-action"
                title={tool.url}
              >
                <span>{shortHostLabel(tool.url)}</span>
                <BrassExternalGlyph />
              </a>
            </article>
          ))}
        </div>
      </section>
    </Folio>
  );
}
