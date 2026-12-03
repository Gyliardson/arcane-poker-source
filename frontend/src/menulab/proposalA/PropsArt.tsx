import React from 'react';

/** Non-interactive table props that give the room a lived-in feel and echo the "Selos Partidos" theme. */
export const InkwellArt: React.FC = () => (
  <svg viewBox="0 0 150 170" className="pa-prop-svg" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="pa-ink-glass" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#4a4a63" />
        <stop offset="0.45" stopColor="#14141f" />
        <stop offset="1" stopColor="#05050a" />
      </radialGradient>
      <linearGradient id="pa-ink-brass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f0cf7b" />
        <stop offset="1" stopColor="#7a5a1e" />
      </linearGradient>
      <linearGradient id="pa-feather" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#f6efe0" />
        <stop offset="1" stopColor="#bda884" />
      </linearGradient>
    </defs>
    <path d="M96 12 C118 4 140 30 132 58 C126 80 100 104 78 132 C70 118 72 90 80 66 C86 44 84 22 96 12 Z" fill="url(#pa-feather)" stroke="#6b5836" strokeWidth="1.4" />
    <path d="M96 16 C100 50 90 90 76 132" fill="none" stroke="#6b5836" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M78 132 L70 150" stroke="#2a1d0f" strokeWidth="2.4" strokeLinecap="round" />
    <ellipse cx="62" cy="150" rx="46" ry="12" fill="#000" fillOpacity="0.4" />
    <path d="M22 118 C22 98 40 90 62 90 C84 90 102 98 102 118 L102 146 C102 156 84 162 62 162 C40 162 22 156 22 146 Z" fill="url(#pa-ink-glass)" stroke="#000" strokeWidth="1.2" />
    <ellipse cx="62" cy="90" rx="22" ry="6" fill="url(#pa-ink-brass)" stroke="#4a3613" strokeWidth="1.2" />
    <ellipse cx="62" cy="90" rx="13" ry="3.4" fill="#04040a" />
    <path d="M34 110 C38 104 46 100 54 99" stroke="#fff" strokeOpacity="0.35" strokeWidth="2.4" strokeLinecap="round" fill="none" />
  </svg>
);

export const SealFragmentsArt: React.FC = () => (
  <svg viewBox="0 0 200 120" className="pa-prop-svg" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="pa-wax-purple" cx="0.3" cy="0.3" r="0.9">
        <stop offset="0" stopColor="#8a5ad8" />
        <stop offset="0.5" stopColor="#4a2a86" />
        <stop offset="1" stopColor="#1f0f45" />
      </radialGradient>
    </defs>
    <g transform="translate(18 14) rotate(-14 40 46)">
      <path d="M2 40 C0 14 28 0 54 6 L70 30 L52 46 L62 62 L48 88 C22 94 4 70 2 40 Z" fill="url(#pa-wax-purple)" stroke="#12062c" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M14 40 C14 24 30 14 48 20" fill="none" stroke="#c99f49" strokeOpacity="0.8" strokeWidth="2" />
      <path d="M26 44 L36 34 L44 44 L36 56 Z" fill="#c99f49" fillOpacity="0.75" />
    </g>
    <g transform="translate(104 24) rotate(12 40 46)">
      <path d="M66 30 L62 8 C88 12 98 40 92 62 C86 86 58 96 40 84 L50 64 L36 48 L52 36 Z" fill="url(#pa-wax-purple)" stroke="#12062c" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M62 24 C78 28 84 44 80 58" fill="none" stroke="#c99f49" strokeOpacity="0.8" strokeWidth="2" />
    </g>
    <ellipse cx="100" cy="106" rx="70" ry="6" fill="#000" fillOpacity="0.28" />
  </svg>
);
