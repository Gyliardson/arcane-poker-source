import React from 'react';

export type SuitCode = 'S' | 'H' | 'D' | 'C';

/**
 * Vector suit glyphs drawn on a 100x100 grid. Used by the experimental menu proposals so the
 * suits stay crisp at any scale (the duel table keeps its integer-scaled pixel sprites).
 */
const SPADE =
  'M50 5 C50 5 12 35 12 60 C12 76 25 84 38 82 C42 81.5 45 80 47 77 C46 87 42 93 33 95 L67 95 C58 93 54 87 53 77 C55 80 58 81.5 62 82 C75 84 88 76 88 60 C88 35 50 5 50 5 Z';
const HEART =
  'M50 92 C50 92 8 63 8 34 C8 18 21 7 34 7 C42 7 48 11 50 17 C52 11 58 7 66 7 C79 7 92 18 92 34 C92 63 50 92 50 92 Z';
const DIAMOND = 'M50 3 L87 50 L50 97 L13 50 Z';

interface GlyphProps {
  suit: SuitCode;
  /** Top-left corner in the parent SVG user space. */
  x?: number;
  y?: number;
  /** Rendered edge length in the parent SVG user space. */
  size?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

/** A suit glyph meant to be placed inside another `<svg>`. */
export const SuitGlyph: React.FC<GlyphProps> = ({
  suit,
  x = 0,
  y = 0,
  size = 100,
  fill = 'currentColor',
  stroke,
  strokeWidth,
}) => {
  const common = { fill, stroke, strokeWidth: strokeWidth ? strokeWidth * (100 / size) : undefined, strokeLinejoin: 'round' as const };
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 100})`}>
      {suit === 'S' && <path d={SPADE} {...common} />}
      {suit === 'H' && <path d={HEART} {...common} />}
      {suit === 'D' && <path d={DIAMOND} {...common} />}
      {suit === 'C' && (
        <g {...common}>
          <circle cx="50" cy="29" r="20" />
          <circle cx="27" cy="58" r="20" />
          <circle cx="73" cy="58" r="20" />
          <path d="M43 58 H57 L63 95 H37 Z" />
        </g>
      )}
    </g>
  );
};

/** Standalone suit icon for use in HTML flow. */
export const SuitIcon: React.FC<{ suit: SuitCode; size?: number | string; className?: string }> = ({
  suit,
  size = '1em',
  className,
}) => (
  <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true" focusable="false">
    <SuitGlyph suit={suit} />
  </svg>
);
