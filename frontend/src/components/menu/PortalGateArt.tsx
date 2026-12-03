import React from 'react';

/** Gothic pointed-arch opening and carved architectural stone moldings (300x400 core grid). */
const ARCH = 'M40 400 V176 C40 104 112 50 150 4 C188 50 260 104 260 176 V400 Z';
const OUTER = 'M12 418 V174 C12 88 95 28 150 -38 C205 28 288 88 288 174 V418 Z';
const GROOVE_OUTER = 'M25 416 V175 C25 96 103 39 150 -16 C197 39 275 96 275 175 V416';
const GROOVE_INNER = 'M33 408 V176 C33 100 108 45 150 -4 C192 45 267 100 267 176 V408';

export type PortalKind = 'expedition' | 'chronicle' | 'duel';

function nestedArch(scale: number): string {
  const cx = 150;
  const base = 400;
  const w = 110 * scale;
  const top = 250 - 238 * scale;
  const spring = 250 - 70 * scale;
  return `M${cx - w} ${base} V${spring} C${cx - w} ${spring - 60 * scale} ${cx - w * 0.4} ${top + 46 * scale} ${cx} ${top} C${cx + w * 0.4} ${top + 46 * scale} ${cx + w} ${spring - 60 * scale} ${cx + w} ${spring} V${base}`;
}

const ExpeditionWorld: React.FC = () => {
  const posts = [0.09, 0.2, 0.35, 0.54, 0.78];
  return (
    <g>
      <rect x="0" y="0" width="300" height="400" fill="url(#pm-exp-sky)" />
      {/* Distant celestial star points */}
      <g fill="#fff4d2" opacity="0.55">
        <circle cx="84" cy="72" r="1.3" />
        <circle cx="212" cy="64" r="1.1" />
        <circle cx="150" cy="48" r="1.6" />
        <circle cx="118" cy="96" r="1" />
        <circle cx="188" cy="98" r="1.2" />
      </g>
      {/* Horizon sanctuary dawn */}
      <circle cx="150" cy="186" r="126" fill="url(#pm-exp-sun)" />
      {/* Far mountain ridge */}
      <path d="M0 198 L44 152 L82 184 L126 136 L150 166 L176 138 L216 178 L256 150 L300 198 Z" fill="#0d1e22" opacity="0.72" />
      {/* Foreground crystalline domain peaks (Emerald, Amber, Amethyst silhouettes) */}
      <g fill="#07100f" opacity="0.95">
        <path d="M16 198 L54 126 L90 198 Z" />
        <path d="M68 198 L112 110 L150 198 Z" />
        <path d="M158 198 L202 118 L242 198 Z" />
        <path d="M214 198 L254 136 L296 198 Z" />
      </g>
      <g opacity="0.62">
        <path d="M112 110 L125 198 L99 198 Z" fill="#4be3a0" />
        <path d="M202 118 L215 198 L189 198 Z" fill="#c77dff" />
        <path d="M54 126 L65 198 L42 198 Z" fill="#f0be59" />
      </g>
      {/* Distant Veil Obelisk at vanishing point */}
      <path d="M146 194 L150 154 L154 194 Z" fill="#fff3c4" opacity="0.72" />
      {/* Illuminated pilgrimage road */}
      <path d="M120 192 L180 192 L300 400 L0 400 Z" fill="url(#pm-exp-road)" />
      <path d="M150 192 L150 400" stroke="#ffe9ad" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="5 14" className="pm-road-line" />
      {/* Perspective lantern beacons */}
      {posts.map((t, i) => {
        const y = 192 + 206 * t;
        const half = 30 + (y - 192) * 0.53;
        const r = 2.2 + 7.5 * t;
        return (
          <g key={t}>
            {[-1, 1].map((side) => (
              <g key={side} transform={`translate(${150 + side * (half + 5)} ${y})`}>
                <circle
                  r={r * 3.6}
                  fill="#ffcf72"
                  fillOpacity="0.24"
                  className="pm-lantern-halo"
                  style={{ animationDelay: `${i * 0.35}s` }}
                />
                <circle r={r} fill="#fff4cf" />
              </g>
            ))}
          </g>
        );
      })}
      {/* Soft drifting horizon mist */}
      <rect x="0" y="172" width="300" height="44" fill="url(#pm-fog)" className="pm-mist" />
    </g>
  );
};

