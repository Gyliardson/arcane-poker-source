// Geometry and colors calibrated in Visual Polish Lab at e8daae9.
interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface FlamePalette {
  outerTop: Rgb;
  outerMid: Rgb;
  outerBase: Rgb;
  innerTop: Rgb;
  innerMid: Rgb;
  innerBase: Rgb;
  haloInner: Rgb;
  haloOuter: Rgb;
  cupGlow: Rgb;
  plaqueAccent: Rgb;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return {
    r: Math.round(lerpNum(a.r, b.r, t)),
    g: Math.round(lerpNum(a.g, b.g, t)),
    b: Math.round(lerpNum(a.b, b.b, t)),
  };
}

export function rgbStr(c: Rgb): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export function rgbaStr(c: Rgb, a: number): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(3)})`;
}

// Original Arcane Poker Candle Palette (preserved as Normal Loading & Calm Table state)
export const PALETTE_CALM: FlamePalette = {
  outerTop: hexToRgb('#e5beff'),
  outerMid: hexToRgb('#aa62f2'),
  outerBase: hexToRgb('#6a34c4'),
  innerTop: hexToRgb('#f5feff'),
  innerMid: hexToRgb('#a8eeff'),
  innerBase: hexToRgb('#63c8ff'),
  haloInner: hexToRgb('#b4eaff'),
  haloOuter: hexToRgb('#9448f2'),
  cupGlow: hexToRgb('#d2baff'),
  plaqueAccent: hexToRgb('#c792ff'),
};

// Server Cold-Start / Awakening Palette (warm golden hearth rising into soft arcane crown)
export const PALETTE_SERVER_BOOT: FlamePalette = {
  outerTop: hexToRgb('#f2d0ff'),
  outerMid: hexToRgb('#e6a947'),
  outerBase: hexToRgb('#b56c1e'),
  innerTop: hexToRgb('#fffef5'),
  innerMid: hexToRgb('#ffeba8'),
  innerBase: hexToRgb('#f2bc57'),
  haloInner: hexToRgb('#ffe49c'),
  haloOuter: hexToRgb('#d99738'),
  cupGlow: hexToRgb('#ffda85'),
  plaqueAccent: hexToRgb('#f0cf7b'),
};

// Reconnecting / Recovery Attempt Palette (cool mist-sapphire & pale silver-gold)
export const PALETTE_RECONNECTING: FlamePalette = {
  outerTop: hexToRgb('#dff7ff'),
  outerMid: hexToRgb('#6cbbe8'),
  outerBase: hexToRgb('#3d75b8'),
  innerTop: hexToRgb('#ffffff'),
  innerMid: hexToRgb('#d6f6ff'),
  innerBase: hexToRgb('#8dd8ff'),
  haloInner: hexToRgb('#c2f0ff'),
  haloOuter: hexToRgb('#59a6db'),
  cupGlow: hexToRgb('#bfe9ff'),
  plaqueAccent: hexToRgb('#7fd0f5'),
};

// Confirmed Error Palette (quiet crimson-ember flame, dignified dark-fantasy alert)
export const PALETTE_ERROR_EMBER: FlamePalette = {
  outerTop: hexToRgb('#ffbaa3'),
  outerMid: hexToRgb('#cf4255'),
  outerBase: hexToRgb('#8f2334'),
  innerTop: hexToRgb('#fff2db'),
  innerMid: hexToRgb('#ffc68a'),
  innerBase: hexToRgb('#e37444'),
  haloInner: hexToRgb('#ffa48c'),
  haloOuter: hexToRgb('#bd3548'),
  cupGlow: hexToRgb('#f08a7a'),
  plaqueAccent: hexToRgb('#eb6a78'),
};

// Table Timer Warning (warm amber) & Critical (crimson-ember)
const PALETTE_WARNING: FlamePalette = {
  outerTop: hexToRgb('#fff0b3'),
  outerMid: hexToRgb('#f2b546'),
  outerBase: hexToRgb('#c4741f'),
  innerTop: hexToRgb('#fffef5'),
  innerMid: hexToRgb('#ffeba6'),
  innerBase: hexToRgb('#f5bc51'),
  haloInner: hexToRgb('#ffe08a'),
  haloOuter: hexToRgb('#e39b32'),
  cupGlow: hexToRgb('#ffd87a'),
  plaqueAccent: hexToRgb('#f0cf7b'),
};

const PALETTE_CRITICAL: FlamePalette = {
  outerTop: hexToRgb('#ffb499'),
  outerMid: hexToRgb('#e84d5e'),
  outerBase: hexToRgb('#d9782e'),
  innerTop: hexToRgb('#fff8e6'),
  innerMid: hexToRgb('#ffd18c'),
  innerBase: hexToRgb('#f28f49'),
  haloInner: hexToRgb('#ffb08c'),
  haloOuter: hexToRgb('#e04358'),
  cupGlow: hexToRgb('#ff9b82'),
  plaqueAccent: hexToRgb('#f57684'),
};

export function lerpPalette(a: FlamePalette, b: FlamePalette, t: number): FlamePalette {
  return {
    outerTop: lerpRgb(a.outerTop, b.outerTop, t),
    outerMid: lerpRgb(a.outerMid, b.outerMid, t),
    outerBase: lerpRgb(a.outerBase, b.outerBase, t),
    innerTop: lerpRgb(a.innerTop, b.innerTop, t),
    innerMid: lerpRgb(a.innerMid, b.innerMid, t),
    innerBase: lerpRgb(a.innerBase, b.innerBase, t),
    haloInner: lerpRgb(a.haloInner, b.haloInner, t),
    haloOuter: lerpRgb(a.haloOuter, b.haloOuter, t),
    cupGlow: lerpRgb(a.cupGlow, b.cupGlow, t),
    plaqueAccent: lerpRgb(a.plaqueAccent, b.plaqueAccent, t),
  };
}

/**
 * Smooth continuous thermal color progression for VPL-02 (NO sudden snaps):
 * - > 18s: calm arcane violet
 * - 18s -> 12.5s: gradual 5.5s crossfade violet -> warm amber
 * - 8.5s -> 4.5s: gradual 4s crossfade amber -> urgent crimson-ember
 */
export function sampleTimerPalette(remainingSeconds: number): FlamePalette {
  const toWarm = 1 - smoothstep(12.5, 18.0, remainingSeconds);
  const toCrit = 1 - smoothstep(4.5, 8.5, remainingSeconds);
  const mid = lerpPalette(PALETTE_CALM, PALETTE_WARNING, toWarm);
  return lerpPalette(mid, PALETTE_CRITICAL, toCrit);
}

interface PlumeParams {
  cx: number;
  baseY: number;
  height: number;
  maxHalfWidth: number;
  phase: number;
  swayScale: number;
  turbulence: number;
  phaseOffset: number;
}

/**
 * Shared Natural Candle Flame Geometry (used by BOTH VPL-01 and VPL-02).
 *
 * Physics improvements vs Round 3:
 * - Deflection envelope `h^2.05` keeps the lower 50% taut & plump on the wick (zero jelly wobble!)
 *   while the upper flame leans gracefully in a natural C-curve.
 * - Gentle spatial wavenumber (`1.18` / `1.95`) prevents rubbery S-snake slithering.
 * - Slow aperiodic draft modulation (`0.41` & `0.23 rad/s`) gives real candle moments of stillness
 *   punctuated by delicate, organic leans — never repetitive left-right metronome.
 * - Zero flank-width ripple so flame edges stay crisp, luminous, and fire-like.
 */
export function buildUnifiedFlamePath(p: PlumeParams): { d: string; tipX: number; tipY: number; lum: number } {
  const t = p.phase + p.phaseOffset;
  const turb = p.turbulence;

  // Slow organic air-draft envelope so the candle naturally pauses, breathes, and leans aperiodically
  const draftEnv = 0.74 + 0.26 * Math.sin(t * 0.41 + 0.85) * Math.cos(t * 0.23 + 1.9);

  // Subtle volume-conserving buoyancy breath (incommensurate frequencies, lively natural candle flicker)
  const breath =
    (0.038 * Math.sin(t * 2.55) +
      0.026 * Math.sin(t * 4.45 + 1.15) +
      0.018 * turb * Math.sin(t * 7.35 + 2.3)) *
    (0.76 + 0.44 * draftEnv);
  const hEff = Math.max(1.6, p.height * (1 + breath));
  const wScale = 1 - breath * 0.36;

  // Natural C-arc candle spine: lower belly taut & anchored, upper tongue dances naturally with turbulence
  const spineX = (h: number): number => {
    const env = Math.pow(h, 2.0);
    const gentleLean = Math.sin(t * 0.92 + 0.3) * 0.54;
    const w1 = Math.sin(t * 2.18 - h * 1.22) * 0.74 * draftEnv;
    const w2 = Math.sin(t * 3.95 - h * 2.02 + 1.41) * 0.42 * (0.55 + 0.65 * turb) * draftEnv;
    const w3 = Math.sin(t * 6.45 - h * 2.55 + 2.7) * 0.22 * turb * draftEnv;
    return p.cx + env * p.swayScale * (gentleLean + w1 + w2 + w3);
  };

  // Classic crisp teardrop profile (rounded base -> warm plump belly at h~0.28 -> slender pointed tip)
  const halfW = (h: number): number => {
    const baseProfile = Math.pow(Math.sin(Math.PI * Math.pow(h, 0.72)), 1.06) * (1 - 0.18 * h);
    return p.maxHalfWidth * wScale * Math.max(0, baseProfile);
  };

  const h1 = 0.24;
  const h2 = 0.54;
  const h3 = 0.80;

  const y0 = p.baseY;
  const y1 = p.baseY - hEff * h1;
  const y2 = p.baseY - hEff * h2;
  const y3 = p.baseY - hEff * h3;
  const y4 = p.baseY - hEff;

  const x0 = p.cx;
  const x1 = spineX(h1);
  const x2 = spineX(h2);
  const x3 = spineX(h3);
  const x4 = spineX(1.0);

  const w1 = halfW(h1);
  const w2 = halfW(h2);
  const w3 = halfW(h3);

  const rx1 = x1 + w1;
  const rx2 = x2 + w2;
  const rx3 = x3 + w3;

  const lx1 = x1 - w1;
  const lx2 = x2 - w2;
  const lx3 = x3 - w3;

  const f = (n: number) => n.toFixed(2);

  // Smooth C1-continuous teardrop Bezier contour
  const d = [
    `M ${f(x0)} ${f(y0)}`,
    `C ${f(x0 + w1 * 0.85)} ${f(y0 - hEff * 0.03)}, ${f(rx1 + w1 * 0.08)} ${f(y1 + hEff * 0.08)}, ${f(rx1)} ${f(y1)}`,
    `C ${f(rx1 - w1 * 0.06)} ${f(y1 - hEff * 0.12)}, ${f(rx2 + w2 * 0.06)} ${f(y2 + hEff * 0.11)}, ${f(rx2)} ${f(y2)}`,
    `C ${f(rx2 - w2 * 0.12)} ${f(y2 - hEff * 0.12)}, ${f(rx3 + w3 * 0.14)} ${f(y3 + hEff * 0.09)}, ${f(rx3)} ${f(y3)}`,
    `C ${f(rx3 - w3 * 0.22)} ${f(y3 - hEff * 0.08)}, ${f(x4 + w3 * 0.15)} ${f(y4 + hEff * 0.08)}, ${f(x4)} ${f(y4)}`,
    `C ${f(x4 - w3 * 0.15)} ${f(y4 + hEff * 0.08)}, ${f(lx3 + w3 * 0.22)} ${f(y3 - hEff * 0.08)}, ${f(lx3)} ${f(y3)}`,
    `C ${f(lx3 - w3 * 0.14)} ${f(y3 + hEff * 0.09)}, ${f(lx2 + w2 * 0.12)} ${f(y2 - hEff * 0.12)}, ${f(lx2)} ${f(y2)}`,
    `C ${f(lx2 - w2 * 0.06)} ${f(y2 + hEff * 0.11)}, ${f(lx1 + w1 * 0.06)} ${f(y1 - hEff * 0.12)}, ${f(lx1)} ${f(y1)}`,
    `C ${f(lx1 - w1 * 0.08)} ${f(y1 + hEff * 0.08)}, ${f(x0 - w1 * 0.85)} ${f(y0 - hEff * 0.03)}, ${f(x0)} ${f(y0)} Z`,
  ].join(' ');

  const lum = Math.max(0.78, Math.min(1.14, 0.95 + breath * 1.8));
  return { d, tipX: x4, tipY: y4, lum };
}
