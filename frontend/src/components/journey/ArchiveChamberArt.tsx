// Vector art transferred from the approved narrative chambers handoff (5a8f1f4).
import { Fragment } from 'react';
import type { DomainVisualTheme } from './ChamberScenography';

export type ArchiveMotif = 'oracle' | 'scales' | 'mirror' | 'seals';

interface DomainPalette {
  primary: string;
  bright: string;
  deep: string;
}

const DOMAIN_PALETTES: Record<DomainVisualTheme, DomainPalette> = {
  emerald: { primary: '#4be3a0', bright: '#b4ffe0', deep: '#0e352a' },
  amber: { primary: '#f0be59', bright: '#ffebb3', deep: '#3b240c' },
  amethyst: { primary: '#c77dff', bright: '#efd8ff', deep: '#291246' },
};

interface BookSpec {
  offset: number;
  w: number;
  h: number;
  fill: string;
  hi: string;
  band: string;
  tilt?: number;
  scroll?: boolean;
  stacked?: boolean;
}

const LEFT_SHELVES: ReadonlyArray<{ y: number; books: readonly BookSpec[] }> = [
  {
    y: 102,
    books: [
      { offset: 6, w: 9, h: 25, fill: '#5b1e28', hi: '#82313e', band: '#d6af58' },
      { offset: 16, w: 11, h: 29, fill: '#194337', hi: '#2a6453', band: '#e6c574' },
      { offset: 28, w: 7, h: 21, fill: '#3d2354', hi: '#5a3878', band: '#c99f49' },
      { offset: 36, w: 10, h: 27, fill: '#6b441b', hi: '#8f5e2a', band: '#f1d484' },
      { offset: 48, w: 9, h: 23, fill: '#222d4a', hi: '#374870', band: '#c99f49', tilt: 8 },
      { offset: 61, w: 15, h: 12, fill: '#d8c294', hi: '#f2e3bf', band: '#9b2434', scroll: true },
    ],
  },
  {
    y: 137,
    books: [
      { offset: 6, w: 10, h: 28, fill: '#20364c', hi: '#335270', band: '#e4c16f' },
      { offset: 17, w: 8, h: 22, fill: '#5d2129', hi: '#863540', band: '#c99f49' },
      { offset: 26, w: 10, h: 26, fill: '#52291c', hi: '#78402e', band: '#d9b466' },
      { offset: 38, w: 17, h: 14, fill: '#4e1f27', hi: '#73313d', band: '#e2be6c', stacked: true },
      { offset: 57, w: 9, h: 24, fill: '#1a4538', hi: '#2c6855', band: '#e6c574' },
      { offset: 67, w: 9, h: 20, fill: '#432559', hi: '#643b82', band: '#c99f49', tilt: -7 },
    ],
  },
  {
    y: 172,
    books: [
      { offset: 6, w: 15, h: 12, fill: '#dec99b', hi: '#f5e8c7', band: '#b5842c', scroll: true },
      { offset: 23, w: 10, h: 27, fill: '#633f1a', hi: '#8a5b29', band: '#f0cf7b' },
      { offset: 34, w: 8, h: 23, fill: '#232e4d', hi: '#394a75', band: '#c99f49' },
      { offset: 43, w: 11, h: 29, fill: '#5a1d26', hi: '#822f3c', band: '#ebd083' },
      { offset: 55, w: 9, h: 22, fill: '#1b473a', hi: '#2d6c59', band: '#d6af58' },
      { offset: 65, w: 11, h: 25, fill: '#3c244f', hi: '#5b3975', band: '#c99f49' },
    ],
  },
  {
    y: 207,
    books: [
      { offset: 6, w: 10, h: 26, fill: '#4f281c', hi: '#753f2e', band: '#d9b466' },
      { offset: 17, w: 10, h: 29, fill: '#183f34', hi: '#286050', band: '#e8c878' },
      { offset: 29, w: 9, h: 21, fill: '#5c212b', hi: '#843442', band: '#c99f49', tilt: 8 },
      { offset: 42, w: 10, h: 27, fill: '#243150', hi: '#3a4e7a', band: '#e0bc6a' },
      { offset: 53, w: 10, h: 24, fill: '#64411b', hi: '#8a5d2c', band: '#c99f49' },
      { offset: 64, w: 12, h: 19, fill: '#482454', hi: '#69387a', band: '#d9b466' },
    ],
  },
];

const RIGHT_SHELVES: ReadonlyArray<{ y: number; books: readonly BookSpec[] }> = [
  {
    y: 102,
    books: [
      { offset: 6, w: 15, h: 12, fill: '#dcc799', hi: '#f5e7c4', band: '#9b2434', scroll: true },
      { offset: 24, w: 9, h: 27, fill: '#22364d', hi: '#375475', band: '#e4c16f' },
      { offset: 34, w: 10, h: 24, fill: '#5e202a', hi: '#85323f', band: '#c99f49' },
      { offset: 45, w: 9, h: 28, fill: '#1b473a', hi: '#2d6b58', band: '#f0cf7b' },
      { offset: 55, w: 10, h: 21, fill: '#63401c', hi: '#895b2c', band: '#c99f49', tilt: -8 },
      { offset: 67, w: 9, h: 25, fill: '#3b2350', hi: '#5b3978', band: '#d9b466' },
    ],
  },
  {
    y: 137,
    books: [
      { offset: 6, w: 9, h: 25, fill: '#5a1e28', hi: '#82313e', band: '#e6c574' },
      { offset: 16, w: 11, h: 29, fill: '#194438', hi: '#2a6654', band: '#d9b466' },
      { offset: 28, w: 9, h: 22, fill: '#4e271c', hi: '#743e2d', band: '#c99f49' },
      { offset: 39, w: 17, h: 14, fill: '#21334a', hi: '#345073', band: '#e4c16f', stacked: true },
      { offset: 58, w: 8, h: 26, fill: '#66411b', hi: '#8c5c2a', band: '#f1d484' },
      { offset: 67, w: 9, h: 21, fill: '#3f2454', hi: '#603a7d', band: '#c99f49' },
    ],
  },
  {
    y: 172,
    books: [
      { offset: 6, w: 10, h: 28, fill: '#643f1a', hi: '#8c5c2a', band: '#f0cf7b' },
      { offset: 17, w: 8, h: 23, fill: '#232e4d', hi: '#394a75', band: '#c99f49', tilt: 7 },
      { offset: 28, w: 10, h: 26, fill: '#5b1e27', hi: '#84313d', band: '#e6c574' },
      { offset: 39, w: 10, h: 24, fill: '#194538', hi: '#2b6a57', band: '#d9b466' },
      { offset: 50, w: 9, h: 27, fill: '#412357', hi: '#633882', band: '#e0bc6a' },
      { offset: 61, w: 15, h: 12, fill: '#dec99b', hi: '#f5e8c7', band: '#b5842c', scroll: true },
    ],
  },
  {
    y: 207,
    books: [
      { offset: 6, w: 9, h: 25, fill: '#20334a', hi: '#345073', band: '#d9b466' },
      { offset: 16, w: 11, h: 28, fill: '#5c2029', hi: '#85323f', band: '#ebd083' },
      { offset: 28, w: 9, h: 22, fill: '#1a473a', hi: '#2c6b58', band: '#c99f49' },
      { offset: 38, w: 10, h: 26, fill: '#51291c', hi: '#78402e', band: '#e0bc6a' },
      { offset: 49, w: 9, h: 20, fill: '#3d2252', hi: '#5e387c', band: '#c99f49', tilt: -8 },
      { offset: 61, w: 15, h: 24, fill: '#65411c', hi: '#8d5e2d', band: '#f0cf7b' },
    ],
  },
];

