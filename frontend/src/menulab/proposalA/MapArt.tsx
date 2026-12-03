import React from 'react';

/** Catmull-Rom spline through points, emitted as a cubic Bezier SVG path. */
function smoothPath(pts: ReadonlyArray<readonly [number, number]>): string {
  if (pts.length < 2) return '';
  const p = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const ROUTE: ReadonlyArray<readonly [number, number]> = [
  [96, 360],
  [166, 314],
  [238, 346],
  [302, 336],
  [352, 270],
  [406, 302],
  [470, 252],
  [522, 228],
  [578, 168],
];
const PIN = ROUTE[1];
const BOSS = ROUTE[ROUTE.length - 1];

const PAPER =
  'M14 24 L96 14 L214 22 L330 11 L452 21 L548 13 L644 26 L636 118 L651 246 L641 372 L650 468 L544 479 L424 471 L304 483 L184 473 L62 483 L14 468 L24 358 L9 238 L21 122 Z';

const ISLAND_A =
  'M52 338 C62 298 104 276 148 286 C190 296 214 330 202 372 C190 412 142 430 98 418 C66 408 48 376 52 338 Z';
const ISLAND_B =
  'M246 304 C256 252 310 222 362 238 C414 254 436 296 420 342 C404 388 342 402 294 386 C256 374 240 340 246 304 Z';
const ISLAND_C =
  'M462 214 C472 160 526 126 580 138 C624 148 646 190 630 238 C614 280 556 296 512 284 C474 274 456 248 462 214 Z';

const Peaks: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <path
    d={`M${x} ${y} l${7 * s} ${-14 * s} l${6 * s} ${9 * s} l${5 * s} ${-12 * s} l${8 * s} ${17 * s}`}
    fill="none"
    stroke="#3a2812"
    strokeWidth="1.4"
    strokeLinejoin="round"
    strokeLinecap="round"
  />
);

