import { PALETTE_CALM as pal, rgbStr } from './candleFlame';

export function ThresholdCandleArt({ uid }: { uid: string }) {
  return (
    <svg className="threshold-candle-svg" width="36" height="104" viewBox="0 0 36 104" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${uid}-halo`} cx="50%" cy="52%" r="50%">
          <stop className="uf-halo-s0" offset="0%" stopColor={rgbStr(pal.haloInner)} stopOpacity="0.58" />
          <stop className="uf-halo-s1" offset="48%" stopColor={rgbStr(pal.haloOuter)} stopOpacity="0.26" />
          <stop offset="100%" stopColor={rgbStr(pal.haloOuter)} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-outer`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop className="uf-outer-s0" offset="0%" stopColor={rgbStr(pal.outerTop)} stopOpacity="0.96" />
          <stop className="uf-outer-s1" offset="64%" stopColor={rgbStr(pal.outerMid)} stopOpacity="0.96" />
          <stop className="uf-outer-s2" offset="100%" stopColor={rgbStr(pal.outerBase)} stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={`${uid}-core`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop className="uf-inner-s0" offset="0%" stopColor={rgbStr(pal.innerTop)} />
          <stop className="uf-inner-s1" offset="66%" stopColor={rgbStr(pal.innerMid)} />
          <stop className="uf-inner-s2" offset="100%" stopColor={rgbStr(pal.innerBase)} />
        </linearGradient>
        <linearGradient id={`${uid}-wax`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop className="uf-wax-s0" offset="0%" stopColor={rgbStr(pal.cupGlow)} stopOpacity="0.64" />
          <stop className="uf-wax-s1" offset="54%" stopColor={rgbStr(pal.outerMid)} stopOpacity="0.20" />
          <stop offset="100%" stopColor="#6e4ab8" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Coherent flame halo anchored to flame centroid */}
      <circle className="threshold-flame-halo" cx="18" cy="20" r="16" fill={`url(#${uid}-halo)`} />

      {/* Clean 2-layer natural candle flame (matching approved table-candle architecture) */}
      <path className="threshold-flame-outer" d="" fill={`url(#${uid}-outer)`} />
      <path className="threshold-flame-core" d="" fill={`url(#${uid}-core)`} />

      {/* Wick combustion meniscus anchored on original wick */}
      <ellipse className="threshold-flame-meniscus" cx="18" cy="28.3" rx="2.0" ry="1.05" fill={rgbStr(pal.innerBase)} opacity="0.86" />
      <ellipse cx="18" cy="28.6" rx="1.0" ry="0.58" fill="#fffef5" />

      {/* Coherent subsurface illumination onto melted wax top & brass saucer */}
      <rect className="threshold-flame-wax" x="12" y="32" width="12" height="13" rx="1" fill={`url(#${uid}-wax)`} opacity="0.45" />
      <rect className="threshold-flame-brass" x="10" y="82" width="16" height="2" fill={rgbStr(pal.cupGlow)} opacity="0.28" />
    </svg>
  );
}