function renderBook(b: BookSpec, baseX: number, shelfY: number) {
  const x = baseX + b.offset;
  if (b.scroll) {
    const sy = shelfY - 12;
    return (
      <>
        <g>
          <rect x={x} y={sy + 5} width={b.w} height="6" rx="3" fill={b.fill} stroke="#7e5b24" strokeWidth="0.6" />
          <ellipse cx={x + 1.4} cy={sy + 8} rx="1.4" ry="2.8" fill="#ab8d58" stroke="#634519" strokeWidth="0.45" />
          <rect x={x + b.w * 0.44} y={sy + 4.8} width="2.2" height="6.4" fill={b.band} />
          <rect x={x + 1.5} y={sy} width={b.w - 3} height="5.5" rx="2.5" fill={b.hi} stroke="#87632a" strokeWidth="0.55" />
          <rect x={x + b.w * 0.48} y={sy - 0.2} width="2" height="5.9" fill={b.band} />
        </g>
      </>
    );
  }

  if (b.stacked) {
    const sy = shelfY - 14;
    return (
      <>
        <g>
          <rect x={x} y={sy + 7} width={b.w} height="6.5" rx="1" fill={b.fill} stroke="#20120a" strokeWidth="0.5" />
          <rect x={x + 1} y={sy + 8} width={b.w - 2} height="1.2" fill={b.hi} opacity="0.55" />
          <line x1={x + 3} y1={sy + 10.5} x2={x + b.w - 3} y2={sy + 10.5} stroke={b.band} strokeWidth="0.7" opacity="0.85" />
          <rect x={x + 1.5} y={sy + 1} width={b.w - 3} height="5.8" rx="1" fill="#1b4639" stroke="#180f09" strokeWidth="0.5" />
          <rect x={x + 2.5} y={sy + 2} width={b.w - 5} height="1.1" fill="#327562" opacity="0.55" />
          <line x1={x + 4} y1={sy + 4.2} x2={x + b.w - 4} y2={sy + 4.2} stroke="#f0cf7b" strokeWidth="0.65" opacity="0.82" />
        </g>
      </>
    );
  }

  const top = shelfY - b.h;
  const cx = x + b.w / 2;
  const transform = b.tilt ? `rotate(${b.tilt} ${cx} ${shelfY})` : undefined;
  const band1 = top + Math.round(b.h * 0.22);
  const band2 = top + Math.round(b.h * 0.74);
  const emblemY = top + Math.round(b.h * 0.48);

  return (
    <>
      <g transform={transform}>
        <rect x={x} y={top} width={b.w} height={b.h} rx="1.1" fill={b.fill} stroke="#120a07" strokeWidth="0.55" />
        <rect x={x + 0.9} y={top + 0.8} width={Math.max(1.5, b.w * 0.24)} height={b.h - 1.6} fill={b.hi} opacity="0.5" />
        <rect x={x + b.w - 1.4} y={top + 0.8} width="1.1" height={b.h - 1.6} fill="#080504" opacity="0.45" />
        <line x1={x + 1} y1={band1} x2={x + b.w - 1} y2={band1} stroke={b.band} strokeWidth="0.85" opacity="0.88" />
        <line x1={x + 1} y1={band2} x2={x + b.w - 1} y2={band2} stroke={b.band} strokeWidth="0.85" opacity="0.88" />
        <circle cx={cx} cy={emblemY} r={b.w >= 10 ? 1.3 : 0.95} fill={b.band} opacity="0.72" />
      </g>
    </>
  );
}

function renderShelfStack(
  side: 'left' | 'right',
  caseX: number,
  shelves: ReadonlyArray<{ y: number; books: readonly BookSpec[] }>,
  uid: string,
) {
  const caseW = 82;
  const innerX = side === 'left' ? caseX + caseW - 2 : caseX + 2;
  const rimGrad = side === 'left' ? `url(#nc-rim-l-${uid})` : `url(#nc-rim-r-${uid})`;
  return (
    <>
      <g className={`nc-bookshelf-${side}`}>
        {/* Grounded floor contact shadow under bookcase */}
        <ellipse cx={caseX + caseW / 2} cy="252" rx={caseW * 0.56} ry="5.5" fill="#030203" opacity="0.76" />
        {/* Recessed walnut bookcase housing */}
        <rect
          x={caseX}
          y="66"
          width={caseW}
          height="186"
          rx="1.5"
          fill={`url(#nc-case-${uid})`}
          stroke="#5e3d1e"
          strokeWidth="1.3"
        />
        <rect x={caseX + 3} y="69" width={caseW - 6} height="180" fill="#100906" stroke="#2c190d" strokeWidth="0.8" />
        {/* Crown cornice molding */}
        <path
          d={`M${caseX - 3} 67 H${caseX + caseW + 3} L${caseX + caseW} 72 H${caseX} Z`}
          fill="#3a2313"
          stroke="#9e7430"
          strokeWidth="0.7"
        />
        <line x1={caseX - 1} y1="68.2" x2={caseX + caseW + 1} y2="68.2" stroke="#d9b466" strokeOpacity="0.42" strokeWidth="0.7" />
        {/* Baseboard plinth */}
        <rect x={caseX - 1} y="244" width={caseW + 2} height="8" rx="1" fill="#2a180d" stroke="#7d5924" strokeWidth="0.7" />
        {shelves.map((sh) => (
          <Fragment key={sh.y}>
            <g>
              <rect x={caseX + 3.5} y={sh.y - 31} width={caseW - 7} height="8" fill={`url(#nc-bay-shadow-${uid})`} />
              {sh.books.map((bk) => (
                <Fragment key={bk.offset}>{renderBook(bk, caseX, sh.y)}</Fragment>
              ))}
              <rect x={caseX + 2.5} y={sh.y} width={caseW - 5} height="4.8" fill="#3b2313" stroke="#180d07" strokeWidth="0.55" />
              <line
                x1={caseX + 3}
                y1={sh.y + 0.8}
                x2={caseX + caseW - 3}
                y2={sh.y + 0.8}
                stroke="#9d7332"
                strokeOpacity="0.48"
                strokeWidth="0.7"
              />
              <rect
                x={caseX + 3.5}
                y={sh.y + 4.8}
                width={caseW - 7}
                height="4.5"
                fill={`url(#nc-bay-shadow-${uid})`}
                opacity="0.75"
              />
              <circle cx={caseX + 6} cy={sh.y + 2.4} r="0.85" fill="#d9b466" opacity="0.65" />
              <circle cx={caseX + caseW - 6} cy={sh.y + 2.4} r="0.85" fill="#d9b466" opacity="0.65" />
            </g>
          </Fragment>
        ))}
        <rect x={side === 'left' ? caseX + caseW - 22 : caseX} y="68" width="22" height="182" fill={rimGrad} />
        <line x1={innerX} y1="68" x2={innerX} y2="250" stroke="#e4c16f" strokeOpacity="0.34" strokeWidth="1" />
      </g>
    </>
  );
}

