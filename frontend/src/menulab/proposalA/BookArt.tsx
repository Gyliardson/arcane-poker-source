import React from 'react';

/** Closed leather chronicle: cover (top layer) and the page block that appears when it lifts. */
export const BookCoverArt: React.FC = () => (
  <svg viewBox="0 0 340 460" className="pa-book-cover-svg" aria-hidden="true" focusable="false">
    <defs>
      <filter id="pa-leather" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" result="n" />
        <feDiffuseLighting in="n" lightingColor="#9a4a30" surfaceScale="1.6" result="l">
          <feDistantLight azimuth="225" elevation="58" />
        </feDiffuseLighting>
        <feComposite in="l" in2="SourceGraphic" operator="in" />
      </filter>
      <linearGradient id="pa-cover-shade" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6a2c1b" />
        <stop offset="0.55" stopColor="#3c1710" />
        <stop offset="1" stopColor="#210c08" />
      </linearGradient>
      <linearGradient id="pa-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fbe7a6" />
        <stop offset="0.5" stopColor="#c99f49" />
        <stop offset="1" stopColor="#8a6424" />
      </linearGradient>
      <linearGradient id="pa-rib-e" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2f9c74" />
        <stop offset="1" stopColor="#14543e" />
      </linearGradient>
      <linearGradient id="pa-rib-a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e1a33c" />
        <stop offset="1" stopColor="#8a5a14" />
      </linearGradient>
      <linearGradient id="pa-rib-m" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#9a64e0" />
        <stop offset="1" stopColor="#4e2a92" />
      </linearGradient>
    </defs>

    <g className="pa-ribbons">
      <path className="pa-rib r1" d="M118 430 L118 466 L128 458 L138 466 L138 430 Z" fill="url(#pa-rib-e)" />
      <path className="pa-rib r2" d="M160 430 L160 472 L170 464 L180 472 L180 430 Z" fill="url(#pa-rib-a)" />
      <path className="pa-rib r3" d="M202 430 L202 464 L212 456 L222 464 L222 430 Z" fill="url(#pa-rib-m)" />
    </g>

    <rect x="2" y="2" width="326" height="446" rx="10" fill="url(#pa-cover-shade)" />
    <rect x="2" y="2" width="326" height="446" rx="10" fill="#fff" filter="url(#pa-leather)" opacity="0.5" style={{ mixBlendMode: 'overlay' }} />
    <rect x="2" y="2" width="326" height="446" rx="10" fill="none" stroke="#12060a" strokeOpacity="0.7" strokeWidth="2.5" />

    <rect x="2" y="2" width="44" height="446" rx="10" fill="#1a0a06" fillOpacity="0.55" />
    {[96, 168, 240, 312].map((y) => (
      <g key={y}>
        <path d={`M2 ${y} H46`} stroke="url(#pa-gold)" strokeWidth="3.5" />
        <path d={`M2 ${y + 4} H46`} stroke="#12060a" strokeOpacity="0.6" strokeWidth="1.2" />
      </g>
    ))}

    <rect x="62" y="22" width="248" height="406" rx="4" fill="none" stroke="url(#pa-gold)" strokeWidth="2" />
    <rect x="70" y="30" width="232" height="390" rx="2" fill="none" stroke="url(#pa-gold)" strokeWidth="0.9" strokeOpacity="0.8" />
    {[
      [62, 22],
      [310, 22],
      [62, 428],
      [310, 428],
    ].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="5" fill="url(#pa-gold)" />
    ))}

    <g transform="translate(186 188)" fill="none" stroke="url(#pa-gold)" strokeLinejoin="round">
      <circle r="74" strokeWidth="2.2" />
      <circle r="62" strokeWidth="0.9" strokeDasharray="2 5" />
      <circle r="44" strokeWidth="1.6" />
      <path d="M0 -92 L9 -12 L92 0 L9 12 L0 92 L-9 12 L-92 0 L-9 -12 Z" strokeWidth="1.8" fill="#c99f49" fillOpacity="0.18" />
      <path d="M0 -58 L5 -5 L58 0 L5 5 L0 58 L-5 5 L-58 0 L-5 -5 Z" transform="rotate(45)" strokeWidth="1.2" />
      <circle cx="0" cy="-74" r="7.5" fill="#2f9c74" stroke="url(#pa-gold)" strokeWidth="1.6" />
      <circle cx="64" cy="37" r="7.5" fill="#e1a33c" stroke="url(#pa-gold)" strokeWidth="1.6" />
      <circle cx="-64" cy="37" r="7.5" fill="#9a64e0" stroke="url(#pa-gold)" strokeWidth="1.6" />
    </g>

    <text
      x="186"
      y="334"
      textAnchor="middle"
      fontFamily="'IM Fell English SC', Georgia, serif"
      fontSize="31"
      letterSpacing="3"
      fill="url(#pa-gold)"
      stroke="#12060a"
      strokeOpacity="0.5"
      strokeWidth="0.6"
    >
      Crônicas
    </text>
    <path d="M118 350 H254" stroke="url(#pa-gold)" strokeWidth="1.2" />
    <path d="M178 350 L186 358 L194 350" fill="none" stroke="url(#pa-gold)" strokeWidth="1.2" />

    <g transform="translate(262 0)">
      <rect x="0" y="198" width="76" height="30" rx="3" fill="#1c0b07" stroke="#0d0504" strokeWidth="1.5" />
      <rect x="-6" y="190" width="36" height="46" rx="5" fill="url(#pa-gold)" stroke="#4a3613" strokeWidth="1.6" />
      <circle cx="12" cy="213" r="5.5" fill="#3a2508" />
      <rect x="10.2" y="213" width="3.6" height="11" rx="1.5" fill="#3a2508" />
    </g>
  </svg>
);

export const BookPagesArt: React.FC = () => (
  <svg viewBox="0 0 340 460" className="pa-book-pages-svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="pa-pages" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#a8935f" />
        <stop offset="0.12" stopColor="#e7d8ae" />
        <stop offset="1" stopColor="#d3bf8c" />
      </linearGradient>
    </defs>
    <rect x="10" y="8" width="326" height="446" rx="8" fill="#241008" />
    <rect x="4" y="4" width="326" height="446" rx="8" fill="url(#pa-pages)" />
    <g stroke="#3a2812" strokeOpacity="0.4" strokeWidth="1.2" fill="none" strokeLinecap="round">
      {Array.from({ length: 15 }, (_, i) => (
        <path key={i} d={`M64 ${86 + i * 21} H${250 - ((i * 37) % 46)}`} />
      ))}
    </g>
    <g fontFamily="'IM Fell English', Georgia, serif" fontStyle="italic" fill="#3a2812" fillOpacity="0.62" fontSize="30">
      <text x="64" y="64">Ato I</text>
    </g>
    <g>
      <circle cx="268" cy="62" r="8" fill="#2f9c74" fillOpacity="0.8" />
      <circle cx="292" cy="62" r="8" fill="#e1a33c" fillOpacity="0.8" />
      <circle cx="316" cy="62" r="8" fill="#9a64e0" fillOpacity="0.8" />
    </g>
  </svg>
);
