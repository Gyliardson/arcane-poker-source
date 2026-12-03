import React from 'react';
import { SuitGlyph } from './Suits';
import type { SuitCode } from './Suits';

interface CardFaceProps {
  rank: string;
  suit: SuitCode;
  /** Optional accessible description when the card is more than decoration. */
  title?: string;
  className?: string;
}

const RED = '#b82532';
const INK = '#1b2230';

/** Vector playing-card face (150x210 grid) used by the experimental menus. */
export const CardFaceSvg: React.FC<CardFaceProps> = ({ rank, suit, title, className }) => {
  const color = suit === 'H' || suit === 'D' ? RED : INK;
  const big = rank === 'A' ? 78 : 58;
  return (
    <svg
      viewBox="0 0 150 210"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={`cf-paper-${rank}${suit}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbf5e6" />
          <stop offset="1" stopColor="#e6d6b2" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="146" height="206" rx="11" fill={`url(#cf-paper-${rank}${suit})`} stroke="#a38a5c" strokeWidth="2" />
      <rect x="9" y="9" width="132" height="192" rx="7" fill="none" stroke={color} strokeOpacity="0.22" strokeWidth="1" />
      <g fill={color} style={{ color }}>
        <text x="15" y="38" fontFamily="'Crimson Pro', Georgia, serif" fontWeight="800" fontSize="32">
          {rank}
        </text>
        <SuitGlyph suit={suit} x={15} y={44} size={20} fill={color} />
        <g transform="rotate(180 75 105)">
          <text x="15" y="38" fontFamily="'Crimson Pro', Georgia, serif" fontWeight="800" fontSize="32">
            {rank}
          </text>
          <SuitGlyph suit={suit} x={15} y={44} size={20} fill={color} />
        </g>
        <SuitGlyph suit={suit} x={75 - big / 2} y={105 - big / 2} size={big} fill={color} />
      </g>
    </svg>
  );
};

/** Face-down sealed card (the game's signature "Carta Selada"), 150x210 grid. */
export const SealedBackSvg: React.FC<{ className?: string; cracked?: boolean }> = ({ className, cracked = false }) => (
  <svg viewBox="0 0 150 210" className={className} aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="sb-body" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5b34a6" />
        <stop offset="0.55" stopColor="#3a1f73" />
        <stop offset="1" stopColor="#24124a" />
      </linearGradient>
      <radialGradient id="sb-seal" cx="0.38" cy="0.32" r="0.8">
        <stop offset="0" stopColor="#f6dc94" />
        <stop offset="0.55" stopColor="#c99f49" />
        <stop offset="1" stopColor="#7a5a1e" />
      </radialGradient>
      <pattern id="sb-lattice" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 7 H14 M7 0 V14" stroke="#c99f49" strokeOpacity="0.14" strokeWidth="1" />
      </pattern>
    </defs>
    <rect x="2" y="2" width="146" height="206" rx="11" fill="url(#sb-body)" stroke="#c99f49" strokeWidth="2.4" />
    <rect x="9" y="9" width="132" height="192" rx="7" fill="url(#sb-lattice)" stroke="#c99f49" strokeOpacity="0.55" strokeWidth="1" />
    <circle cx="75" cy="105" r="36" fill="none" stroke="#c99f49" strokeOpacity="0.5" strokeWidth="1.2" strokeDasharray="3 5" />
    <circle cx="75" cy="105" r="25" fill="url(#sb-seal)" stroke="#4a3613" strokeWidth="1.6" />
    <circle cx="75" cy="105" r="15" fill="none" stroke="#4a3613" strokeWidth="1.8" />
    <path d="M75 94 L79 105 L75 116 L71 105 Z" fill="#4a3613" />
    {cracked && <path d="M75 78 L70 96 L80 108 L72 124 L76 134" fill="none" stroke="#fff3c4" strokeWidth="2" strokeLinecap="round" />}
  </svg>
);
