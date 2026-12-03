import React from 'react';
import { SuitGlyph } from '../art/Suits';
import type { SuitCode } from '../art/Suits';
import type { ModeId } from '../types';

interface Props {
  mode: ModeId;
}

const META: Record<
  ModeId,
  {
    rank: string;
    suit: SuitCode;
    suitColor: string;
    cardBgTop: string;
    cardBgBottom: string;
    frameColor: string;
    accentColor: string;
    arcanaNum: string;
  }
> = {
  expedition: {
    rank: 'A',
    suit: 'S',
    suitColor: '#1b2230',
    cardBgTop: '#fbf3dd',
    cardBgBottom: '#e3cfa1',
    frameColor: '#b38228',
    accentColor: '#17624c',
    arcanaNum: 'I · NAVEGANTE',
  },
  chronicle: {
    rank: 'Q',
    suit: 'D',
    suitColor: '#b82532',
    cardBgTop: '#f8f1df',
    cardBgBottom: '#dfd2b5',
    frameColor: '#1f7f67',
    accentColor: '#1e5b73',
    arcanaNum: 'III · SELOS',
  },
  duel: {
    rank: 'K',
    suit: 'H',
    suitColor: '#b82532',
    cardBgTop: '#f8f0df',
    cardBgBottom: '#dfd0ba',
    frameColor: '#783db8',
    accentColor: '#4c2282',
    arcanaNum: 'V · DUELO',
  },
};

/**
 * Expressive graphic Tarot-Poker illustration (240x340 grid) forming the physical
 * face of each playable mode card in Proposal C ("Mão Arcana").
 */