/** Hand-inked expedition map. Pure decoration: all meaning is carried by the label tag. */
export const MapArt: React.FC = () => (
  <svg viewBox="0 0 660 490" className="pa-map-svg" aria-hidden="true" focusable="false">
    <defs>
      <filter id="pa-rough" x="-4%" y="-4%" width="108%" height="108%">
        <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="3" seed="4" result="t" />
        <feDisplacementMap in="SourceGraphic" in2="t" scale="10" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="pa-fibre" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85 0.45" numOctaves="3" seed="11" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.32  0 0 0 0 0.21  0 0 0 0 0.09  0 0 0 0.55 -0.14" />
      </filter>
      <radialGradient id="pa-parch" cx="0.5" cy="0.46" r="0.78">
        <stop offset="0" stopColor="#f7e4a6" />
        <stop offset="0.6" stopColor="#e4c277" />
        <stop offset="1" stopColor="#9a6a24" />
      </radialGradient>
      <radialGradient id="pa-wash-e" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#1f9a6c" stopOpacity="0.62" />
        <stop offset="1" stopColor="#2f8f6a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="pa-wash-a" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#e0901c" stopOpacity="0.62" />
        <stop offset="1" stopColor="#c8892c" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="pa-wash-m" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#8a4fd6" stopOpacity="0.55" />
        <stop offset="1" stopColor="#7a4bc2" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="pa-pin-head" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#ff8a73" />
        <stop offset="0.5" stopColor="#b3281f" />
        <stop offset="1" stopColor="#5a0f0c" />
      </radialGradient>
      <clipPath id="pa-paper-clip">
        <path d={PAPER} />
      </clipPath>
    </defs>

    <g filter="url(#pa-rough)">
      <g clipPath="url(#pa-paper-clip)">
        <rect width="660" height="490" fill="url(#pa-parch)" />
        <ellipse cx="130" cy="330" rx="170" ry="150" fill="url(#pa-wash-e)" />
        <ellipse cx="335" cy="300" rx="170" ry="150" fill="url(#pa-wash-a)" />
        <ellipse cx="540" cy="210" rx="170" ry="150" fill="url(#pa-wash-m)" />
        <ellipse cx="210" cy="120" rx="70" ry="38" fill="#6b4318" fillOpacity="0.05" />
        <ellipse cx="470" cy="400" rx="90" ry="44" fill="#6b4318" fillOpacity="0.06" />
        <ellipse cx="560" cy="60" rx="56" ry="30" fill="#6b4318" fillOpacity="0.05" />
        <rect width="660" height="490" filter="url(#pa-fibre)" />
        <path d={PAPER} fill="none" stroke="#4a2f12" strokeOpacity="0.5" strokeWidth="9" />
      </g>
    </g>

    <g stroke="#3a2812" fill="none" strokeLinejoin="round" strokeLinecap="round">
      {[ISLAND_A, ISLAND_B, ISLAND_C].map((d, i) => (
        <g key={i}>
          <path d={d} fill="#f8ecc4" fillOpacity="0.55" strokeWidth="1.8" strokeOpacity="0.8" />
          <path d={d} strokeWidth="9" strokeOpacity="0.1" strokeDasharray="2 7" />
        </g>
      ))}
      <Peaks x={84} y={394} />
      <Peaks x={128} y={402} s={0.8} />
      <Peaks x={278} y={372} s={1.1} />
      <Peaks x={380} y={372} s={0.8} />
      <Peaks x={496} y={268} s={0.9} />
      <Peaks x={598} y={262} s={1.1} />
      <path d="M40 120 q18 -14 36 0 t36 0 t36 0" strokeWidth="1.3" strokeOpacity="0.45" />
      <path d="M180 440 q18 -12 36 0 t36 0" strokeWidth="1.3" strokeOpacity="0.45" />
      <path d="M430 410 q18 -12 36 0 t36 0 t36 0" strokeWidth="1.3" strokeOpacity="0.45" />
    </g>

    <g fontFamily="'IM Fell English', Georgia, serif" fontStyle="italic" fill="#3a2812" fillOpacity="0.52">
      <text x="104" y="86" fontSize="40">I</text>
      <text x="320" y="70" fontSize="40">II</text>
      <text x="548" y="80" fontSize="40">III</text>
    </g>

    <g>
      <path className="pa-route" d={smoothPath(ROUTE)} fill="none" stroke="#3a2812" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 9" />
      {ROUTE.slice(0, -1).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5.6" fill={i < 1 ? '#3a2812' : '#ecdcae'} stroke="#3a2812" strokeWidth="1.8" />
      ))}
      <g transform={`translate(${BOSS[0]} ${BOSS[1]})`} stroke="#6a1a14" strokeWidth="2.2" fill="#b3281f" fillOpacity="0.85" strokeLinejoin="round">
        <path d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" />
      </g>
    </g>

    <g transform="translate(588 424)" stroke="#3a2812" strokeOpacity="0.8" fill="none">
      <circle r="34" strokeWidth="1.4" />
      <circle r="26" strokeWidth="0.9" strokeDasharray="2 3" />
      <path d="M0 -46 L6 -8 L44 0 L6 8 L0 46 L-6 8 L-44 0 L-6 -8 Z" fill="#3a2812" fillOpacity="0.55" strokeWidth="1.2" strokeLinejoin="round" />
      <text y="-52" textAnchor="middle" fontFamily="'IM Fell English SC', Georgia, serif" fontSize="15" fill="#3a2812" stroke="none">
        N
      </text>
    </g>

    <g transform={`translate(${PIN[0]} ${PIN[1]})`} className="pa-pin">
      <circle r="17" className="pa-pin-halo" fill="#ff7a5a" fillOpacity="0.28" />
      <ellipse cx="5" cy="9" rx="9" ry="3.4" fill="#2a1608" fillOpacity="0.5" />
      <g className="pa-pin-body">
        <path d="M0 0 L0 -14" stroke="#7a5a1e" strokeWidth="2" />
        <circle cy="-16" r="8" fill="url(#pa-pin-head)" stroke="#3b0a07" strokeWidth="1.2" />
        <circle cx="-2.6" cy="-19" r="2.2" fill="#ffd8cc" fillOpacity="0.85" />
      </g>
    </g>
  </svg>
);