function renderWallSconce(x: number, y: number, side: 'l' | 'r', uid: string) {
  const dir = side === 'l' ? 1 : -1;
  const delayCls = side === 'l' ? 'nc-candle-l' : 'nc-candle-r';
  const cupX = dir * 13;
  return (
    <>
      <g className={`nc-votive-stand ${delayCls}`} transform={`translate(${x} ${y})`}>
        {/* Warm radial halo washing the pilaster and desk corridor */}
        <circle className="nc-candle-halo" cx={cupX} cy="-17" r="34" fill={`url(#nc-candle-glow-${uid})`} />
        {/* Engraved brass wall backplate anchored to inner bookcase stile */}
        <path
          d={`M${-dir * 2} -14 L${dir * 3} -10 V14 L${-dir * 2} 18 Z`}
          fill={`url(#nc-brass-${uid})`}
          stroke="#4a300c"
          strokeWidth="0.65"
        />
        <circle cx={dir * 0.5} cy="-6" r="1.1" fill="#fff2c2" />
        <circle cx={dir * 0.5} cy="10" r="1.1" fill="#fff2c2" />
        {/* Curved scroll bracket arm */}
        <path
          d={`M${dir * 2.5} 8 C${dir * 9} 12 ${dir * 13} 6 ${cupX} 0`}
          fill="none"
          stroke={`url(#nc-brass-${uid})`}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path d={`M${dir * 2.5} 2 C${dir * 7} 4 ${dir * 10} 2 ${cupX} 0`} fill="none" stroke="#8f6729" strokeWidth="0.8" />
        {/* Drip bobeche saucer */}
        <ellipse cx={cupX} cy="0" rx="6.8" ry="2.1" fill={`url(#nc-brass-${uid})`} stroke="#52350f" strokeWidth="0.6" />
        <ellipse cx={cupX} cy="-0.4" rx="4.8" ry="1.1" fill="#2a190a" opacity="0.55" />
        {/* Taper ivory candle with wax drip */}
        <rect
          x={cupX - 3.1}
          y="-16"
          width="6.2"
          height="16"
          rx="1.2"
          fill={`url(#nc-wax-${uid})`}
          stroke="#8f7245"
          strokeWidth="0.5"
        />
        <path
          d={`M${cupX - 2.6} -13.5 Q${cupX - 1.5} -9 ${cupX - 2.2} -5`}
          stroke="#fff7df"
          strokeWidth="0.95"
          strokeLinecap="round"
          fill="none"
          opacity="0.86"
        />
        <ellipse cx={cupX} cy="-15.6" rx="2.7" ry="0.95" fill="#ffdf8a" opacity="0.78" />
        <line x1={cupX} y1="-16" x2={cupX} y2="-18.6" stroke="#2c1a0e" strokeWidth="0.75" />
        {/* 2-layer organic flame */}
        <g className="nc-candle-flame-group">
          <path
            className="nc-candle-flame-outer"
            d={`M${cupX} -28.5 C${cupX + 3} -24 ${cupX + 3.6} -20.2 ${cupX} -18.2 C${cupX - 3.6} -20.2 ${cupX - 3} -24 ${cupX} -28.5 Z`}
            fill={`url(#nc-flame-outer-${uid})`}
          />
          <path
            className="nc-candle-flame-core"
            d={`M${cupX} -25.4 C${cupX + 1.6} -22.6 ${cupX + 1.8} -19.8 ${cupX} -18.7 C${cupX - 1.8} -19.8 ${cupX - 1.6} -22.6 ${cupX} -25.4 Z`}
            fill="#fffdf0"
          />
        </g>
      </g>
    </>
  );
}