const ChronicleWorld: React.FC = () => (
  <g>
    <rect x="0" y="0" width="300" height="400" fill="url(#pm-chr-bg)" />
    {/* Perspective nave floor rays */}
    <g stroke="#9cf5d4" strokeOpacity="0.2" strokeWidth="1.2">
      {[-125, -75, -32, 32, 75, 125].map((dx) => (
        <path key={dx} d={`M${150 + dx * 0.24} 262 L${150 + dx * 1.9} 400`} />
      ))}
    </g>
    {/* Subtle vaulted ceiling glow */}
    <ellipse cx="150" cy="190" rx="108" ry="132" fill="url(#pm-chr-glow)" />
    {/* Three nested sacred domain seals (Act I Emerald, Act II Amber, Act III Amethyst) */}
    <g fill="none" strokeLinecap="round" className="pm-rings">
      <path d={nestedArch(1)} stroke="#4be3a0" strokeWidth="5.2" className="pm-ring r1" />
      <path d={nestedArch(0.71)} stroke="#f0be59" strokeWidth="4.4" className="pm-ring r2" />
      <path d={nestedArch(0.44)} stroke="#c77dff" strokeWidth="3.8" className="pm-ring r3" />
    </g>
    {/* Central convergence star */}
    <g transform="translate(150 258)">
      <circle r="14" fill="#7ee3ff" fillOpacity="0.18" className="pm-lantern-halo" />
      <path d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3 Z" fill="#f7fffb" />
    </g>
    <text
      x="150"
      y="362"
      textAnchor="middle"
      fontFamily="'Cinzel', Georgia, serif"
      fontWeight="700"
      fontSize="24"
      letterSpacing="9"
      fill="#e5fff4"
      fillOpacity="0.62"
    >
      III
    </text>
  </g>
);

const DuelWorld: React.FC = () => (
  <g>
    <rect x="0" y="0" width="300" height="400" fill="url(#pm-duel-bg)" />
    {/* Overhead chandelier beam */}
    <path d="M114 0 L186 0 L268 345 L32 345 Z" fill="url(#pm-duel-cone)" className="pm-cone" />
    {/* Enigmatic rival silhouette across the duel table */}
    <g className="pm-figure">
      <ellipse cx="150" cy="196" rx="34" ry="38" fill="#6b34b8" fillOpacity="0.18" />
      <circle cx="150" cy="188" r="17" fill="#06040e" stroke="#c77dff" strokeOpacity="0.38" strokeWidth="1.2" />
      <path
        d="M98 264 C98 222 122 207 150 207 C178 207 202 222 202 264 Z"
        fill="#06040e"
      />
      <path
        d="M98 264 C98 222 122 207 150 207 C178 207 202 222 202 264"
        fill="none"
        stroke="#d5a6ff"
        strokeOpacity="0.54"
        strokeWidth="1.6"
      />
    </g>
    {/* Emerald felt duel table with burnished brass rim */}
    <ellipse cx="150" cy="322" rx="138" ry="54" fill="#04150f" />
    <ellipse cx="150" cy="314" rx="128" ry="46" fill="url(#pm-felt)" stroke="#c99f49" strokeWidth="3.2" />
    <ellipse cx="150" cy="314" rx="112" ry="36" fill="none" stroke="#f0cf7b" strokeOpacity="0.34" strokeDasharray="3 6" />
    {/* Signature 2 Open + 1 Sealed Card */}
    <g>
      <g transform="translate(94 298) rotate(-13)">
        <rect width="31" height="44" rx="4" fill="#f7f0df" stroke="#a38a5c" strokeWidth="1.2" />
        <path d="M15.5 11 L21 22 L15.5 33 L10 22 Z" fill="#1b2230" />
      </g>
      <g transform="translate(128 302) rotate(-3)">
        <rect width="31" height="44" rx="4" fill="#f7f0df" stroke="#a38a5c" strokeWidth="1.2" />
        <path d="M15.5 32 C6.5 24.5 8.5 14 15.5 18.5 C22.5 14 24.5 24.5 15.5 32 Z" fill="#b82532" />
      </g>
      <g transform="translate(169 298) rotate(9)" className="pm-sealed">
        <rect width="31" height="44" rx="4" fill="#3a1f73" stroke="#f0cf7b" strokeWidth="1.7" />
        <circle cx="15.5" cy="22" r="7.5" fill="#c99f49" />
        <circle cx="15.5" cy="22" r="15" fill="url(#pm-seal-glow)" className="pm-seal-halo" />
      </g>
    </g>
  </g>
);

