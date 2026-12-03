import React from 'react';

/** Gothic pointed-arch opening on a 300x400 grid. */
const ARCH = 'M40 400 V176 C40 104 112 50 150 4 C188 50 260 104 260 176 V400 Z';
const OUTER = 'M14 416 V174 C14 90 96 30 150 -34 C204 30 286 90 286 174 V416 Z';
const GROOVE = 'M27 416 V175 C27 97 104 40 150 -14 C196 40 273 97 273 175 V416';

type GateKind = 'expedition' | 'chronicle' | 'duel';

/** Pointed arch outline scaled around the focal point (150, 250) for the nested rings. */
function ring(scale: number): string {
  const cx = 150;
  const base = 400;
  const w = 110 * scale;
  const top = 250 - 238 * scale;
  const spring = 250 - 70 * scale;
  return `M${cx - w} ${base} V${spring} C${cx - w} ${spring - 60 * scale} ${cx - w * 0.4} ${top + 46 * scale} ${cx} ${top} C${cx + w * 0.4} ${top + 46 * scale} ${cx + w} ${spring - 60 * scale} ${cx + w} ${spring} V${base}`;
}

const ExpeditionScene: React.FC = () => {
  const posts = [0.07, 0.17, 0.31, 0.5, 0.76];
  return (
    <g>
      <rect x="0" y="0" width="300" height="400" fill="url(#pb-exp-sky)" />
      <circle cx="150" cy="188" r="120" fill="url(#pb-exp-sun)" />
      <g fill="#07100f" opacity="0.92">
        <path d="M18 196 L52 128 L86 196 Z" />
        <path d="M70 196 L112 112 L150 196 Z" />
        <path d="M160 196 L202 120 L240 196 Z" />
        <path d="M214 196 L252 138 L296 196 Z" />
      </g>
      <g opacity="0.55">
        <path d="M112 112 L124 196 L100 196 Z" fill="#4be3a0" />
        <path d="M202 120 L214 196 L190 196 Z" fill="#c77dff" />
        <path d="M52 128 L62 196 L40 196 Z" fill="#f0be59" />
      </g>
      <path d="M118 190 L182 190 L300 400 L0 400 Z" fill="url(#pb-exp-road)" />
      <path d="M150 190 L150 400" stroke="#ffe9ad" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="5 14" className="pb-road-line" />
      {posts.map((t, i) => {
        const y = 190 + 210 * t;
        const half = 32 + (y - 190) * 0.52;
        const r = 2.4 + 8 * t;
        return (
          <g key={t}>
            {[-1, 1].map((side) => (
              <g key={side} transform={`translate(${150 + side * (half + 6)} ${y})`}>
                <circle r={r * 3.4} fill="#ffcf72" fillOpacity="0.22" className="pb-lantern-halo" style={{ animationDelay: `${i * 0.35}s` }} />
                <circle r={r} fill="#fff1c4" />
              </g>
            ))}
          </g>
        );
      })}
      <rect x="0" y="176" width="300" height="34" fill="url(#pb-fog)" />
    </g>
  );
};

const ChronicleScene: React.FC = () => (
  <g>
    <rect x="0" y="0" width="300" height="400" fill="url(#pb-chr-bg)" />
    <g stroke="#9cf5d4" strokeOpacity="0.18" strokeWidth="1.2">
      {[-120, -70, -30, 30, 70, 120].map((dx) => (
        <path key={dx} d={`M${150 + dx * 0.25} 262 L${150 + dx * 1.9} 400`} />
      ))}
    </g>
    <g fill="none" strokeLinecap="round" className="pb-rings">
      <path d={ring(1)} stroke="#4be3a0" strokeWidth="5" className="pb-ring r1" />
      <path d={ring(0.7)} stroke="#f0be59" strokeWidth="4.4" className="pb-ring r2" />
      <path d={ring(0.42)} stroke="#c77dff" strokeWidth="4" className="pb-ring r3" />
    </g>
    <circle cx="150" cy="262" r="4" fill="#fff" className="pb-ring-core" />
    <text x="150" y="360" textAnchor="middle" fontFamily="'Cinzel', Georgia, serif" fontWeight="700" fontSize="26" letterSpacing="8" fill="#e5fff4" fillOpacity="0.55">
      III
    </text>
  </g>
);

const DuelScene: React.FC = () => (
  <g>
    <rect x="0" y="0" width="300" height="400" fill="url(#pb-duel-bg)" />
    <path d="M118 0 L182 0 L262 340 L38 340 Z" fill="url(#pb-duel-cone)" className="pb-cone" />
    <g className="pb-figure">
      <circle cx="150" cy="190" r="17" fill="#05030c" />
      <path d="M100 262 C100 222 124 208 150 208 C176 208 200 222 200 262 Z" fill="#05030c" />
      <path d="M100 262 C100 222 124 208 150 208 C176 208 200 222 200 262" fill="none" stroke="#c77dff" strokeOpacity="0.5" strokeWidth="1.6" />
    </g>
    <ellipse cx="150" cy="318" rx="136" ry="52" fill="#04150f" />
    <ellipse cx="150" cy="312" rx="128" ry="46" fill="url(#pb-felt)" stroke="#c99f49" strokeWidth="3" />
    <ellipse cx="150" cy="312" rx="110" ry="36" fill="none" stroke="#c99f49" strokeOpacity="0.35" strokeDasharray="3 6" />
    <g>
      <g transform="translate(96 300) rotate(-14)">
        <rect width="30" height="42" rx="4" fill="#f4ead0" stroke="#a38a5c" />
        <path d="M15 12 L20 21 L15 30 L10 21 Z" fill="#1b2230" />
      </g>
      <g transform="translate(128 304) rotate(-4)">
        <rect width="30" height="42" rx="4" fill="#f4ead0" stroke="#a38a5c" />
        <path d="M15 31 C6 24 8 14 15 18 C22 14 24 24 15 31 Z" fill="#b82532" />
      </g>
      <g transform="translate(168 300) rotate(9)" className="pb-sealed">
        <rect width="30" height="42" rx="4" fill="#3a1f73" stroke="#c99f49" strokeWidth="1.6" />
        <circle cx="15" cy="21" r="7" fill="#c99f49" />
        <circle cx="15" cy="21" r="14" fill="url(#pb-seal-glow)" className="pb-seal-halo" />
      </g>
    </g>
  </g>
);

