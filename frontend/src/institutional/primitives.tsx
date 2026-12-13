import React, { useState } from 'react';

/**
 * Goal 09.6 · C2.2 — Editorial Archival Primitives (Zero Generic Green Squares)
 *
 * Replaces boxed chevron controls with fine antique-brass editorial mechanics:
 *  - Hairline brass plus/minus fleuron indicator integrated directly into typographic rows.
 *  - Subtle recessed archival colophon for SHA-256 verification with quiet inline copy.
 *  - Engraved chapter numerals & brass lozenge rules matching Pixel Arcano Clean.
 */

export const BrassArrowGlyph: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    width="13"
    height="13"
    viewBox="0 0 14 14"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M5 2.5L9.5 7L5 11.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="square"
    />
  </svg>
);

export const BrassExternalGlyph: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path
      d="M7 2H10V5M9.8 2.2L5.2 6.8M8.8 6.8V9.6H2.4V3.2H5.2"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="square"
    />
  </svg>
);

/** Refined engraved diamond + hairline plus/minus indicator (replaces boxed chevrons completely) */
export const ArchivalPlusMinusGlyph: React.FC = () => (
  <svg
    className="c22-ledger-glyph"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M8 1.4L14.6 8L8 14.6L1.4 8Z"
      stroke="currentColor"
      strokeWidth="1.1"
      className="c22-glyph-diamond"
    />
    <path
      d="M5.2 8H10.8"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
    />
    <path
      d="M8 5.2V10.8"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
      className="c22-glyph-vert"
    />
  </svg>
);

/** Fine editorial divider with centered antique-brass diamond filigree */
export const CodexDivider: React.FC = () => (
  <div className="c22-divider" aria-hidden="true">
    <span className="c22-divider-line" />
    <svg width="26" height="12" viewBox="0 0 26 12" fill="none" className="c22-divider-motif">
      <path d="M1 6H7M19 6H25" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      <path d="M13 1L18 6L13 11L8 6Z" stroke="currentColor" strokeWidth="1.15" />
      <path d="M13 3.8L15.2 6L13 8.2L10.8 6Z" fill="currentColor" />
    </svg>
    <span className="c22-divider-line" />
  </div>
);

/** Editorial chapter heading with Roman numeral marker and engraved brass hairline */
export const CodexChapterHead: React.FC<{
  roman: string;
  id: string;
  title: string;
  action?: React.ReactNode;
}> = ({ roman, id, title, action }) => (
  <div className="c22-chapter-head">
    <div className="c22-chapter-main">
      <span className="c22-chapter-roman" aria-hidden="true">{roman}</span>
      <h2 id={id} className="c22-h2">{title}</h2>
    </div>
    {action && <div className="c22-chapter-action">{action}</div>}
  </div>
);

/**
 * Hairline editorial disclosure (<details>/<summary>) with ZERO boxes or green squares.
 * Renders as a clean antique-brass hairline typographic row with a rotating diamond +/-
 * mark and a quiet left-ruled parchment recess when opened.
 */
export const ArchivalLedgerToggle: React.FC<{
  label: string;
  meta?: string;
  children: React.ReactNode;
  testId?: string;
}> = ({ label, meta, children, testId }) => (
  <details className="c22-ledger-toggle" data-testid={testId}>
    <summary className="c22-ledger-summary">
      <ArchivalPlusMinusGlyph />
      <span className="c22-ledger-label">{label}</span>
      {meta && <span className="c22-ledger-meta">{meta}</span>}
    </summary>
    <div className="c22-ledger-panel">{children}</div>
  </details>
);

export interface HashColophonItem {
  label: string;
  path: string;
  sha256: string;
}

/** Quiet bottom archival colophon for SHA-256 verification + inline copy feedback */
export const ArchivalHashColophon: React.FC<{
  toggleLabel: string;
  fileLabel: string;
  shaLabel: string;
  copyLabel: string;
  copiedLabel: string;
  items: HashColophonItem[];
  testId?: string;
}> = ({ toggleLabel, fileLabel, shaLabel, copyLabel, copiedLabel, items, testId }) => {
  const [copiedSha, setCopiedSha] = useState<string | null>(null);

  const handleCopy = async (sha: string) => {
    try {
      if (!navigator.clipboard) return;
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
    } catch {
      // The hash remains visible and selectable when clipboard access is denied.
    }
  };

  return (
    <ArchivalLedgerToggle
      label={toggleLabel}
      meta={items[0]?.sha256.slice(0, 12)}
      testId={testId}
    >
      <div className="c22-colophon-list">
        {items.map((item) => {
          const isCopied = copiedSha === item.sha256;
          return (
            <div key={item.path} className="c22-colophon-row">
              <div className="c22-colophon-fields">
                <div>
                  <span className="c22-colophon-key">{item.label || fileLabel}</span>
                  <code>{item.path}</code>
                </div>
                <div>
                  <span className="c22-colophon-key">{shaLabel}</span>
                  <code>{item.sha256}</code>
                </div>
              </div>
              <button
                type="button"
                className={`c22-colophon-copy ${isCopied ? 'is-copied' : ''}`}
                onClick={() => handleCopy(item.sha256)}
              >
                <span aria-live="polite">{isCopied ? copiedLabel : copyLabel}</span>
              </button>
            </div>
          );
        })}
      </div>
    </ArchivalLedgerToggle>
  );
};
