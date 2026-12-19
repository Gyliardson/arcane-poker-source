import {
  buildUnifiedFlamePath, hexToRgb, lerpNum, lerpPalette, lerpRgb, PALETTE_CALM, PALETTE_ERROR_EMBER,
  PALETTE_RECONNECTING, PALETTE_SERVER_BOOT, rgbaStr, rgbStr,
} from './candleFlame';

export type ThresholdState = 'loading' | 'server_boot' | 'reconnecting' | 'error';

const profiles = {
  loading: {
    palette: PALETTE_CALM, height: 1, width: 1, sway: 1, lum: 0.96, pulse: 0.07, rate: 1,
    inner: hexToRgb('#a466ff'), outer: hexToRgb('#72c6ff'), center: 0.24, rim: 0.10, spread: 42,
  },
  server_boot: {
    palette: PALETTE_SERVER_BOOT, height: 0.96, width: 1, sway: 0.88, lum: 0.92, pulse: 0.14, rate: 0.86,
    inner: hexToRgb('#f2bc57'), outer: hexToRgb('#b672f0'), center: 0.27, rim: 0.11, spread: 46,
  },
  reconnecting: {
    palette: PALETTE_RECONNECTING, height: 0.92, width: 0.96, sway: 1.08, lum: 0.88, pulse: 0.18, rate: 1.05,
    inner: hexToRgb('#6cbbe8'), outer: hexToRgb('#a4e0ff'), center: 0.27, rim: 0.12, spread: 45,
  },
  error: {
    palette: PALETTE_ERROR_EMBER, height: 0.72, width: 0.84, sway: 0.72, lum: 0.72, pulse: 0.08, rate: 0.78,
    inner: hexToRgb('#cf4255'), outer: hexToRgb('#8f2334'), center: 0.25, rim: 0.11, spread: 45,
  },
};

const stops = {
  'halo-s0': 'haloInner', 'halo-s1': 'haloOuter',
  'outer-s0': 'outerTop', 'outer-s1': 'outerMid', 'outer-s2': 'outerBase',
  'inner-s0': 'innerTop', 'inner-s1': 'innerMid', 'inner-s2': 'innerBase',
  'wax-s0': 'cupGlow', 'wax-s1': 'outerMid',
} as const;

export function paintThresholdCandle(crest: HTMLElement, initial: ThresholdState) {
  const q = (name: string) => crest.querySelector<SVGElement>('.threshold-flame-' + name)!;
  const outerPath = q('outer');
  const corePath = q('core');
  const halo = q('halo');
  const meniscus = q('meniscus');
  const wax = q('wax');
  const brass = q('brass');
  const paletteStops = Object.entries(stops).map(([sel, key]) => ({
    element: crest.querySelector<SVGStopElement>('.uf-' + sel)!,
    key,
  }));
  let current = { ...profiles[initial] };
  let phase = 0.4;

  return (state: ThresholdState, dt: number, reduced: boolean, speed: number) => {
    const target = profiles[state];
    const blend = reduced ? 1 : 1 - Math.exp(-dt * 5.2);
    const pal = current.palette = lerpPalette(current.palette, target.palette, blend);
    current.height = lerpNum(current.height, target.height, blend);
    current.width = lerpNum(current.width, target.width, blend);
    current.lum = lerpNum(current.lum, target.lum, blend);
    current.sway = lerpNum(current.sway, target.sway, blend);
    current.rate = lerpNum(current.rate, target.rate, blend);
    current.pulse = lerpNum(current.pulse, target.pulse, blend);
    current.inner = lerpRgb(current.inner, target.inner, blend);
    current.outer = lerpRgb(current.outer, target.outer, blend);
    current.center = lerpNum(current.center, target.center, blend);
    current.rim = lerpNum(current.rim, target.rim, blend);
    current.spread = lerpNum(current.spread, target.spread, blend);
    if (!reduced) phase += dt * speed * current.rate * 1.24;

    const h = 20.6 * current.height;
    const w = 4.15 * current.width;
    const sway = 0.96 * current.sway;
    const breath = reduced ? 0 : Math.sin(phase * (state === 'reconnecting' ? 1.85 : 1.15)) * current.pulse;
    const lum = Math.max(0.55, Math.min(1.18, current.lum + breath));

    for (const { element, key } of paletteStops) element.setAttribute('stop-color', rgbStr(pal[key]));

    const outer = buildUnifiedFlamePath({
      cx: 18, baseY: 29.1, height: h, maxHalfWidth: w, phase, swayScale: sway, turbulence: 0.36, phaseOffset: 0,
    });
    const core = buildUnifiedFlamePath({
      cx: 18, baseY: 28.7, height: h * 0.62, maxHalfWidth: w * 0.49,
      phase, swayScale: sway * 0.68, turbulence: 0.36 * 0.55, phaseOffset: -0.05,
    });

    outerPath.setAttribute('d', outer.d);
    corePath.setAttribute('d', core.d);
    const intensity = outer.lum * lum;
    halo.setAttribute('cx', (18 + (outer.tipX - 18) * 0.32).toFixed(2));
    halo.setAttribute('cy', (29.1 - h * 0.44).toFixed(2));
    halo.setAttribute('r', (15.2 * (0.85 + 0.15 * current.height) * (0.94 + (intensity - 0.9) * 0.25)).toFixed(2));
    halo.setAttribute('opacity', Math.min(1, 0.82 * intensity).toFixed(3));
    meniscus.setAttribute('fill', rgbStr(pal.innerBase));
    meniscus.setAttribute('opacity', Math.min(0.96, 0.78 * intensity).toFixed(3));
    wax.setAttribute('opacity', Math.min(0.86, 0.44 * intensity).toFixed(3));
    brass.setAttribute('fill', rgbStr(pal.cupGlow));
    brass.setAttribute('opacity', Math.min(0.58, 0.28 * intensity).toFixed(3));
    crest.style.setProperty('--threshold-halo',
      'radial-gradient(circle, ' + rgbaStr(current.inner, current.center) + ' 0%, ' +
      rgbaStr(current.outer, current.rim) + ' ' + current.spread.toFixed(2) + '%, transparent 72%)');
  };
}
