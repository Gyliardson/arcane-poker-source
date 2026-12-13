import type React from 'react';

export const DesktopGlyph: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2" y="3" width="16" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M7 17H13M10 14V17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M5.5 7.5L10 5.5L14.5 7.5L10 9.5Z" fill="currentColor" opacity="0.55" />
  </svg>
);

/** Crisp geometric brass ornament diamond divider (zero emojis). */
export const ReturnArrowGlyph: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M10.5 3.5L5.5 8L10.5 12.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Crisp geometric external/document icon. */
export const DocumentGlyph: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 2.5H9.5L12.5 5.5V13.5H4V2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M9.5 2.5V5.5H12.5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);