function renderArmillaryCore(motif: ArchiveMotif, accent: DomainPalette) {
  if (motif === 'mirror') {
    return (
      <>
        <g className="nc-armillary-core">
          <circle r="13" fill={accent.deep} fillOpacity="0.82" stroke="#c8f1ff" strokeWidth="1.15" />
          <ellipse
            className="nc-mirror-glint"
            rx="8.5"
            ry="10.5"
            fill="#7be5ff"
            fillOpacity="0.38"
            stroke="#f0cf7b"
            strokeWidth="0.95"
          />
          <path d="M-4 -4 L4 4 M-5 2 L1 7" stroke="#ffffff" strokeOpacity="0.82" strokeWidth="1.15" strokeLinecap="round" />
          <circle r="2.6" fill="#ffffff" />
        </g>
      </>
    );
  }
  if (motif === 'scales') {
    return (
      <>
        <g className="nc-armillary-core">
          <circle r="12.5" fill={accent.deep} fillOpacity="0.78" stroke="#f0cf7b" strokeWidth="1.05" />
          <g className="nc-core-scales-beam">
            <line x1="-10" y1="-2" x2="10" y2="-2" stroke="#fff3c4" strokeWidth="1.25" strokeLinecap="round" />
            <path d="M-10 -2 L-13 4 H-7 Z M10 -2 L7 4 H13 Z" fill="#e8c36b" opacity="0.88" />
          </g>
          <line x1="0" y1="-7" x2="0" y2="7" stroke="#f0cf7b" strokeWidth="1.2" />
          <circle r="2.5" fill="#fff6d4" />
        </g>
      </>
    );
  }
  if (motif === 'oracle') {
    return (
      <>
        <g className="nc-armillary-core">
          <path d="M-14 0 Q0 -11 14 0 Q0 11 -14 0 Z" fill={accent.deep} stroke="#f0cf7b" strokeWidth="1.15" />
          <circle r="5.2" fill={accent.primary} fillOpacity="0.86" stroke="#fff4cc" strokeWidth="0.9" />
          <circle r="2.1" fill="#ffffff" />
          <circle cx="-17" cy="-9" r="2.4" fill="#a82638" stroke="#f0cf7b" strokeWidth="0.6" />
          <circle cx="17" cy="-9" r="2.4" fill="#a82638" stroke="#f0cf7b" strokeWidth="0.6" />
          <circle cx="0" cy="-18" r="2.6" fill="#a82638" stroke="#fff0bd" strokeWidth="0.65" />
        </g>
      </>
    );
  }
  return (
    <>
      <g className="nc-armillary-core">
        <circle r="11.5" fill={accent.deep} fillOpacity="0.84" stroke="#f0cf7b" strokeWidth="1.05" />
        <path
          d="M0 -9.5 L2.8 -2.8 L9.5 0 L2.8 2.8 L0 9.5 L-2.8 2.8 L-9.5 0 L-2.8 -2.8 Z"
          fill={accent.primary}
          stroke={accent.bright}
          strokeWidth="0.7"
        />
        <circle r="3" fill="#ffffff" opacity="0.95" />
      </g>
    </>
  );
}