interface Props {
  kind: GateKind;
  /** Unique suffix so gradient ids never collide when several gates share a document. */
  uid: string;
}

/** One gate: stone arch, interior scene, two translucent veils and a lit inner edge. */
export const GateArt: React.FC<Props> = ({ kind, uid }) => (
  <svg viewBox="-24 -46 348 476" className="pb-gate-svg" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id={`pb-clip-${uid}`}>
        <path d={ARCH} />
      </clipPath>
      <linearGradient id="pb-stone" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#0b0e1c" />
        <stop offset="0.5" stopColor="#242b47" />
        <stop offset="1" stopColor="#0a0c18" />
      </linearGradient>
      <linearGradient id="pb-exp-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0a1b2c" />
        <stop offset="0.35" stopColor="#103a3c" />
        <stop offset="0.5" stopColor="#d49a45" />
        <stop offset="0.52" stopColor="#1a1408" />
      </linearGradient>
      <radialGradient id="pb-exp-sun" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#fff3c4" stopOpacity="0.95" />
        <stop offset="0.4" stopColor="#ffb85a" stopOpacity="0.5" />
        <stop offset="1" stopColor="#ff9a3a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="pb-exp-road" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffd98a" stopOpacity="0.8" />
        <stop offset="0.35" stopColor="#6a5a34" />
        <stop offset="1" stopColor="#0b0b12" />
      </linearGradient>
      <linearGradient id="pb-fog" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#bfe8e0" stopOpacity="0" />
        <stop offset="0.55" stopColor="#bfe8e0" stopOpacity="0.38" />
        <stop offset="1" stopColor="#bfe8e0" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="pb-chr-bg" cx="0.5" cy="0.66" r="0.8">
        <stop offset="0" stopColor="#14423a" />
        <stop offset="0.6" stopColor="#0a1a24" />
        <stop offset="1" stopColor="#04060d" />
      </radialGradient>
      <linearGradient id="pb-duel-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0a0518" />
        <stop offset="1" stopColor="#1a0b34" />
      </linearGradient>
      <linearGradient id="pb-duel-cone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e4c8ff" stopOpacity="0.5" />
        <stop offset="1" stopColor="#c77dff" stopOpacity="0.04" />
      </linearGradient>
      <radialGradient id="pb-felt" cx="0.4" cy="0.35" r="0.8">
        <stop offset="0" stopColor="#1c6a54" />
        <stop offset="1" stopColor="#082a22" />
      </radialGradient>
      <radialGradient id="pb-seal-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#ffe08c" stopOpacity="0.9" />
        <stop offset="1" stopColor="#ffe08c" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`pb-veil-${uid}`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="var(--gate-tone)" stopOpacity="0.5" />
        <stop offset="1" stopColor="var(--gate-tone)" stopOpacity="0.08" />
      </linearGradient>
      <filter id={`pb-blur-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>

    <g clipPath={`url(#pb-clip-${uid})`}>
      <g className="pb-interior">
        {kind === 'expedition' && <ExpeditionScene />}
        {kind === 'chronicle' && <ChronicleScene />}
        {kind === 'duel' && <DuelScene />}
      </g>
      <g className="pb-veils">
        <path className="pb-veil pb-veil-l" d="M30 -30 H150 C142 120 158 280 146 420 H30 Z" fill={`url(#pb-veil-${uid})`} />
        <path className="pb-veil pb-veil-r" d="M270 -30 H150 C158 120 142 280 154 420 H270 Z" fill={`url(#pb-veil-${uid})`} style={{ transform: 'scaleX(1)' }} />
        <g stroke="var(--gate-tone)" strokeOpacity="0.28" strokeWidth="1.2">
          {[60, 88, 116].map((x) => (
            <path key={x} className="pb-fold pb-fold-l" d={`M${x} -30 C${x + 8} 130 ${x - 8} 280 ${x} 420`} fill="none" />
          ))}
          {[184, 212, 240].map((x) => (
            <path key={x} className="pb-fold pb-fold-r" d={`M${x} -30 C${x - 8} 130 ${x + 8} 280 ${x} 420`} fill="none" />
          ))}
        </g>
      </g>
    </g>

    <path d={ARCH} fill="none" stroke="var(--gate-tone)" strokeWidth="14" opacity="var(--gate-glow)" filter={`url(#pb-blur-${uid})`} />
    <path d={`${OUTER} ${ARCH}`} fillRule="evenodd" fill="url(#pb-stone)" />
    <path d={GROOVE} fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="2" />
    <path d={GROOVE} fill="none" stroke="#6c78a8" strokeOpacity="0.18" strokeWidth="1" transform="translate(1.5 1.5)" />
    <path d={ARCH} fill="none" stroke="var(--gate-tone)" strokeWidth="2.6" />
    <path d="M150 -34 L158 -22 L150 -10 L142 -22 Z" fill="var(--gate-tone)" opacity="0.9" />
    <rect x="4" y="400" width="292" height="18" rx="2" fill="url(#pb-stone)" />
    <rect x="4" y="400" width="292" height="2" fill="var(--gate-tone)" opacity="0.6" />
  </svg>
);
