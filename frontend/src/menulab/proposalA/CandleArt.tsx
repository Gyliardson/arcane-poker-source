import React from 'react';

/** Pillar candle with a dripping wax body, brass dish and a layered flame. Light logic lives in CSS/rig. */
export const CandleArt: React.FC = () => (
  <svg viewBox="0 0 120 340" className="pa-candle-svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="pa-wax" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#b9a477" />
        <stop offset="0.35" stopColor="#f3e8c8" />
        <stop offset="1" stopColor="#c9b588" />
      </linearGradient>
      <linearGradient id="pa-brass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f0cf7b" />
        <stop offset="0.5" stopColor="#a47c2e" />
        <stop offset="1" stopColor="#5a3f12" />
      </linearGradient>
      <radialGradient id="pa-flame-outer" cx="0.5" cy="0.75" r="0.7">
        <stop offset="0" stopColor="#fff6c8" />
        <stop offset="0.45" stopColor="#ffc861" />
        <stop offset="1" stopColor="#ff7a2a" stopOpacity="0.85" />
      </radialGradient>
    </defs>

    <ellipse cx="60" cy="322" rx="54" ry="14" fill="#2b1c07" />
    <ellipse cx="60" cy="316" rx="54" ry="14" fill="url(#pa-brass)" />
    <ellipse cx="60" cy="313" rx="40" ry="9" fill="#3b2a0d" fillOpacity="0.7" />

    <path d="M38 118 H82 V314 H38 Z" fill="url(#pa-wax)" />
    <path d="M38 118 Q36 160 41 190 Q46 160 44 124 Z" fill="#fffaf0" fillOpacity="0.7" />
    <path d="M82 118 Q85 150 80 176 Q76 150 78 122 Z" fill="#fffaf0" fillOpacity="0.55" />
    <ellipse cx="60" cy="118" rx="22" ry="7" fill="#ead9ac" />
    <ellipse cx="60" cy="119" rx="14" ry="4" fill="#caa561" fillOpacity="0.8" />
    <ellipse cx="60" cy="313" rx="22" ry="5" fill="#000" fillOpacity="0.28" />

    <path d="M60 119 V106" stroke="#2a1608" strokeWidth="2.4" strokeLinecap="round" />

    <g className="pa-flame" style={{ transformOrigin: '60px 106px' }}>
      <path d="M60 26 C76 54 84 76 60 106 C36 76 44 54 60 26 Z" fill="url(#pa-flame-outer)" />
      <path className="pa-flame-core" d="M60 62 C68 76 70 88 60 104 C50 88 52 76 60 62 Z" fill="#fffdf0" fillOpacity="0.92" />
      <path d="M60 94 C64 98 64 102 60 106 C56 102 56 98 60 94 Z" fill="#6aa9ff" fillOpacity="0.7" />
    </g>
  </svg>
);