function renderPerspectiveBookText() {
  const leftLines = [
    { t: 0.16, startFrac: 0.28, endX: -7.5, color: '#563c1c', w: 1.0, op: 0.66 },
    { t: 0.3, startFrac: 0.28, endX: -8.5, color: '#563c1c', w: 0.95, op: 0.62 },
    { t: 0.45, startFrac: 0.0, endX: -7.5, color: '#563c1c', w: 0.98, op: 0.65 },
    { t: 0.6, startFrac: 0.0, endX: -11.5, color: '#563c1c', w: 0.95, op: 0.62 },
    { t: 0.75, startFrac: 0.0, endX: -18.5, color: '#563c1c', w: 0.92, op: 0.56 },
  ];

  const rightLines = [
    { t: 0.16, endFrac: 0.94, color: '#8f1e2e', w: 1.15, op: 0.8 },
    { t: 0.31, endFrac: 0.96, color: '#563c1c', w: 0.96, op: 0.64 },
    { t: 0.46, endFrac: 0.36, color: '#563c1c', w: 0.94, op: 0.6 },
    { t: 0.61, endFrac: 0.33, color: '#563c1c', w: 0.92, op: 0.58 },
    { t: 0.76, endFrac: 0.29, color: '#563c1c', w: 0.88, op: 0.52 },
  ];

  const leftPaths = leftLines.map((ln) => {
    const marginL = -49.5 - 8.5 * ln.t;
    const x1 = marginL + (ln.endX - marginL) * ln.startFrac;
    const x2 = ln.endX;
    const yOuter = -35.8 + 25.2 * ln.t;
    const ySpine = -29.8 + 23.6 * ln.t;
    const y1 = yOuter + (ySpine - yOuter) * ln.startFrac;
    const y2 = ySpine;
    const xm = (x1 + x2) / 2;
    const archLift = 4.9 * (1 - ln.startFrac * 0.45);
    const ym = (y1 + y2) / 2 - archLift;
    return (
      <Fragment key={ln.t}>
        <path
          d={`M${x1.toFixed(1)} ${y1.toFixed(1)} Q${xm.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
          fill="none"
          stroke={ln.color}
          strokeWidth={ln.w}
          strokeLinecap="round"
          opacity={ln.op}
        />
      </Fragment>
    );
  });

  const rightPaths = rightLines.map((ln) => {
    const marginR = 49.5 + 8.5 * ln.t;
    const x1 = 7.5;
    const x2 = x1 + (marginR - x1) * ln.endFrac;
    const ySpine = -29.8 + 23.6 * ln.t;
    const yOuter = -35.8 + 25.2 * ln.t;
    const y1 = ySpine;
    const y2 = ySpine + (yOuter - ySpine) * ln.endFrac;
    const xm = (x1 + x2) / 2;
    const archLift = 4.9 * ln.endFrac;
    const ym = (y1 + y2) / 2 - archLift;
    return (
      <Fragment key={ln.t}>
        <path
          d={`M${x1.toFixed(1)} ${y1.toFixed(1)} Q${xm.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
          fill="none"
          stroke={ln.color}
          strokeWidth={ln.w}
          strokeLinecap="round"
          opacity={ln.op}
        />
      </Fragment>
    );
  });

  // Perspective-aligned illuminated drop-cap hugging the curved top-left parchment corner
  const dropCap = (
    <>
      <g>
        <path
          d="M-49.6 -33.2 Q-44.2 -35.0 -39.0 -34.1 L-41.4 -24.5 Q-46.8 -25.4 -52.2 -23.6 Z"
          fill="#8f1e2e"
          stroke="#d9b466"
          strokeWidth="0.72"
        />
        <path
          d="M-47.9 -26.5 L-44.6 -32.2 L-42.6 -26.4 M-46.9 -28.2 L-43.5 -28.1"
          fill="none"
          stroke="#fff2c2"
          strokeWidth="0.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </>
  );

  return (
    <g className="nc-codex-script">
      {dropCap}
      {leftPaths}
      {rightPaths}
    </g>
  );
}

function renderCodexEmblem(motif: ArchiveMotif, uid: string) {
  if (motif === 'scales') {
    return (
      <>
        <g className="nc-codex-emblem" transform="translate(36 -17)">
          <ellipse cx="0.6" cy="5.5" rx="10.5" ry="3.8" fill="#6b4a1b" opacity="0.22" />
          <g transform="scale(1 0.88) rotate(4)">
            <circle r="9.8" fill="#5e3e12" fillOpacity="0.14" stroke="#8a6220" strokeWidth="0.7" strokeDasharray="2 1.4" />
            <line x1="0" y1="-8" x2="0" y2="5.5" stroke="#6f4812" strokeWidth="1.25" strokeLinecap="round" />
            <line x1="-5" y1="5.5" x2="5" y2="5.5" stroke="#6f4812" strokeWidth="1.3" strokeLinecap="round" />
            <g className="nc-codex-scale-beam">
              <line x1="-9.5" y1="-4.5" x2="9.5" y2="-4.5" stroke="#8a5e18" strokeWidth="1.25" strokeLinecap="round" />
              <path
                d="M-9.5 -4.5 L-12.5 1.5 H-6.5 Z M9.5 -4.5 L6.5 1.5 H12.5 Z"
                fill="#b8842d"
                fillOpacity="0.45"
                stroke="#6f4812"
                strokeWidth="0.75"
              />
            </g>
          </g>
        </g>
      </>
    );
  }

  if (motif === 'mirror') {
    return (
      <>
        <g className="nc-codex-emblem" transform="translate(35 -18)">
          <ellipse cx="1.2" cy="1.8" rx="11.2" ry="10.6" fill="#5c3d15" opacity="0.26" />
          <g transform="scale(1 0.84) rotate(5)">
            <ellipse cx="0" cy="0" rx="10.5" ry="12.5" fill={`url(#nc-mercury-${uid})`} stroke="#8f6724" strokeWidth="1.35" />
            <ellipse cx="0" cy="0" rx="8.2" ry="10.2" fill="none" stroke="#fff4cf" strokeOpacity="0.6" strokeWidth="0.65" />
            <path
              className="nc-mirror-glint"
              d="M-4 -5 L3 2 M-5 1 L1 6"
              stroke="#ffffff"
              strokeWidth="1.15"
              strokeLinecap="round"
              opacity="0.86"
            />
            <circle cx="0" cy="-12.5" r="1.7" fill="#d9b466" />
          </g>
        </g>
      </>
    );
  }

  // Sculpted organic molten wax seal foreshortened onto the right page with soft shadow
  return (
    <>
      <g className="nc-codex-emblem nc-wax-seal" transform="translate(36 -16)">
        <ellipse cx="0.8" cy="1.6" rx="9.4" ry="7.4" fill="#5e3d16" opacity="0.3" />
        <g transform="scale(1 0.86) rotate(4)">
          <path d="M-2 5 L-5.2 12.2 L-1.4 10 L1.1 13.2 L2.5 5 Z" fill="#7c1926" stroke="#470c14" strokeWidth="0.5" />
          <path d="M2.5 5 L5.8 11.8 L8.4 9.8 L5.0 4.5 Z" fill="#9c2231" stroke="#470c14" strokeWidth="0.5" />
          <path
            d="M0 -8.2 C2.6 -8.4 4.8 -6.6 6.8 -5.4 C8.4 -4.2 8.9 -1.5 8.5 1.1 C8.1 3.9 6.6 6.4 4.1 7.7 C1.5 9 -1.9 8.7 -4.4 7.4 C-7 6.1 -8.5 3.6 -8.4 0.6 C-8.3 -2.4 -7.3 -5.3 -4.8 -6.8 C-3.2 -7.7 -1.8 -8.1 0 -8.2 Z"
            fill={`url(#nc-wax-seal-${uid})`}
            stroke="#f0be74"
            strokeWidth="0.7"
          />
          <circle r="5.5" fill="none" stroke="#ffdba1" strokeOpacity="0.55" strokeWidth="0.65" strokeDasharray="1.8 1.2" />
          <polygon points="0,-3.4 2.6,0 0,3.4 -2.6,0" fill="#ffe7b0" opacity="0.88" />
          {motif === 'oracle' ? (
            <>
              <circle cx="-13" cy="2.6" r="3.2" fill="#6b288e" stroke="#e4c16f" strokeWidth="0.55" />
              <circle cx="-7.5" cy="-9.5" r="3.0" fill="#1b6b52" stroke="#e4c16f" strokeWidth="0.55" />
            </>
          ) : null}
        </g>
      </g>
    </>
  );
}

export function ArchiveChamberArt(params: { uid: string; domainTheme: DomainVisualTheme; motif: ArchiveMotif }) {
  const { uid, domainTheme, motif } = params;
  const accent = DOMAIN_PALETTES[domainTheme] ?? DOMAIN_PALETTES.emerald;

  // The sconces sit on the inner shelf pillars above the proportioned lectern.
  const leftCaseX = 22;
  const rightCaseX = 316;
  const deskHalfW = 82;
  const deskBaseHalfW = 92;
  const deskPedestalTopHalfW = 74;
  const scrollX = -70;
  const inkwellX = 66;

  const motes = [
    { cx: 184, cy: 52, r: 1.4, cls: 'm1' },
    { cx: 236, cy: 66, r: 1.1, cls: 'm2' },
    { cx: 164, cy: 112, r: 1.5, cls: 'm3' },
    { cx: 254, cy: 118, r: 1.2, cls: 'm4' },
    { cx: 196, cy: 138, r: 1.0, cls: 'm5' },
    { cx: 224, cy: 146, r: 1.4, cls: 'm6' },
    { cx: 150, cy: 164, r: 1.1, cls: 'm2' },
    { cx: 270, cy: 162, r: 1.3, cls: 'm3' },
    { cx: 208, cy: 118, r: 0.9, cls: 'm1' },
    { cx: 178, cy: 154, r: 1.0, cls: 'm4' },
  ];

  const leftSconce = renderWallSconce(leftCaseX + 82, 134, 'l', uid);
  const rightSconce = renderWallSconce(rightCaseX, 134, 'r', uid);

  return (
    <svg
      viewBox="0 0 420 260"
      className="vh-event-diorama-svg nc-chamber-svg nc-archive"
      data-nc-family="archive"
      data-nc-motif={motif}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`nc-bg-${uid}`} cx="0.5" cy="0.32" r="0.78">
          <stop offset="0" stopColor="#311d0f" />
          <stop offset="0.54" stopColor="#150d09" />
          <stop offset="1" stopColor="#070508" />
        </radialGradient>
        <radialGradient id={`nc-vault-halo-${uid}`} cx="0.5" cy="0.34" r="0.46">
          <stop offset="0" stopColor={accent.primary} stopOpacity="0.2" />
          <stop offset="0.6" stopColor="#f0b650" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`nc-case-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22140c" />
          <stop offset="1" stopColor="#120a06" />
        </linearGradient>
        <linearGradient id={`nc-bay-shadow-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050302" stopOpacity="0.84" />
          <stop offset="1" stopColor="#050302" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`nc-rim-l-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f4c76b" stopOpacity="0" />
          <stop offset="1" stopColor="#ffdfa0" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`nc-rim-r-${uid}`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#f4c76b" stopOpacity="0" />
          <stop offset="1" stopColor="#ffdfa0" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`nc-brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0bc" />
          <stop offset="0.45" stopColor="#c99f49" />
          <stop offset="1" stopColor="#6b4814" />
        </linearGradient>
        <linearGradient id={`nc-beam-outer-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0bd" stopOpacity="0.3" />
          <stop offset="0.58" stopColor="#f0b650" stopOpacity="0.14" />
          <stop offset="1" stopColor="#f0b650" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`nc-beam-core-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff8d9" stopOpacity="0.54" />
          <stop offset="0.52" stopColor="#f4c464" stopOpacity="0.19" />
          <stop offset="1" stopColor="#f0b650" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`nc-lantern-glow-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6d1" stopOpacity="0.96" />
          <stop offset="0.4" stopColor="#f2b952" stopOpacity="0.4" />
          <stop offset="1" stopColor="#f09232" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`nc-armillary-halo-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={accent.bright} stopOpacity="0.46" />
          <stop offset="0.5" stopColor={accent.primary} stopOpacity="0.15" />
          <stop offset="1" stopColor={accent.primary} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`nc-walnut-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3c2313" />
          <stop offset="0.52" stopColor="#24140b" />
          <stop offset="1" stopColor="#130a06" />
        </linearGradient>
        <linearGradient id={`nc-page-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e9d7b1" />
          <stop offset="0.18" stopColor="#f6ebd0" />
          <stop offset="0.43" stopColor="#e3ce9e" />
          <stop offset="0.5" stopColor="#9e7d47" />
          <stop offset="0.57" stopColor="#e5d1a3" />
          <stop offset="0.82" stopColor="#f7edd4" />
          <stop offset="1" stopColor="#e9d7b1" />
        </linearGradient>
        <radialGradient id={`nc-wax-seal-${uid}`} cx="0.36" cy="0.32" r="0.72">
          <stop offset="0" stopColor="#c93044" />
          <stop offset="0.6" stopColor="#961d2c" />
          <stop offset="1" stopColor="#4e0c16" />
        </radialGradient>
        <radialGradient id={`nc-mercury-${uid}`} cx="0.35" cy="0.3" r="0.72">
          <stop offset="0" stopColor="#e3fbff" />
          <stop offset="0.45" stopColor="#69c9e8" />
          <stop offset="1" stopColor="#1a4866" />
        </radialGradient>
        <linearGradient id={`nc-wax-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d8c39b" />
          <stop offset="0.42" stopColor="#faf0d8" />
          <stop offset="1" stopColor="#bfa372" />
        </linearGradient>
        <linearGradient id={`nc-flame-outer-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff5c4" />
          <stop offset="0.55" stopColor="#f7b249" />
          <stop offset="1" stopColor="#d9671e" />
        </linearGradient>
        <radialGradient id={`nc-candle-glow-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffdfa0" stopOpacity="0.46" />
          <stop offset="0.48" stopColor="#f0a843" stopOpacity="0.16" />
          <stop offset="1" stopColor="#f09232" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`nc-quill-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.65" stopColor="#e6d6b5" />
          <stop offset="1" stopColor="#9c7a3c" />
        </linearGradient>
        <radialGradient id={`nc-vignette-${uid}`} cx="0.5" cy="0.48" r="0.68">
          <stop offset="0.54" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#050306" stopOpacity="0.62" />
        </radialGradient>
      </defs>

      {/* Recessed vaulted timber & stone background */}
      <rect x="0" y="0" width="420" height="260" fill={`url(#nc-bg-${uid})`} />
      <rect x="0" y="0" width="420" height="260" fill={`url(#nc-vault-halo-${uid})`} />

      {/* Background Gothic gallery tracery & true 1-point perspective stone flagstones */}
      <g opacity="0.5" fill="none">
        <path d="M114 252 V108 C114 58 158 34 210 26 C262 34 306 58 306 108 V252" stroke="#472d18" strokeWidth="5" />
        <path
          d="M126 252 V112 C126 68 164 46 210 38 C256 46 294 68 294 112 V252"
          stroke="#9e7430"
          strokeOpacity="0.34"
          strokeWidth="1"
        />
        <path
          d="M142 186 V116 C142 92 162 80 176 76 C190 80 210 92 210 116 V186"
          stroke="#63401f"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <path
          d="M210 186 V116 C210 92 230 80 244 76 C258 80 278 92 278 116 V186"
          stroke="#63401f"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <circle cx="210" cy="60" r="14" stroke="#8f6729" strokeOpacity="0.34" strokeWidth="1" strokeDasharray="3 2.5" />
        {/* Converging floor perspective grid anchoring bookcases, candelabra & lectern */}
        <line x1="94" y1="224" x2="326" y2="224" stroke="#664322" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="78" y1="238" x2="342" y2="238" stroke="#664322" strokeOpacity="0.5" strokeWidth="1" />
        <line x1="60" y1="252" x2="360" y2="252" stroke="#664322" strokeOpacity="0.54" strokeWidth="1" />
        <line x1="154" y1="216" x2="104" y2="260" stroke="#5e3e20" strokeOpacity="0.42" strokeWidth="0.9" />
        <line x1="266" y1="216" x2="316" y2="260" stroke="#5e3e20" strokeOpacity="0.42" strokeWidth="0.9" />
      </g>

      {/* Ribbed Gothic Library Archway Frame */}
      <path d="M14 260 V96 C14 34 112 10 210 3 C308 10 406 34 406 96 V260" fill="none" stroke="#2d1a0d" strokeWidth="14" />
      <path
        d="M20 260 V98 C20 38 116 14 210 6 C304 14 400 38 400 98 V260"
        fill="none"
        stroke="#7d5824"
        strokeOpacity="0.55"
        strokeWidth="5.5"
      />
      <path
        d="M28 260 V102 C28 45 118 22 210 14 C302 22 392 45 392 102 V260"
        fill="none"
        stroke={`url(#nc-brass-${uid})`}
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <path d="M210 1 L216 9 L210 17 L204 9 Z" fill={`url(#nc-brass-${uid})`} stroke="#4d310c" strokeWidth="0.6" />

      {/* Flanking richly stocked walnut bookshelves with varied tomes & scrolls */}
      {renderShelfStack('left', leftCaseX, LEFT_SHELVES, uid)}
      {renderShelfStack('right', rightCaseX, RIGHT_SHELVES, uid)}

      {/* Overhead volumetric light beam emerging physically from the lantern glass */}
      <g className="nc-beam-group">
        <path className="nc-beam-outer" d="M196 19 H224 L356 258 H64 Z" fill={`url(#nc-beam-outer-${uid})`} />
        <path className="nc-beam-core" d="M202 20 H218 L296 250 H124 Z" fill={`url(#nc-beam-core-${uid})`} />
      </g>

      {/* Overhead hanging Gothic brass lantern fixture */}
      <g className="nc-overhead-lantern" transform="translate(210 0)">
        <line x1="0" y1="0" x2="0" y2="11" stroke="#b98e3b" strokeWidth="2" />
        <circle className="nc-lantern-halo" cx="0" cy="18" r="24" fill={`url(#nc-lantern-glow-${uid})`} />
        <path d="M-12 12 H12 L9 22 H-9 Z" fill="#fff2c4" stroke={`url(#nc-brass-${uid})`} strokeWidth="1.3" />
        <path d="M-14 12 Q0 5 14 12 Z" fill="#4f3312" stroke="#d9b466" strokeWidth="0.9" />
        <line x1="-4" y1="12" x2="-3" y2="22" stroke="#9e7430" strokeWidth="0.8" />
        <line x1="4" y1="12" x2="3" y2="22" stroke="#9e7430" strokeWidth="0.8" />
        <path d="M-8 22 H8 L4 26 H-4 Z" fill="#6b4814" stroke="#d9b466" strokeWidth="0.7" />
      </g>

      {/* Suspended Brass Astrolabe Armillary & Arcane Seal */}
      <g className="nc-armillary-assembly" transform="translate(210 86)">
        <line x1="0" y1="-60" x2="0" y2="-36" stroke="#c99f49" strokeWidth="1.4" strokeDasharray="3.5 1.8" />
        <circle cx="0" cy="-35.5" r="2.2" fill="#f0cf7b" stroke="#5e3e12" strokeWidth="0.6" />
        <circle className="nc-armillary-halo" r="44" fill={`url(#nc-armillary-halo-${uid})`} />
        <g className="nc-armillary-outer">
          <circle r="34" fill="none" stroke={`url(#nc-brass-${uid})`} strokeWidth="2.1" opacity="0.9" />
          <circle r="30.5" fill="none" stroke="#fff0bd" strokeOpacity="0.34" strokeWidth="0.7" strokeDasharray="2 3.2" />
          <polygon points="0,-38 2.4,-34 0,-31 -2.4,-34" fill="#f4d88c" />
          <polygon points="0,38 2.4,34 0,31 -2.4,34" fill="#f4d88c" />
          <polygon points="-38,0 -34,2.4 -31,0 -34,-2.4" fill="#f4d88c" />
          <polygon points="38,0 34,2.4 31,0 34,-2.4" fill="#f4d88c" />
        </g>
        <g className="nc-armillary-ring-a">
          <ellipse rx="33" ry="12.5" fill="none" stroke="#f4d88c" strokeWidth="1.35" opacity="0.8" transform="rotate(-22)" />
          <circle cx="29" cy="-11" r="1.8" fill="#fff5cc" />
        </g>
        <g className="nc-armillary-ring-b">
          <ellipse
            rx="13.5"
            ry="33"
            fill="none"
            stroke={accent.primary}
            strokeWidth="1.25"
            opacity="0.72"
            transform="rotate(20)"
          />
          <circle cx="-11" cy="28" r="1.7" fill={accent.bright} />
        </g>
        {renderArmillaryCore(motif, accent)}
      </g>

      {/* Floating illuminated dust motes drifting inside the golden shaft */}
      <g className="nc-dust-motes">
        {motes.map((m) => (
          <Fragment key={m.cx}>
            <circle className={`nc-mote ${m.cls}`} cx={m.cx} cy={m.cy} r={m.r} fill="#ffefc2" />
          </Fragment>
        ))}
      </g>

      {/* Flanking Sconces (B1) or Floor Candelabra (B3) */}
      {leftSconce}
      {rightSconce}

      {/* Carved Walnut Reading Lectern, Perspective-True Codex, Scrolls, Inkwell & Feather Quill */}
      <g className="nc-lectern-assembly" transform="translate(210 202)">
        {/* Grounded floor ambient-occlusion shadow */}
        <ellipse cx="0" cy="56" rx={deskBaseHalfW + 14} ry="9" fill="#030203" opacity="0.8" />

        {/* Sculpted walnut pedestal body with side pilasters & lancet relief */}
        <path
          d={`M-${deskBaseHalfW} 58 L-${deskPedestalTopHalfW} 0 H${deskPedestalTopHalfW} L${deskBaseHalfW} 58 Z`}
          fill={`url(#nc-walnut-${uid})`}
          stroke="#8f6729"
          strokeWidth="1.5"
        />
        <path
          d={`M-${deskBaseHalfW - 8} 56 L-${deskPedestalTopHalfW - 5} 3 H-${deskPedestalTopHalfW - 14} L-${deskBaseHalfW - 18} 56 Z`}
          fill="#170c07"
          opacity="0.72"
        />
        <path
          d={`M${deskBaseHalfW - 8} 56 L${deskPedestalTopHalfW - 5} 3 H${deskPedestalTopHalfW - 14} L${deskBaseHalfW - 18} 56 Z`}
          fill="#170c07"
          opacity="0.72"
        />
        <path
          d="M-50 51 V19 C-50 9.5 -23 6 0 4.5 C23 6 50 9.5 50 19 V51 Z"
          fill="#180d07"
          stroke="#9d7332"
          strokeOpacity="0.58"
          strokeWidth="1.1"
        />
        <path
          d="M-42 47 V21 C-42 14.5 -19 11 0 9.5 C19 11 42 14.5 42 21 V47 Z"
          fill="none"
          stroke="#d9b466"
          strokeOpacity="0.34"
          strokeWidth="0.8"
        />
        <path d="M0 16 L6 26 L0 36 L-6 26 Z" fill="none" stroke="#d9b466" strokeOpacity="0.5" strokeWidth="1" />
        <circle cx="0" cy="26" r="2.1" fill={accent.primary} opacity="0.78" />

        <path
          d={`M-${deskHalfW} -5 L-${deskHalfW - 10} -14 H${deskHalfW - 10} L${deskHalfW} -5 Z`}
          fill="#2c1a0e"
          stroke="#7d5824"
          strokeWidth="0.85"
        />
        {/* Front molding lip with brass corner studs */}
        <rect
          x={`-${deskHalfW}`}
          y="-5.5"
          width={deskHalfW * 2}
          height="7.5"
          rx="1.8"
          fill="#3f2514"
          stroke={`url(#nc-brass-${uid})`}
          strokeWidth="1.15"
        />
        <line
          x1={`-${deskHalfW - 3}`}
          y1="-4"
          x2={deskHalfW - 3}
          y2="-4"
          stroke="#fff0bd"
          strokeOpacity="0.38"
          strokeWidth="0.8"
        />
        <circle cx={`-${deskHalfW - 7}`} cy="-1.8" r="1.15" fill="#f0cf7b" />
        <circle cx={deskHalfW - 7} cy="-1.8" r="1.15" fill="#f0cf7b" />

        {/* Resting tied parchment scroll grounded on left tabletop surface with cast shadow */}
        {
          <>
            <g transform={`translate(${scrollX} -10)`}>
              <ellipse cx="1" cy="3.6" rx="12.5" ry="2.6" fill="#090503" opacity="0.65" />
              <g transform="rotate(-11)">
                <rect x="-12" y="-3.2" width="24" height="6.4" rx="3" fill="#e7d4a6" stroke="#7c5b28" strokeWidth="0.8" />
                <ellipse cx="-10.6" cy="0" rx="1.5" ry="2.9" fill="#b89861" stroke="#6c4b1e" strokeWidth="0.55" />
                <rect x="-1.4" y="-3.4" width="2.8" height="6.8" fill="#9c2231" />
              </g>
            </g>
          </>
        }

        {/* Soft grounded shadow beneath the open leather codex on the wooden table */}
        <ellipse cx="0" cy="-3.5" rx="71" ry="6.2" fill="#090503" opacity="0.64" />

        {/* Leather cover boards & stacked 3D gilded page edges */}
        <path
          d="M-67 -4.5 L-57 -35.5 Q-28 -43 0 -30 Q28 -43 57 -35.5 L67 -4.5 Q33 -11.5 0 -0.8 Q-33 -11.5 -67 -4.5 Z"
          fill="#4d2416"
          stroke="#1f0e07"
          strokeWidth="0.9"
        />
        <path
          d="M-65.5 -5.8 L-55.5 -36.2 Q-27.5 -43.5 0 -30.6 Q27.5 -43.5 55.5 -36.2 L65.5 -5.8 Q32.5 -12.6 0 -2 Q-32.5 -12.6 -65.5 -5.8 Z"
          fill="#cfb682"
          stroke="#7d5c29"
          strokeWidth="0.8"
        />

        {/* Open Illuminated Parchment Folio (true 1-point perspective taper & convex-up page arch) */}
        <path
          d="M-64 -7 L-54 -37 Q-27 -44 0 -31 Q27 -44 54 -37 L64 -7 Q32 -14 0 -3 Q-32 -14 -64 -7 Z"
          fill={`url(#nc-page-${uid})`}
          stroke="#7c5b28"
          strokeWidth="1.15"
        />
        {/* Central spine gutter crease */}
        <path d="M0 -31 V-3" stroke="#6c4b1e" strokeOpacity="0.62" strokeWidth="1.6" />

        {/* Perspective-true curved manuscript lines & drop-cap hugging the page surface */}
        {renderPerspectiveBookText()}

        {/* Crimson bookmark ribbon draped smoothly over the lectern rim */}
        <path
          className="nc-bookmark-ribbon"
          d="M-1.8 -3 C-3.6 4.5 -4.4 10.5 -2.6 16.5 L0 13.8 L2.6 16.5 C1.8 10.5 1.8 4.5 1.2 -3 Z"
          fill="#8f1e2e"
          stroke="#4f0d16"
          strokeWidth="0.55"
        />

        {/* Foreshortened motif-specific focal emblem resting on right page */}
        {renderCodexEmblem(motif, uid)}

        {/* Faceted brass & obsidian inkwell grounded on right desk shoulder with contact shadow */}
        <g transform={`translate(${inkwellX} -9.5)`}>
          <ellipse cx="0.6" cy="4.2" rx="6.6" ry="2.1" fill="#090503" opacity="0.68" />
          <path d="M-5.2 3.8 L-4.2 -3.4 H4.2 L5.2 3.8 Z" fill="#182032" stroke={`url(#nc-brass-${uid})`} strokeWidth="0.9" />
          <ellipse cx="0" cy="-3.4" rx="4.0" ry="1.25" fill="#090c14" stroke="#d9b466" strokeWidth="0.7" />
          <line x1="-2.1" y1="-1.4" x2="-2.4" y2="2.2" stroke="#7dd3fc" strokeOpacity="0.48" strokeWidth="0.9" />
        </g>

        {/* Detailed feathered swan quill poised inside the brass inkwell */}
        <g transform={`translate(${inkwellX} -11.5)`}>
          <g className="nc-quill-poise">
            <path
              d="M-1 -2 C6.5 -17 15.5 -32 25 -42 C22 -33.5 19.5 -27 17.5 -23 L14.8 -23 L15.8 -19 C11 -12.5 6.5 -6 1 0 Z"
              fill={`url(#nc-quill-${uid})`}
              stroke="#8f6b30"
              strokeWidth="0.75"
            />
            <path
              d="M7.5 -13.5 L12.2 -16.5 M11.2 -19.5 L16 -22.2 M15 -26 L19.8 -28.8"
              stroke="#9e7a3c"
              strokeOpacity="0.55"
              strokeWidth="0.6"
            />
            <path d="M0 1 C7.5 -13.5 16 -28 24.2 -41" fill="none" stroke="#c99f49" strokeWidth="0.95" strokeLinecap="round" />
            <path d="M-1.1 1.6 L1.1 0 L-0.4 3.9 Z" fill="#f0cf7b" stroke="#5b3d12" strokeWidth="0.4" />
          </g>
        </g>
      </g>

      {/* Subtle chiaroscuro corner vignette & risk-response aura layer */}
      <rect x="0" y="0" width="420" height="260" fill={`url(#nc-vignette-${uid})`} pointerEvents="none" />
      <rect className="nc-risk-wash" x="0" y="0" width="420" height="260" fill="transparent" pointerEvents="none" />
    </svg>
  );
}
