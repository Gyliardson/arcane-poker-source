export function TableCandleArt({ uid }: { uid: string }) {
  return (
        <svg className="table-candle-svg" width="58" height="114" viewBox="0 0 58 114" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id={`${uid}-halo`} cx="50%" cy="52%" r="50%">
              <stop className="tc-halo-s0" offset="0%" stopColor="#a8eeff" stopOpacity="0.62" />
              <stop className="tc-halo-s1" offset="54%" stopColor="#9448f2" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#9448f2" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-outer`} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop className="tc-outer-s0" offset="0%" stopColor="#e5beff" />
              <stop className="tc-outer-s1" offset="65%" stopColor="#aa62f2" />
              <stop className="tc-outer-s2" offset="100%" stopColor="#6a34c4" />
            </linearGradient>
            <linearGradient id={`${uid}-inner`} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop className="tc-inner-s0" offset="0%" stopColor="#f5feff" />
              <stop className="tc-inner-s1" offset="100%" stopColor="#a8eeff" />
            </linearGradient>
            <radialGradient id={`${uid}-reforge`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff4c4" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#c084fc" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft ground shadow cast directly onto the dark tabletop felt */}
          <ellipse cx="29" cy="105" rx="18" ry="4.5" fill="rgba(0, 0, 0, 0.52)" />

          {/* Dark-Fantasy Alchemical Wax Reforging Ceremony */}
          <ellipse className="tc-reforge-aura" cx="29" cy="91" rx="22" ry="6.2" fill={`url(#${uid}-reforge)`} opacity="0" />
          <ellipse className="tc-reforge-ring" cx="29" cy="91" rx="14" ry="4.2" fill="none" stroke="#f4d78b" strokeWidth="1.15" strokeDasharray="3 2.5" opacity="0" />

          {/* Accumulating molten wax pool resting inside the brass saucer */}
          <ellipse className="tc-wax-pool-o" cx="29" cy="89.5" rx="8.5" ry="2.2" fill="#52456e" stroke="#8577a8" strokeOpacity="0.52" strokeWidth="0.7" />
          <ellipse className="tc-wax-pool-i" cx="29" cy="89.2" rx="5.2" ry="1.25" fill="#6f6091" opacity="0.62" />

          {/* Sculpted Wax Column (open tabletop behind it) */}
          <rect className="tc-wax-main" x="23" y="40" width="12" height="50" rx="1.2" fill="#3a314e" />
          <rect className="tc-wax-hi" x="24" y="40" width="3.8" height="50" fill="#5a4d75" />
          <rect className="tc-wax-sh" x="32" y="40" width="3" height="50" fill="#251e36" />

          {/* Concave molten wax rim with translucent subsurface light */}
          <ellipse className="tc-wax-rim" cx="29" cy="41.2" rx="6.2" ry="2.1" fill="#7d709e" />
          <ellipse className="tc-wax-cup" cx="29" cy="41.4" rx="4.6" ry="1.35" fill="#d2baff" opacity="0.68" />

          {/* Organic sculpted wax teardrops along candle flanks */}
          <path className="tc-drip-1" d="" fill="#6e608e" />
          <path className="tc-drip-2" d="" fill="#594c76" />
          <path className="tc-drip-3" d="" fill="#8274a6" opacity="0.82" />

          {/* Molten wax bead slowly gliding down during active burn */}
          <circle className="tc-bead" cx="24.2" cy="44" r="1.2" fill="#9283b8" opacity="0" />

          {/* Rising golden-violet alchemical wisps during Reforging Ceremony */}
          <circle className="tc-wisp-1" cx="24" cy="86" r="1.3" fill="#fff3c4" opacity="0" />
          <circle className="tc-wisp-2" cx="34" cy="84" r="1.15" fill="#d8b4fe" opacity="0" />
          <circle className="tc-wisp-3" cx="29" cy="87" r="1.05" fill="#ffe699" opacity="0" />

          {/* Charred wick & dying ember */}
          <rect className="tc-wick" x="28.1" y="36.8" width="1.8" height="3.4" rx="0.6" fill="#1e1528" />
          <circle className="tc-ember" cx="29" cy="37.2" r="1.3" fill="#ff7448" opacity="0" />

          {/* Natural fluid buoyant flame (anchored dynamically to current wick top) */}
          <g className="tc-flame-group">
            <circle className="tc-flame-halo" cx="29" cy="27" r="16" fill={`url(#${uid}-halo)`} />
            <path className="tc-flame-outer" d="" fill={`url(#${uid}-outer)`} />
            <path className="tc-flame-core" d="" fill={`url(#${uid}-inner)`} />
            <ellipse className="tc-flame-meniscus" cx="29" cy="36.6" rx="1.8" ry="0.9" fill="#f5feff" opacity="0.85" />
          </g>

          {/* Curling post-extinguish smoke wisp */}
          <path className="tc-smoke" d="" fill="none" stroke="#b6bfd6" strokeWidth="1.35" strokeLinecap="round" opacity="0" />

          {/* Forged Cast-Brass Candlestick Saucer, Fluted Stem & Pedestal Base */}
          <g shapeRendering="crispEdges">
            <rect x="17" y="90" width="24" height="3" fill="#c99f49" />
            <rect x="18" y="90" width="22" height="1.5" fill="#f5d989" />
            <rect x="20" y="93" width="18" height="2" fill="#7c5b20" />
            <rect x="25" y="95" width="8" height="6" fill="#9a742b" />
            <rect x="26" y="95" width="3" height="6" fill="#d9b259" />
            <rect x="20" y="101" width="18" height="3" fill="#c99f49" />
            <rect x="21" y="101" width="16" height="1" fill="#fff2c2" />
            <rect x="18" y="104" width="22" height="2" fill="#6b4d1a" />
          </g>
        </svg>
  );
}