interface Props {
  kind: PortalKind;
  uid: string;
}

/** Architectural Gothic portal with interior world, parting translucent veils, and carved stone surround. */
export const PortalGateArt: React.FC<Props> = ({ kind, uid }) => (
  <svg viewBox="-24 -48 348 480" className="pm-gate-svg" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id={`pm-clip-${uid}`}>
        <path d={ARCH} />
      </clipPath>
      <linearGradient id={`pm-stone-${uid}`} x1="0" y1="0" x2="1" y2="0.2">
        <stop offset="0" stopColor="#0a0d19" />
        <stop offset="0.45" stopColor="#262f4d" />
        <stop offset="0.58" stopColor="#1b223b" />
        <stop offset="1" stopColor="#090c17" />
      </linearGradient>
      <linearGradient id="pm-exp-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#091829" />
        <stop offset="0.34" stopColor="#113c3e" />
        <stop offset="0.49" stopColor="#d89e46" />
        <stop offset="0.52" stopColor="#1a1408" />
      </linearGradient>
      <radialGradient id="pm-exp-sun" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#fff6d2" stopOpacity="0.96" />
        <stop offset="0.38" stopColor="#ffc062" stopOpacity="0.52" />
        <stop offset="1" stopColor="#ff9a3a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="pm-exp-road" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe19a" stopOpacity="0.84" />
        <stop offset="0.36" stopColor="#6c5a34" />
        <stop offset="1" stopColor="#0b0b12" />
      </linearGradient>
      <linearGradient id="pm-fog" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#c8eee6" stopOpacity="0" />
        <stop offset="0.52" stopColor="#c8eee6" stopOpacity="0.34" />
        <stop offset="1" stopColor="#c8eee6" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="pm-chr-bg" cx="0.5" cy="0.66" r="0.82">
        <stop offset="0" stopColor="#16493f" />
        <stop offset="0.58" stopColor="#0a1c27" />
        <stop offset="1" stopColor="#04070e" />
      </radialGradient>
      <radialGradient id="pm-chr-glow" cx="0.5" cy="0.6" r="0.55">
        <stop offset="0" stopColor="#4be3a0" stopOpacity="0.24" />
        <stop offset="1" stopColor="#4be3a0" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="pm-duel-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0a0518" />
        <stop offset="1" stopColor="#1d0d3b" />
      </linearGradient>
      <linearGradient id="pm-duel-cone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e8ceff" stopOpacity="0.52" />
        <stop offset="1" stopColor="#c77dff" stopOpacity="0.04" />
      </linearGradient>
      <radialGradient id="pm-felt" cx="0.4" cy="0.34" r="0.8">
        <stop offset="0" stopColor="#1e725a" />
        <stop offset="1" stopColor="#082a22" />
      </radialGradient>
      <radialGradient id="pm-seal-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#ffe496" stopOpacity="0.92" />
        <stop offset="1" stopColor="#ffe496" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`pm-veil-l-${uid}`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="var(--gate-tone)" stopOpacity="0.44" />
        <stop offset="1" stopColor="var(--gate-tone)" stopOpacity="0.06" />
      </linearGradient>
      <linearGradient id={`pm-veil-r-${uid}`} x1="1" y1="0" x2="0" y2="0">
        <stop offset="0" stopColor="var(--gate-tone)" stopOpacity="0.44" />
        <stop offset="1" stopColor="var(--gate-tone)" stopOpacity="0.06" />
      </linearGradient>
      <filter id={`pm-blur-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="7.5" />
      </filter>
    </defs>

    <g clipPath={`url(#pm-clip-${uid})`}>
      <g className="pm-interior">
        {kind === 'expedition' && <ExpeditionWorld />}
        {kind === 'chronicle' && <ChronicleWorld />}
        {kind === 'duel' && <DuelWorld />}
      </g>

      {/* Delicate translucent veil curtains that part on hover/focus (kept legible even without hover) */}
      <g className="pm-veils">
        <path className="pm-veil pm-veil-l" d="M30 -30 H150 C142 120 158 280 146 420 H30 Z" fill={`url(#pm-veil-l-${uid})`} />
        <path className="pm-veil pm-veil-r" d="M270 -30 H150 C158 120 142 280 154 420 H270 Z" fill={`url(#pm-veil-r-${uid})`} />
        <g stroke="var(--gate-tone)" strokeOpacity="0.24" strokeWidth="1.15">
          {[62, 92, 120].map((x) => (
            <path key={x} className="pm-fold pm-fold-l" d={`M${x} -30 C${x + 8} 130 ${x - 8} 280 ${x} 420`} fill="none" />
          ))}
          {[180, 208, 238].map((x) => (
            <path key={x} className="pm-fold pm-fold-r" d={`M${x} -30 C${x - 8} 130 ${x + 8} 280 ${x} 420`} fill="none" />
          ))}
        </g>
      </g>
    </g>

    {/* Architectural ambient rim glow */}
    <path d={ARCH} fill="none" stroke="var(--gate-tone)" strokeWidth="14" opacity="var(--gate-glow)" filter={`url(#pm-blur-${uid})`} />
    {/* Carved stone Gothic surround */}
    <path d={`${OUTER} ${ARCH}`} fillRule="evenodd" fill={`url(#pm-stone-${uid})`} />
    <path d={GROOVE_OUTER} fill="none" stroke="#000" strokeOpacity="0.58" strokeWidth="2" />
    <path d={GROOVE_OUTER} fill="none" stroke="#8596cc" strokeOpacity="0.18" strokeWidth="1" transform="translate(1.5 1.5)" />
    <path d={GROOVE_INNER} fill="none" stroke="var(--gate-tone)" strokeOpacity="0.26" strokeWidth="1" />
    <path d={ARCH} fill="none" stroke="var(--gate-tone)" strokeWidth="2.6" />
    {/* Carved keystone diamond and side masonry ticks */}
    <path d="M150 -36 L159 -22 L150 -8 L141 -22 Z" fill="var(--gate-tone)" opacity="0.94" />
    <path d="M150 -30 L154 -22 L150 -14 L146 -22 Z" fill="#fff8e0" opacity="0.7" />
    <path d="M18 176 H38 M262 176 H282 M18 288 H38 M262 288 H282" stroke="#000" strokeOpacity="0.45" strokeWidth="1.6" />
    {/* Stepped stone plinth with luminous threshold trim */}
    <rect x="2" y="400" width="296" height="19" rx="2" fill={`url(#pm-stone-${uid})`} />
    <rect x="8" y="400" width="284" height="2.2" fill="var(--gate-tone)" opacity="0.72" />
    <rect x="-4" y="416" width="308" height="6" rx="1.5" fill="#080b14" opacity="0.9" />
  </svg>
);