export const TarotCardArt: React.FC<Props> = ({ mode }) => {
  const m = META[mode];
  return (
    <svg viewBox="0 0 240 340" className="pc-card-art" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`pc-paper-${mode}`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor={m.cardBgTop} />
          <stop offset="1" stopColor={m.cardBgBottom} />
        </linearGradient>
        <linearGradient id={`pc-plate-${mode}`} x1="0" y1="0" x2="1" y2="1">
          {mode === 'expedition' && (
            <>
              <stop offset="0" stopColor="#144d3e" />
              <stop offset="0.55" stopColor="#0a2822" />
              <stop offset="1" stopColor="#1c1507" />
            </>
          )}
          {mode === 'chronicle' && (
            <>
              <stop offset="0" stopColor="#123a4a" />
              <stop offset="0.55" stopColor="#0b2434" />
              <stop offset="1" stopColor="#1a1230" />
            </>
          )}
          {mode === 'duel' && (
            <>
              <stop offset="0" stopColor="#3e1b6e" />
              <stop offset="0.55" stopColor="#231044" />
              <stop offset="1" stopColor="#421226" />
            </>
          )}
        </linearGradient>
        <radialGradient id={`pc-sun-${mode}`} cx="0.5" cy="0.46" r="0.52">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.92" />
          <stop offset="0.45" stopColor="#f0be59" stopOpacity="0.42" />
          <stop offset="1" stopColor="#f0be59" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer crisp ivory card body */}
      <rect x="3" y="3" width="234" height="334" rx="16" fill={`url(#pc-paper-${mode})`} stroke="#20170c" strokeWidth="3" />
      <rect x="11" y="11" width="218" height="318" rx="11" fill="none" stroke={m.frameColor} strokeWidth="2.2" />

      {/* Top-left corner index (Tarot-style single header index leaves lower plate spotless) */}
      <g fill={m.suitColor}>
        <text x="20" y="42" fontFamily="'Alfa Slab One', Georgia, serif" fontSize="26">
          {m.rank}
        </text>
        <SuitGlyph suit={m.suit} x={20} y={48} size={18} fill={m.suitColor} />
      </g>

      {/* Top tarot numeral stamp */}
      <text
        x="120"
        y="34"
        textAnchor="middle"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="700"
        fontSize="10"
        letterSpacing="1.6"
        fill="#3a2c18"
        opacity="0.82"
      >
        {m.arcanaNum}
      </text>

      {/* Inner graphic illustration window */}
      <rect x="46" y="46" width="148" height="196" rx="8" fill={`url(#pc-plate-${mode})`} stroke={m.frameColor} strokeWidth="2.2" />

      {/* Bespoke geometric illustration per mode */}
      {mode === 'expedition' && (
        <g>
          <circle cx="120" cy="144" r="68" fill="url(#pc-sun-expedition)" />
          <g stroke="#f0cf7b" strokeOpacity="0.45" fill="none">
            <circle cx="120" cy="144" r="56" strokeWidth="1.4" strokeDasharray="3 5" />
            <circle cx="120" cy="144" r="42" strokeWidth="1.2" />
            <path d="M120 74 V214 M58 144 H182" strokeWidth="1" />
          </g>
          {/* Compass star behind giant Ace of Spades */}
          <path
            d="M120 80 L130 132 L176 144 L130 156 L120 208 L110 156 L64 144 L110 132 Z"
            fill="#f0cf7b"
            fillOpacity="0.24"
            stroke="#f0cf7b"
            strokeWidth="1.5"
          />
          <SuitGlyph suit="S" x={84} y={106} size={72} fill="#f7eed8" stroke="#181208" strokeWidth={3.5} />
          {/* Golden compass diamond inside the Spade */}
          <path d="M120 124 L128 142 L120 160 L112 142 Z" fill="#f0be59" stroke="#1b1204" strokeWidth="1.4" />
        </g>
      )}

      {mode === 'chronicle' && (
        <g>
          <g stroke="#5bd6ff" strokeOpacity="0.28" strokeWidth="1.2" fill="none">
            <path d="M46 144 H194 M120 46 V242" />
            <circle cx="120" cy="144" r="58" strokeDasharray="4 6" />
          </g>
          {/* Three interlocked domain seals: Emerald, Amber, Amethyst */}
          <circle cx="120" cy="118" r="28" fill="#175946" fillOpacity="0.72" stroke="#4be3a0" strokeWidth="3" />
          <circle cx="96" cy="160" r="28" fill="#6b4412" fillOpacity="0.72" stroke="#f0be59" strokeWidth="3" />
          <circle cx="144" cy="160" r="28" fill="#3c1f6e" fillOpacity="0.72" stroke="#c77dff" strokeWidth="3" />
          <SuitGlyph suit="D" x={100} y={124} size={40} fill="#fbf3dd" stroke="#15101e" strokeWidth={2.5} />
          <circle cx="120" cy="144" r="7" fill="#b82532" />
        </g>
      )}

      {mode === 'duel' && (
        <g>
          {/* Dramatic diagonal clash: crimson face card vs violet Sealed Card */}
          <path d="M46 242 L194 46 V242 Z" fill="#5e1730" fillOpacity="0.58" />
          <line x1="46" y1="242" x2="194" y2="46" stroke="#f0cf7b" strokeWidth="2.2" strokeDasharray="5 5" />
          {/* Left tilted face card */}
          <g transform="translate(62 96) rotate(-12)">
            <rect width="58" height="82" rx="6" fill="#fbf3dd" stroke="#1b1204" strokeWidth="2" />
            <SuitGlyph suit="H" x={15} y={24} size={28} fill="#b82532" />
          </g>
          {/* Right tilted Sealed Card */}
          <g transform="translate(122 108) rotate(11)">
            <rect width="58" height="82" rx="6" fill="#3a1f73" stroke="#f0cf7b" strokeWidth="2.2" />
            <circle cx="29" cy="41" r="15" fill="#c99f49" stroke="#24124a" strokeWidth="2" />
            <path d="M29 31 L34 41 L29 51 L24 41 Z" fill="#24124a" />
          </g>
          {/* Crossed spark lines at center */}
          <path d="M108 136 L132 152 M132 136 L108 152" stroke="#fff3c4" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
