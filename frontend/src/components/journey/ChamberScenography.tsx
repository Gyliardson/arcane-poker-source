import React, { useId } from 'react';

export type EventVisualFamily = 'archive' | 'altar' | 'sanctuary' | 'rift';
export type DomainVisualTheme = 'emerald' | 'amber' | 'amethyst';

const DOMAIN_ACCENTS: Record<DomainVisualTheme, { primary: string; bright: string; deep: string; mist: string }> = {
  emerald: { primary: '#4be3a0', bright: '#a7f9d4', deep: '#0e352a', mist: '#4be3a0' },
  amber: { primary: '#f0be59', bright: '#ffe7a8', deep: '#3b240c', mist: '#f0be59' },
  amethyst: { primary: '#c77dff', bright: '#ebd0ff', deep: '#291246', mist: '#c77dff' },
};

/**
 * Portal-grade recessed walnut-and-brass alcove housing the hooded Arcane Merchant
 * balancing antique apothecary scales beside shelves of luminous phials and scrolls.
 */
export const MerchantPortraitArt: React.FC<{ className?: string }> = ({ className }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 180 120"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`mp-bg-${uid}`} cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stopColor="#3a2314" />
          <stop offset="0.58" stopColor="#1b110c" />
          <stop offset="1" stopColor="#090709" />
        </radialGradient>
        <radialGradient id={`mp-lantern-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.92" />
          <stop offset="0.4" stopColor="#f0b650" stopOpacity="0.42" />
          <stop offset="1" stopColor="#f09232" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`mp-brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4d78b" />
          <stop offset="0.5" stopColor="#b5832d" />
          <stop offset="1" stopColor="#6c4914" />
        </linearGradient>
        <linearGradient id={`mp-cloak-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1224" />
          <stop offset="0.6" stopColor="#110c19" />
          <stop offset="1" stopColor="#07050c" />
        </linearGradient>
        <clipPath id={`mp-arch-${uid}`}>
          <path d="M12 116 V48 C12 20 50 8 90 4 C130 8 168 20 168 48 V116 Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#mp-arch-${uid})`}>
        <rect x="0" y="0" width="180" height="120" fill={`url(#mp-bg-${uid})`} />

        {/* Back apothecary shelves with scrolls and luminous phials */}
        <g opacity="0.88">
          <rect x="16" y="42" width="148" height="3.5" fill="#2b190f" stroke="#5b3b20" strokeWidth="0.6" />
          <rect x="16" y="68" width="148" height="3.5" fill="#2b190f" stroke="#5b3b20" strokeWidth="0.6" />
          {/* Left shelf phials */}
          <rect className="merchant-art-phial-a" x="26" y="29" width="7" height="13" rx="2" fill="#185947" stroke="#5ef0b4" strokeWidth="0.8" />
          <rect className="merchant-art-phial-b" x="37" y="33" width="6" height="9" rx="2" fill="#632682" stroke="#d59bff" strokeWidth="0.7" />
          <rect x="24" y="56" width="16" height="5" rx="2" fill="#e0cea3" stroke="#8a6729" strokeWidth="0.6" />
          <rect x="26" y="62" width="14" height="5" rx="2" fill="#d4be8d" stroke="#8a6729" strokeWidth="0.6" />
          {/* Right shelf flasks and leather ledger */}
          <circle className="merchant-art-phial-b" cx="148" cy="37" r="5" fill="#5e1b2d" stroke="#f0a875" strokeWidth="0.8" />
          <rect x="146.5" y="29" width="3" height="5" fill="#d9b46c" />
          <rect x="135" y="53" width="8" height="15" rx="1" fill="#4f1c24" stroke="#c99f49" strokeWidth="0.7" />
          <rect x="145" y="55" width="7" height="13" rx="1" fill="#17443c" stroke="#c99f49" strokeWidth="0.7" />
        </g>

        {/* Dual hanging warm brass lanterns */}
        <g>
          <g className="merchant-art-lantern-l">
            <line x1="38" y1="4" x2="38" y2="24" stroke="#a67c32" strokeWidth="1.2" />
            <circle className="merchant-art-lantern-halo" cx="38" cy="28" r="22" fill={`url(#mp-lantern-${uid})`} />
            <path d="M34 24 H42 L41 33 H35 Z" fill="#fff2c2" stroke="#a67c32" strokeWidth="1" />
          </g>

          <g className="merchant-art-lantern-r">
            <line x1="142" y1="4" x2="142" y2="24" stroke="#a67c32" strokeWidth="1.2" />
            <circle className="merchant-art-lantern-halo" cx="142" cy="28" r="22" fill={`url(#mp-lantern-${uid})`} />
            <path d="M138 24 H146 L145 33 H139 Z" fill="#fff2c2" stroke="#a67c32" strokeWidth="1" />
          </g>
        </g>

        {/* Hooded Merchant silhouette with gold-trimmed collar */}
        <g>
          {/* Cloak shoulders */}
          <path
            d="M44 116 C46 82 64 66 90 66 C116 66 134 82 136 116 Z"
            fill={`url(#mp-cloak-${uid})`}
            stroke="#c99f49"
            strokeOpacity="0.65"
            strokeWidth="1.2"
          />
          {/* Embroidered gold stole */}
          <path
            d="M73 68 L84 114 M107 68 L96 114"
            stroke={`url(#mp-brass-${uid})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.82"
          />
          {/* Deep pointed hood */}
          <path
            d="M66 66 C66 42 75 26 90 22 C105 26 114 42 114 66 C105 70 75 70 66 66 Z"
            fill="#140d1e"
            stroke="#d4ac54"
            strokeOpacity="0.78"
            strokeWidth="1.3"
          />
          {/* Inner cowl shadow & calm luminous merchant eyes */}
          <ellipse cx="90" cy="48" rx="14" ry="15" fill="#050409" />
          <g className="merchant-art-eyes">
            <ellipse cx="84.5" cy="47.5" rx="2.4" ry="1.3" fill="#ffe9a6" />
            <ellipse cx="95.5" cy="47.5" rx="2.4" ry="1.3" fill="#ffe9a6" />
          </g>
          {/* Golden clasp brooch */}
          <path d="M90 68 L95 74 L90 80 L85 74 Z" fill={`url(#mp-brass-${uid})`} stroke="#fff2c2" strokeWidth="0.6" />
        </g>

        {/* Antique brass apothecary balance scales in foreground */}
        <g transform="translate(90 84)">
          <path d="M-8 24 L-5 20 H5 L8 24 Z" fill="#8f631d" stroke="#f0cf7b" strokeWidth="0.7" />
          <rect x="-2" y="-11" width="4" height="31" rx="1" fill="#c99f49" stroke="#6e4b14" strokeWidth="0.6" />
          <circle cx="0" cy="-12" r="3.4" fill="#181224" stroke="#f4d78b" strokeWidth="1.1" />
          <circle cx="0" cy="-12" r="1.3" fill="#fff3c4" />
          <g className="merchant-art-scale-beam">
            <path d="M-30 -6 Q-14 -11 0 -9 Q14 -11 30 -6" fill="none" stroke="#f4d78b" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="-28" cy="-6" r="1.5" fill="#fff3c4" />
            <circle cx="28" cy="-6" r="1.5" fill="#fff3c4" />
            {/* Left filigree pan holding faceted Arcane Shard */}
            <path d="M-28 -5 L-35 10 M-28 -5 L-28 10 M-28 -5 L-21 10" stroke="#c99f49" strokeWidth="0.75" opacity="0.88" />
            <path d="M-37 10 Q-28 18 -19 10 Z" fill="#b5832d" stroke="#fff2c2" strokeWidth="0.7" />
            <polygon points="-28,1 -23.5,8.5 -28,11.5 -32.5,8.5" fill="#ffe699" stroke="#fff8dc" strokeWidth="0.65" />
            {/* Right filigree pan holding Radiant Emerald Relic */}
            <path d="M28 -5 L21 10 M28 -5 L28 10 M28 -5 L35 10" stroke="#c99f49" strokeWidth="0.75" opacity="0.88" />
            <path d="M19 10 Q28 18 37 10 Z" fill="#b5832d" stroke="#fff2c2" strokeWidth="0.7" />
            <circle cx="28" cy="6.2" r="4.4" fill="#1a6b52" stroke="#7ef5c5" strokeWidth="0.9" />
            <polygon points="28,3.2 30.8,6.2 28,9.2 25.2,6.2" fill="#b4ffe0" />
          </g>
        </g>

        {/* Foreground polished walnut counter rim */}
        <rect x="0" y="108" width="180" height="12" fill="#26150d" />
        <line x1="8" y1="108" x2="172" y2="108" stroke="#d9b466" strokeOpacity="0.65" strokeWidth="1.4" />
      </g>

      {/* Carved brass-and-wood Gothic arch frame */}
      <path
        d="M12 116 V48 C12 20 50 8 90 4 C130 8 168 20 168 48 V116 Z"
        fill="none"
        stroke={`url(#mp-brass-${uid})`}
        strokeWidth="2.2"
      />
      <path d="M90 1 L95 7 L90 13 L85 7 Z" fill="#f3d689" />
    </svg>
  );
};

interface EventScenographyProps {
  family: EventVisualFamily;
  motif?: string;
  domainTheme?: DomainVisualTheme;
  className?: string;
}

/**
 * Architectural & atmospheric SVG scenography for Narrative Events.
 * Four distinct material families (Archive, Altar, Sanctuary, Rift) rendered
 * with Portal-grade Gothic moldings, multi-depth silhouettes, and volumetric light.
 */
export const EventScenographyArt: React.FC<EventScenographyProps> = ({
  family,
  motif = 'oracle',
  domainTheme = 'emerald',
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const accent = DOMAIN_ACCENTS[domainTheme] ?? DOMAIN_ACCENTS.emerald;

  if (family === 'archive') {
    return (
      <svg viewBox="0 0 420 260" className={className} aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id={`ea-bg-${uid}`} cx="0.5" cy="0.34" r="0.78">
            <stop offset="0" stopColor="#3c2614" />
            <stop offset="0.56" stopColor="#1b120c" />
            <stop offset="1" stopColor="#09070a" />
          </radialGradient>
          <linearGradient id={`ea-cone-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0bd" stopOpacity="0.46" />
            <stop offset="0.68" stopColor="#f0b650" stopOpacity="0.12" />
            <stop offset="1" stopColor="#f0b650" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`ea-page-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#f5e9ce" />
            <stop offset="0.48" stopColor="#e2cda0" />
            <stop offset="0.52" stopColor="#cbb27e" />
            <stop offset="1" stopColor="#f2e4c4" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="420" height="260" fill={`url(#ea-bg-${uid})`} />

        {/* Ribbed Gothic Library Archway */}
        <path d="M24 260 V98 C24 38 118 14 210 6 C302 14 396 38 396 98 V260" fill="none" stroke="#805a26" strokeOpacity="0.45" strokeWidth="10" />
        <path d="M36 260 V102 C36 48 122 24 210 16 C298 24 384 48 384 102 V260" fill="none" stroke="#d9b466" strokeOpacity="0.34" strokeWidth="1.6" />

        {/* Towering flanking bookshelves packed with leather tomes */}
        <g opacity="0.9">
          {/* Left Stack */}
          <rect x="26" y="72" width="84" height="176" fill="#170e09" stroke="#5c3c1e" strokeWidth="1.4" />
          {[104, 138, 172, 206].map((y) => (
            <g key={`ls-${y}`}>
              <rect x="28" y={y} width="80" height="4" fill="#3a2313" />
              <rect x="33" y={y - 24} width="9" height="24" fill="#5b1f27" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="44" y={y - 28} width="11" height="28" fill="#1b4338" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="57" y={y - 21} width="8" height="21" fill="#3a244f" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="67" y={y - 26} width="10" height="26" fill="#64411b" stroke="#e4c16f" strokeWidth="0.5" />
              <rect x="79" y={y - 23} width="12" height="23" fill="#232c48" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="93" y={y - 19} width="10" height="19" fill="#52261e" stroke="#c99f49" strokeWidth="0.5" />
            </g>
          ))}
          {/* Right Stack */}
          <rect x="310" y="72" width="84" height="176" fill="#170e09" stroke="#5c3c1e" strokeWidth="1.4" />
          {[104, 138, 172, 206].map((y) => (
            <g key={`rs-${y}`}>
              <rect x="312" y={y} width="80" height="4" fill="#3a2313" />
              <rect x="317" y={y - 26} width="10" height="26" fill="#22364a" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="329" y={y - 22} width="11" height="22" fill="#5c2128" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="342" y={y - 27} width="9" height="27" fill="#1b473a" stroke="#e4c16f" strokeWidth="0.5" />
              <rect x="353" y={y - 20} width="11" height="20" fill="#63401c" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="366" y={y - 25} width="10" height="25" fill="#3b2350" stroke="#c99f49" strokeWidth="0.5" />
              <rect x="378" y={y - 18} width="10" height="18" fill="#4f291c" stroke="#c99f49" strokeWidth="0.5" />
            </g>
          ))}
        </g>

        {/* Suspended Brass Astrolabe Armillary Sphere */}
        <g transform="translate(210 82)">
          <line x1="0" y1="-82" x2="0" y2="-34" stroke="#b98e3b" strokeWidth="1.8" />
          <circle r="34" fill="none" stroke="#d9b466" strokeWidth="1.6" opacity="0.72" />
          <ellipse rx="34" ry="13" fill="none" stroke="#f4d88c" strokeWidth="1.2" opacity="0.65" transform="rotate(-20)" />
          <ellipse rx="14" ry="34" fill="none" stroke={accent.primary} strokeWidth="1.1" opacity="0.56" transform="rotate(18)" />
          <circle r="5" fill={accent.bright} opacity="0.88" />
        </g>

        {/* Overhead Golden Lamp Beam */}
        <path d="M168 0 H252 L338 250 H82 Z" fill={`url(#ea-cone-${uid})`} />

        {/* Carved Walnut Reading Lectern & Open Illuminated Codex */}
        <g transform="translate(210 198)">
          {/* Lectern pedestal */}
          <path d="M-92 62 L-72 0 H72 L92 62 Z" fill="#23140c" stroke="#8f6729" strokeWidth="1.6" />
          <rect x="-80" y="-4" width="160" height="7" rx="2" fill="#3a2313" stroke="#d2aa56" strokeWidth="1" />
          {/* Open Parchment Folio */}
          <path d="M-66 -4 L-58 -36 Q-28 -44 0 -32 Q28 -44 58 -36 L66 -4 Q32 -12 0 -2 Q-32 -12 -66 -4 Z" fill={`url(#ea-page-${uid})`} stroke="#7c5b28" strokeWidth="1.2" />
          {/* Illuminated script lines & red wax seal */}
          <g stroke="#5e4321" strokeWidth="1.1" opacity="0.65">
            <line x1="-50" y1="-26" x2="-12" y2="-23" />
            <line x1="-52" y1="-20" x2="-14" y2="-17" />
            <line x1="-53" y1="-14" x2="-22" y2="-12" />
            <line x1="12" y1="-23" x2="48" y2="-26" />
            <line x1="14" y1="-17" x2="50" y2="-20" />
          </g>
          {/* Motif Accent Emblem */}
          {motif === 'scales' ? (
            <g transform="translate(32 -12)" stroke="#7c5416" strokeWidth="1.2" fill="none">
              <line x1="0" y1="-8" x2="0" y2="4" />
              <line x1="-9" y1="-5" x2="9" y2="-5" />
              <path d="M-12 0 Q-9 3 -6 0 M6 0 Q9 3 12 0" />
            </g>
          ) : (
            <circle cx="34" cy="-12" r="6.5" fill="#9c2231" stroke="#e39c57" strokeWidth="1" />
          )}
          {/* Brass Quill */}
          <path d="M48 -14 C62 -32 76 -48 84 -54 C76 -42 66 -26 52 -11 Z" fill="#f7eed7" stroke="#8a6729" strokeWidth="0.9" />
        </g>

        {/* Warm candle glows at lower corners */}
        <circle cx="88" cy="218" r="24" fill="#ffcf72" fillOpacity="0.16" />
        <circle cx="332" cy="218" r="24" fill="#ffcf72" fillOpacity="0.16" />
      </svg>
    );
  }

  if (family === 'altar') {
    return (
      <svg viewBox="0 0 860 205" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`al-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0a0e19" />
            <stop offset="0.58" stopColor="#171d2c" />
            <stop offset="1" stopColor="#080a10" />
          </linearGradient>
          <linearGradient id={`al-shaft-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={accent.bright} stopOpacity="0.34" />
            <stop offset="0.7" stopColor={accent.primary} stopOpacity="0.1" />
            <stop offset="1" stopColor={accent.primary} stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`al-brazier-${uid}`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff4c8" stopOpacity="0.9" />
            <stop offset="0.45" stopColor="#f09f3e" stopOpacity="0.4" />
            <stop offset="1" stopColor="#f09f3e" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="860" height="205" fill={`url(#al-bg-${uid})`} />

        {/* Perspective Basalt Floor Grid */}
        <g stroke={accent.primary} strokeOpacity="0.18" strokeWidth="1.2">
          <line x1="0" y1="158" x2="860" y2="158" />
          <line x1="0" y1="176" x2="860" y2="176" />
          {[-340, -230, -135, -60, 60, 135, 230, 340].map((dx) => (
            <line key={dx} x1={430 + dx * 0.4} y1="138" x2={430 + dx * 1.45} y2="205" />
          ))}
        </g>

        {/* Carved Basalt Colonnade Pillars with Gothic Moldings */}
        {[95, 210, 650, 765].map((x, idx) => (
          <g key={x} opacity={idx === 0 || idx === 3 ? 0.94 : 0.72}>
            <rect x={x - 24} y="0" width="48" height="174" fill="#1b202b" stroke="#3c465c" strokeWidth="1.3" />
            <line x1={x - 10} y1="6" x2={x - 10} y2="168" stroke="#0c0f16" strokeWidth="2.5" />
            <line x1={x + 10} y1="6" x2={x + 10} y2="168" stroke="#0c0f16" strokeWidth="2.5" />
            <rect x={x - 30} y="168" width="60" height="14" rx="2" fill="#232937" stroke="#56637d" strokeWidth="1" />
          </g>
        ))}

        {/* Nested Carved Gothic Pointed Arch (Portal-grade framing) */}
        <path d="M268 188 V86 C268 38 352 14 430 2 C508 14 592 38 592 86 V188" fill="none" stroke="#2c3549" strokeWidth="14" />
        <path d="M280 188 V90 C280 46 356 24 430 14 C504 24 580 46 580 90 V188" fill="none" stroke="#c99f49" strokeOpacity="0.46" strokeWidth="2" />
        <path d="M430 4 L438 15 L430 26 L422 15 Z" fill="#e6c473" />

        {/* Overhead Celestial Light Beam */}
        <path d="M366 0 H494 L568 195 H292 Z" fill={`url(#al-shaft-${uid})`} />

        {/* Twin Mineral Braziers */}
        {[312, 548].map((bx) => (
          <g key={bx} transform={`translate(${bx} 138)`}>
            <circle className="chamber-art-hearth-glow" cx="0" cy="-10" r="34" fill={`url(#al-brazier-${uid})`} />
            <path d="M-16 0 H16 L11 16 H-11 Z" fill="#292f3d" stroke="#a68139" strokeWidth="1.2" />
            <rect x="-7" y="16" width="14" height="34" fill="#1c212c" stroke="#465066" strokeWidth="1" />
            <path className="chamber-art-hearth-flame" d="M-8 0 Q0 -18 8 0 Q0 -6 -8 0 Z" fill="#ffd98a" />
          </g>
        ))}

        {/* Central Carved Basalt Monolith Altar & Floating Crystalline Seal */}
        <g transform="translate(430 148)">
          <rect x="-74" y="24" width="148" height="16" rx="2" fill="#1e2431" stroke="#626f89" strokeWidth="1.2" />
          <rect x="-56" y="6" width="112" height="18" rx="2" fill="#272f40" stroke="#c99f49" strokeOpacity="0.6" strokeWidth="1.3" />
          <rect x="-44" y="-12" width="88" height="18" rx="2" fill="#191f2c" stroke="#c99f49" strokeWidth="1.6" />
          {/* Glowing carved rune line */}
          <line x1="-28" y1="-3" x2="28" y2="-3" stroke={accent.primary} strokeWidth="2" opacity="0.85" />
          {/* Floating faceted crystalline seal */}
          <g className="chamber-art-rift-shard" transform="translate(0 -52)">
            <circle r="30" fill={accent.primary} fillOpacity="0.18" />
            <path d="M0 -24 L16 0 L0 24 L-16 0 Z" fill={accent.deep} stroke={accent.bright} strokeWidth="1.8" />
            <path d="M0 -14 L8 0 L0 14 L-8 0 Z" fill={accent.primary} opacity="0.86" />
            <circle r="3.5" fill="#ffffff" />
          </g>
        </g>
      </svg>
    );
  }

  if (family === 'sanctuary') {
    return (
      <svg viewBox="0 0 860 205" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id={`sn-bg-${uid}`} cx="0.5" cy="0.38" r="0.72">
            <stop offset="0" stopColor="#3b2619" />
            <stop offset="0.55" stopColor="#1d1411" />
            <stop offset="1" stopColor="#0b090b" />
          </radialGradient>
          <radialGradient id={`sn-fire-${uid}`} cx="0.5" cy="0.6" r="0.55">
            <stop offset="0" stopColor="#fff1bf" stopOpacity="0.95" />
            <stop offset="0.4" stopColor="#f0953c" stopOpacity="0.55" />
            <stop offset="1" stopColor="#b8421b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`sn-spring-${uid}`} cx="0.5" cy="0.48" r="0.58">
            <stop offset="0" stopColor="#94ffcf" stopOpacity="0.9" />
            <stop offset="0.5" stopColor="#2ea877" stopOpacity="0.65" />
            <stop offset="1" stopColor="#0a2e25" stopOpacity="0.95" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="860" height="205" fill={`url(#sn-bg-${uid})`} />

        {/* Timber Chapel Rafters & Cloister Masonry */}
        <g stroke="#563a24" strokeWidth="8" opacity="0.72">
          <line x1="40" y1="0" x2="180" y2="54" />
          <line x1="820" y1="0" x2="680" y2="54" />
          <line x1="150" y1="36" x2="710" y2="36" strokeWidth="6" />
        </g>

        {/* Left Stone Hearth Alcove with Warm Firelight */}
        <g transform="translate(175 130)">
          <path d="M-70 68 V-18 C-70 -64 -38 -84 0 -84 C38 -84 70 -64 70 -18 V68 Z" fill="#231a16" stroke="#76563b" strokeWidth="3" />
          <path d="M-50 64 V-12 C-50 -46 -26 -62 0 -62 C26 -62 50 -46 50 -12 V64 Z" fill="#120b09" />
          <circle className="chamber-art-hearth-glow" cx="0" cy="24" r="56" fill={`url(#sn-fire-${uid})`} />
          <path className="chamber-art-hearth-flame" d="M-22 52 Q-12 6 0 26 Q12 -6 22 52 Z" fill="#ffce73" opacity="0.92" />
          <path className="chamber-art-hearth-core" d="M-12 52 Q0 18 12 52 Z" fill="#fff5d1" />
        </g>

        {/* Central Cloister Arch & Emerald Healing Spring Basin */}
        <g transform="translate(450 132)">
          <path d="M-112 62 V-44 C-112 -96 -52 -118 0 -124 C52 -118 112 -96 112 -44 V62" fill="none" stroke="#806243" strokeWidth="8" opacity="0.65" />
          <path d="M-100 62 V-40 C-100 -88 -46 -108 0 -114 C46 -108 100 -88 100 -40 V62" fill="none" stroke="#d9b466" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Spring mist aura */}
          <ellipse cx="0" cy="26" rx="112" ry="38" fill="#4be3a0" fillOpacity="0.16" />
          {/* Dressed stone basin rim */}
          <ellipse cx="0" cy="34" rx="102" ry="30" fill="#2b2621" stroke="#b5945b" strokeWidth="2.4" />
          <ellipse cx="0" cy="32" rx="88" ry="22" fill={`url(#sn-spring-${uid})`} />
          {/* Concentric water ripples */}
          <ellipse className="chamber-art-spring-ripple-a" cx="0" cy="32" rx="58" ry="13" fill="none" stroke="#c8ffe7" strokeOpacity="0.58" strokeWidth="1.2" />
          <ellipse className="chamber-art-spring-ripple-b" cx="0" cy="32" rx="28" ry="6" fill="none" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="1.2" />
          {/* Carved Brass Sun/Cloister Crest above spring */}
          <g transform="translate(0 -46)">
            <circle r="20" fill="#182b24" stroke="#d9b466" strokeWidth="1.8" />
            <path className="chamber-art-star-crest" d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" fill="#9ff5cf" />
          </g>
        </g>

        {/* Right Votive Candle Niche */}
        <g transform="translate(705 144)">
          <path d="M-46 54 V-24 C-46 -56 -24 -70 0 -70 C24 -70 46 -56 46 -24 V54 Z" fill="#1e1714" stroke="#74573b" strokeWidth="2.4" />
          {[
            { x: -18, h: 28, flame: 'chamber-art-votive-flame' },
            { x: 0, h: 38, flame: 'chamber-art-votive-flame v2' },
            { x: 18, h: 24, flame: 'chamber-art-votive-flame v3' },
          ].map((c) => (
            <g key={c.x}>
              <circle className="chamber-art-votive-halo" cx={c.x} cy={22 - c.h} r="18" fill="#ffcf72" fillOpacity="0.22" />
              <rect x={c.x - 4} y={26 - c.h} width="8" height={c.h} rx="1.5" fill="#f3e6c8" />
              <ellipse className={c.flame} cx={c.x} cy={21 - c.h} rx="2.6" ry="5" fill="#fff3c4" />
            </g>
          ))}
        </g>
      </svg>
    );
  }

  // family === 'rift' (Fractured Veil Vault)
  return (
    <svg viewBox="0 0 860 205" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`rf-bg-${uid}`} cx="0.5" cy="0.45" r="0.72">
          <stop offset="0" stopColor="#2f1136" />
          <stop offset="0.52" stopColor="#160a1f" />
          <stop offset="1" stopColor="#07050c" />
        </radialGradient>
        <linearGradient id={`rf-crack-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0fb" />
          <stop offset="0.38" stopColor="#e879f9" />
          <stop offset="0.72" stopColor="#f43f5e" />
          <stop offset="1" stopColor="#6b1038" />
        </linearGradient>
        <radialGradient id={`rf-glow-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f43f5e" stopOpacity="0.42" />
          <stop offset="0.5" stopColor="#a855f7" stopOpacity="0.2" />
          <stop offset="1" stopColor="#a855f7" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="860" height="205" fill={`url(#rf-bg-${uid})`} />

      {/* Outer Carved Gothic Stone Colonnade Framing the Fractured Vault */}
      <g fill="#120d1f" stroke="#7c5a9c" strokeOpacity="0.62" strokeWidth="1.3">
        <path d="M44 205 V38 L108 12 L124 38 V205 Z" />
        <path d="M816 205 V38 L752 12 L736 38 V205 Z" />
        <line x1="68" y1="36" x2="68" y2="205" stroke="#c99f49" strokeOpacity="0.34" strokeWidth="1.1" />
        <line x1="792" y1="36" x2="792" y2="205" stroke="#c99f49" strokeOpacity="0.34" strokeWidth="1.1" />
      </g>

      {/* Shattered Gothic Arch Stones & Brass Molding Fragments suspended across the void */}
      <g fill="#1b132b" stroke="#8b5bb0" strokeWidth="1.4" opacity="0.92">
        <path d="M126 205 L126 68 L184 34 L196 86 L164 122 L164 205 Z" />
        <path d="M734 205 L734 68 L676 34 L664 86 L696 122 L696 205 Z" />
        {/* Carved broken arch brass ribs */}
        <path d="M184 34 Q256 14 328 24" fill="none" stroke="#c99f49" strokeOpacity="0.52" strokeWidth="2.2" strokeDasharray="16 8" />
        <path d="M676 34 Q604 14 532 24" fill="none" stroke="#c99f49" strokeOpacity="0.52" strokeWidth="2.2" strokeDasharray="16 8" />
        {/* Floating fractured masonry blocks */}
        <polygon points="236,46 284,30 294,60 248,72" />
        <polygon points="576,34 626,50 614,76 566,62" />
        <polygon points="204,128 242,114 250,142 214,152" />
        <polygon points="614,118 656,130 646,154 608,144" />
      </g>

      {/* Faceted Floating Amethyst Shards */}
      <g opacity="0.88">
        <polygon className="chamber-art-rift-shard" points="296,94 312,72 322,96 306,118" fill="#5e248a" stroke="#f0abfc" strokeWidth="1.1" />
        <polygon className="chamber-art-rift-shard s2" points="564,88 548,68 538,94 554,116" fill="#5e248a" stroke="#f0abfc" strokeWidth="1.1" />
        <polygon className="chamber-art-rift-shard" points="348,144 358,128 366,148 354,162" fill="#3b1b60" stroke="#c99f49" strokeWidth="1" />
        <polygon className="chamber-art-rift-shard s2" points="512,140 502,124 494,146 506,160" fill="#3b1b60" stroke="#c99f49" strokeWidth="1" />
      </g>

      {/* Concentric Dimensional Veil Ripples & Volumetric Rift Glow */}
      <ellipse className="chamber-art-rift-glow" cx="430" cy="102" rx="220" ry="92" fill={`url(#rf-glow-${uid})`} />
      <ellipse className="chamber-art-rift-ring" cx="430" cy="102" rx="142" ry="66" fill="none" stroke="#d88be8" strokeOpacity="0.28" strokeWidth="1.2" strokeDasharray="6 6" />
      <ellipse className="chamber-art-rift-ring" cx="430" cy="102" rx="94" ry="44" fill="none" stroke="#f6de97" strokeOpacity="0.24" strokeWidth="1" />

      {/* Jagged Dimensional Veil Fissure */}
      <path
        d="M442 4 L412 48 L454 84 L400 128 L440 162 L418 202 L448 164 L474 118 L434 82 L470 42 Z"
        fill={`url(#rf-crack-${uid})`}
        opacity="0.95"
      />
      <path
        d="M438 12 L422 50 L448 84 L412 126 L436 162 L426 194"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.4"
        opacity="0.92"
      />
      {/* Secondary lightning energy veins */}
      <path d="M412 48 L348 64 L322 76 M454 84 L524 70 L548 80 M400 128 L334 144 M468 120 L536 138" stroke="#f5d0fe" strokeOpacity="0.62" strokeWidth="1.35" fill="none" />

      {/* Drifting Ember, Gold & Amethyst Motes */}
      <g className="chamber-art-rift-motes" fill="#ffe4f7" opacity="0.8">
        <circle cx="318" cy="52" r="2.2" />
        <circle cx="364" cy="112" r="1.8" />
        <circle cx="512" cy="48" r="2.1" />
        <circle cx="548" cy="104" r="2.4" />
        <circle cx="486" cy="158" r="1.9" />
        <circle cx="378" cy="166" r="1.6" />
        <circle cx="268" cy="96" r="1.5" fill="#f6de97" />
        <circle cx="592" cy="102" r="1.5" fill="#f6de97" />
      </g>
    </svg>
  );
};

/**
 * Shattered Seal Monumental Arch for Act Completion:
 * Depicts the defeated Guardian's circular seal split cleanly in two across a
 * carved Gothic threshold opening onto the unmistakable horizon of the next domain.
 */
export const ActSealArchArt: React.FC<{ nextTheme: DomainVisualTheme; className?: string }> = ({
  nextTheme,
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const accent = DOMAIN_ACCENTS[nextTheme] ?? DOMAIN_ACCENTS.amber;
  return (
    <svg viewBox="0 0 280 144" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`as-sky-${uid}`} cx="0.5" cy="0.62" r="0.66">
          <stop offset="0" stopColor="#fff7d4" stopOpacity="0.92" />
          <stop offset="0.32" stopColor={accent.bright} stopOpacity="0.64" />
          <stop offset="0.66" stopColor={accent.primary} stopOpacity="0.28" />
          <stop offset="1" stopColor="#090d19" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`as-brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2c2" />
          <stop offset="0.45" stopColor="#d4aa52" />
          <stop offset="1" stopColor="#7a5418" />
        </linearGradient>
        <linearGradient id={`as-crack-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="0.5" stopColor={accent.bright} stopOpacity="0.88" />
          <stop offset="1" stopColor={accent.primary} stopOpacity="0" />
        </linearGradient>
        <clipPath id={`as-clip-${uid}`}>
          <path d="M46 136 V64 C46 27 100 11 140 6 C180 11 234 27 234 64 V136 Z" />
        </clipPath>
      </defs>

      {/* Outer carved masonry backdrop */}
      <rect x="0" y="0" width="280" height="144" fill="#090c16" />
      <g fill="#121726" stroke="#36415c" strokeOpacity="0.55" strokeWidth="1">
        <rect x="10" y="16" width="26" height="120" rx="1" />
        <rect x="244" y="16" width="26" height="120" rx="1" />
        <line x1="23" y1="24" x2="23" y2="132" stroke="#c99f49" strokeOpacity="0.26" />
        <line x1="257" y1="24" x2="257" y2="132" stroke="#c99f49" strokeOpacity="0.26" />
      </g>

      <g clipPath={`url(#as-clip-${uid})`}>
        {/* Luminous sky of the next domain */}
        <rect x="40" y="0" width="200" height="144" fill={`url(#as-sky-${uid})`} />

        {/* Domain-specific unmistakable horizon architecture */}
        {nextTheme === 'amber' && (
          <g opacity="0.82">
            {/* Distant Amber Observatory dome & graduated astrolabe arcs */}
            <circle cx="140" cy="78" r="54" fill="none" stroke="#fff0bd" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="5 5" />
            <ellipse cx="140" cy="78" rx="68" ry="18" fill="none" stroke="#f0be59" strokeOpacity="0.4" strokeWidth="1.1" transform="rotate(-12 140 78)" />
            <path d="M54 112 L72 78 L86 92 L106 84 C112 64 124 54 140 54 C156 54 168 64 174 84 L194 92 L208 78 L226 112 Z" fill="#2b1b0a" opacity="0.72" />
            <line x1="140" y1="42" x2="140" y2="56" stroke="#ffe7a8" strokeWidth="1.4" />
            <circle cx="140" cy="41" r="2.6" fill="#fff5cc" />
          </g>
        )}

        {nextTheme === 'amethyst' && (
          <g opacity="0.84">
            {/* Distant Amethyst Abyss jagged crystal monolith spires */}
            <polygon points="54,116 74,56 92,102 112,68 124,104 156,104 168,68 188,102 206,56 226,116" fill="#210d38" opacity="0.78" />
            <polyline points="74,56 84,82 74,108" fill="none" stroke="#ebd0ff" strokeOpacity="0.42" strokeWidth="1" />
            <polyline points="206,56 196,82 206,108" fill="none" stroke="#ebd0ff" strokeOpacity="0.42" strokeWidth="1" />
            <circle cx="94" cy="36" r="1.4" fill="#fff2ff" />
            <circle cx="186" cy="34" r="1.5" fill="#fff2ff" />
            <circle cx="140" cy="24" r="1.8" fill="#ebd0ff" />
          </g>
        )}

        {nextTheme === 'emerald' && (
          <g opacity="0.82">
            {/* Distant Emerald Cloister twin lantern towers & cloister arches */}
            <path d="M52 114 V74 L74 56 L96 74 V114 M184 114 V74 L206 56 L228 74 V114" fill="#0d2b22" opacity="0.78" />
            <path d="M96 114 V86 C96 72 118 66 140 66 C162 66 184 72 184 86 V114 Z" fill="#10362a" opacity="0.65" />
          </g>
        )}

        {/* Perspective Stone Threshold Stairs leading through the portal */}
        <g>
          <polygon points="104,104 176,104 222,138 58,138" fill="#171b29" opacity="0.88" />
          <polygon points="112,104 168,104 202,138 78,138" fill={accent.primary} fillOpacity="0.22" />
          <line x1="94" y1="114" x2="186" y2="114" stroke="#c99f49" strokeOpacity="0.42" strokeWidth="1.2" />
          <line x1="80" y1="125" x2="200" y2="125" stroke="#c99f49" strokeOpacity="0.52" strokeWidth="1.3" />
          <line x1="140" y1="104" x2="140" y2="138" stroke="#fff7d6" strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="3 5" />
        </g>

        {/* Central vertical light seam escaping through the shattered Guardian Seal */}
        <path className="act-arch-crack-beam" d="M137 28 L143 28 L147 96 L133 96 Z" fill={`url(#as-crack-${uid})`} opacity="0.72" />

        {/* Shattered Circular Guardian Seal — cleanly parted left & right halves with cracked crown */}
        <g transform="translate(140 64)">
          {/* Left parted semicircular half of the Guardian Seal */}
          <g className="act-arch-seal-half-l" transform="translate(-5 -1) rotate(-7)">
            <path
              d="M -2 -26 A 26 26 0 1 0 -2 26 L 2 14 L -3 4 L 3 -8 Z"
              fill="#261614"
              stroke={`url(#as-brass-${uid})`}
              strokeWidth="2.4"
            />
            <path
              d="M -4 -20 A 20 20 0 1 0 -4 20"
              fill="none"
              stroke="#c99f49"
              strokeOpacity="0.55"
              strokeWidth="1.1"
            />
            {/* Left half of etched Guardian Crown */}
            <path d="M -15 7 L -17 -5 L -9 1 L -4 -9 L -3 7 Z" fill="#f0cf7b" opacity="0.86" />
          </g>

          {/* Right parted semicircular half of the Guardian Seal */}
          <g className="act-arch-seal-half-r" transform="translate(5 1) rotate(7)">
            <path
              d="M 2 -26 A 26 26 0 1 1 2 26 L -2 14 L 3 4 L -3 -8 Z"
              fill="#261614"
              stroke={`url(#as-brass-${uid})`}
              strokeWidth="2.4"
            />
            <path
              d="M 4 -20 A 20 20 0 1 1 4 20"
              fill="none"
              stroke="#c99f49"
              strokeOpacity="0.55"
              strokeWidth="1.1"
            />
            {/* Right half of etched Guardian Crown */}
            <path d="M 15 7 L 17 -5 L 9 1 L 4 -9 L 3 7 Z" fill="#f0cf7b" opacity="0.86" />
          </g>

          {/* Crisp radiant fracture line & liberated golden sparks */}
          <polyline
            points="0,-29 -3,-10 3,3 -2,15 0,29"
            fill="none"
            stroke="#fffdf0"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle className="act-arch-spark" cx="-10" cy="-29" r="1.6" fill="#fff5cc" />
          <circle className="act-arch-spark sp2" cx="12" cy="-26" r="1.8" fill={accent.bright} />
          <circle className="act-arch-spark sp3" cx="-13" cy="27" r="1.4" fill={accent.bright} />
          <circle className="act-arch-spark sp4" cx="11" cy="28" r="1.5" fill="#fff5cc" />
        </g>
      </g>

      {/* Carved Gothic Stone & Brass Portal Arch Frame */}
      <path d="M46 136 V64 C46 27 100 11 140 6 C180 11 234 27 234 64 V136" fill="none" stroke={`url(#as-brass-${uid})`} strokeWidth="2.8" />
      <path d="M38 138 V62 C38 22 96 6 140 1 C184 6 242 22 242 62 V138" fill="none" stroke="#627094" strokeOpacity="0.56" strokeWidth="1.5" />
      {/* Keystone Diamond */}
      <path d="M140 0 L147 9 L140 18 L133 9 Z" fill="#f6de97" stroke="#7a5418" strokeWidth="0.8" />
      {/* Threshold Sill */}
      <rect x="24" y="135" width="232" height="7" rx="1.5" fill="#1a2032" stroke="#c99f49" strokeWidth="1.1" />
    </svg>
  );
};

/**
 * Bespoke Faceted Arcane Shards Cluster for Provisions Voucher reward cards.
 */
export const VoucherShardsArt: React.FC<{ size?: number }> = ({ size = 56 }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`vs-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.45" stopColor="#e8b853" />
          <stop offset="1" stopColor="#8c5e14" />
        </linearGradient>
        <linearGradient id={`vs-jade-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b9ffe0" />
          <stop offset="0.5" stopColor="#3ad190" />
          <stop offset="1" stopColor="#12523a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="34" r="24" fill="#d9a542" fillOpacity="0.16" />
      {/* Left tilted shard */}
      <polygon points="18,46 12,26 24,18 28,44" fill={`url(#vs-jade-${uid})`} stroke="#7bf0bc" strokeWidth="1.2" />
      {/* Right tilted shard */}
      <polygon points="46,48 52,28 40,20 36,46" fill={`url(#vs-gold-${uid})`} stroke="#ffe8a6" strokeWidth="1.2" />
      {/* Center hero golden crystal */}
      <polygon points="32,8 44,28 38,52 26,52 20,28" fill={`url(#vs-gold-${uid})`} stroke="#fff6d4" strokeWidth="1.5" />
      <polygon points="32,8 37,28 32,48 27,28" fill="#fff7d6" opacity="0.45" />
    </svg>
  );
};

export type ChoiceRiskTone = 'safe' | 'cost' | 'danger' | 'mystery';

/**
 * Engraved octagonal arcane seal communicating semantic choice risk (HF-08 & HF-09):
 * replaces plain colored dots with bespoke heraldic symbols per risk polarity.
 */
export const ChoiceRiskSeal: React.FC<{
  risk: ChoiceRiskTone;
  onParchment?: boolean;
  size?: number;
}> = ({ risk, onParchment = false, size = 30 }) => {
  const uid = useId().replace(/:/g, '');
  const palette: Record<ChoiceRiskTone, { bg1: string; bg2: string; rim: string; glyph: string; hi: string }> = {
    safe: { bg1: '#23825f', bg2: '#0b3526', rim: onParchment ? '#7d5a1c' : '#7ef2be', glyph: '#d7ffec', hi: '#8df7c8' },
    cost: { bg1: '#b88324', bg2: '#4d3109', rim: onParchment ? '#7a5214' : '#f4d37c', glyph: '#fff5d1', hi: '#ffe599' },
    danger: { bg1: '#a62238', bg2: '#440a16', rim: onParchment ? '#7c3224' : '#f78395', glyph: '#ffe2e6', hi: '#ffb3bf' },
    mystery: { bg1: '#7534a8', bg2: '#2d0f4c', rim: onParchment ? '#633c7c' : '#d89eff', glyph: '#f6e4ff', hi: '#e7c2ff' },
  };
  const p = palette[risk] ?? palette.safe;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`vh-risk-seal risk-${risk} ${onParchment ? 'on-parchment' : ''}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`crs-bg-${uid}`} cx="0.36" cy="0.28" r="0.78">
          <stop offset="0" stopColor={p.bg1} />
          <stop offset="1" stopColor={p.bg2} />
        </radialGradient>
      </defs>
      {/* Outer octagonal brass-rimmed seal */}
      <polygon
        points="10,2 22,2 30,10 30,22 22,30 10,30 2,22 2,10"
        fill={`url(#crs-bg-${uid})`}
        stroke={p.rim}
        strokeWidth="1.6"
      />
      <polygon
        points="11.2,4.5 20.8,4.5 27.5,11.2 27.5,20.8 20.8,27.5 11.2,27.5 4.5,20.8 4.5,11.2"
        fill="none"
        stroke={p.hi}
        strokeOpacity="0.36"
        strokeWidth="0.9"
      />
      {risk === 'safe' && (
        /* Sanctuary ward shield with inner 4-point star */
        <g>
          <path d="M16 7.5 L22.5 10.4 V16.2 C22.5 20.4 19.6 23.2 16 24.8 C12.4 23.2 9.5 20.4 9.5 16.2 V10.4 Z" fill="none" stroke={p.glyph} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16 11.2 L17.4 14.6 L20.8 16 L17.4 17.4 L16 20.8 L14.6 17.4 L11.2 16 L14.6 14.6 Z" fill={p.glyph} />
        </g>
      )}
      {risk === 'cost' && (
        /* Faceted Arcane Shard over balanced beam */
        <g>
          <polygon points="16,7.4 20.4,14.8 16,22.2 11.6,14.8" fill={p.glyph} fillOpacity="0.24" stroke={p.glyph} strokeWidth="1.45" strokeLinejoin="round" />
          <line x1="16" y1="8.8" x2="16" y2="20.8" stroke={p.hi} strokeWidth="1.1" />
          <line x1="9.2" y1="24.2" x2="22.8" y2="24.2" stroke={p.glyph} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}
      {risk === 'danger' && (
        /* Fractured Crimson Flame / Thorn Sigil */
        <g>
          <path d="M16 7.4 C18.8 11.2 22 13.8 22 18.1 C22 21.6 19.3 24.4 16 24.4 C12.7 24.4 10 21.6 10 18.1 C10 14.2 13.2 11.2 16 7.4 Z" fill={p.glyph} fillOpacity="0.18" stroke={p.glyph} strokeWidth="1.5" strokeLinejoin="round" />
          <polyline points="16,11.2 14.4,15.6 17.6,17.2 15.6,22" fill="none" stroke={p.glyph} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {risk === 'mystery' && (
        /* Veiled Arcane Eye & Eclipse Arc */
        <g>
          <path d="M8.2 16 C10.6 11.8 13.2 10.2 16 10.2 C18.8 10.2 21.4 11.8 23.8 16 C21.4 20.2 18.8 21.8 16 21.8 C13.2 21.8 10.6 20.2 8.2 16 Z" fill={p.glyph} fillOpacity="0.14" stroke={p.glyph} strokeWidth="1.45" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="3" fill={p.glyph} />
          <circle cx="17.1" cy="15.2" r="1.1" fill={p.bg2} />
        </g>
      )}
    </svg>
  );
};

/**
 * Engraved Next-Domain Heraldic Watermark Crest for Travel Grimoire Folio (HF-11)
 * and Cartographer's Parchment Compass Watermark for Map Dossier (HF-04).
 */
export const DomainWatermarkCrest: React.FC<{ theme: DomainVisualTheme; className?: string }> = ({
  theme,
  className,
}) => (
  <svg viewBox="0 0 180 180" className={className} aria-hidden="true" focusable="false">
    {theme === 'amber' && (
      /* Observatorio de Ambar — Graduated Celestial Astrolabe */
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <circle cx="90" cy="90" r="76" strokeWidth="1.8" strokeDasharray="6 4" opacity="0.65" />
        <circle cx="90" cy="90" r="64" strokeWidth="2.2" />
        <circle cx="90" cy="90" r="46" strokeWidth="1.3" opacity="0.72" />
        <ellipse cx="90" cy="90" rx="70" ry="24" strokeWidth="1.5" transform="rotate(-24 90 90)" />
        <ellipse cx="90" cy="90" rx="70" ry="24" strokeWidth="1.5" transform="rotate(24 90 90)" />
        <line x1="90" y1="8" x2="90" y2="172" strokeWidth="1.2" opacity="0.6" />
        <line x1="8" y1="90" x2="172" y2="90" strokeWidth="1.2" opacity="0.6" />
        <path d="M90 54 L99 81 L126 90 L99 99 L90 126 L81 99 L54 90 L81 81 Z" fill="currentColor" fillOpacity="0.16" strokeWidth="1.8" />
        <circle cx="90" cy="90" r="7" fill="currentColor" />
      </g>
    )}
    {theme === 'amethyst' && (
      /* Abismo de Ametista — Fractured Veil Seal & Monolith Shards */
      <g fill="none" stroke="currentColor" strokeLinejoin="round">
        <polygon points="90,12 146,34 168,90 146,146 90,168 34,146 12,90 34,34" strokeWidth="2" />
        <polygon points="90,28 134,46 152,90 134,134 90,152 46,134 28,90 46,46" strokeWidth="1.3" strokeDasharray="8 5" opacity="0.75" />
        <path d="M90 20 L78 66 L102 88 L76 122 L90 160" strokeWidth="2.8" />
        <polygon points="90,52 114,90 90,128 66,90" fill="currentColor" fillOpacity="0.14" strokeWidth="1.8" />
        <polygon points="44,68 58,90 44,112 34,90" fill="currentColor" fillOpacity="0.18" strokeWidth="1.2" />
        <polygon points="136,68 146,90 136,112 122,90" fill="currentColor" fillOpacity="0.18" strokeWidth="1.2" />
      </g>
    )}
    {theme === 'emerald' && (
      /* Claustro de Esmeralda — 8-Point Gothic Cloister Compass Rose */
      <g fill="none" stroke="currentColor" strokeLinejoin="round">
        <circle cx="90" cy="90" r="74" strokeWidth="2" />
        <circle cx="90" cy="90" r="62" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.75" />
        <path d="M90 16 L104 76 L164 90 L104 104 L90 164 L76 104 L16 90 L76 76 Z" fill="currentColor" fillOpacity="0.16" strokeWidth="1.9" />
        <path d="M38 38 L84 78 L142 38 L102 84 L142 142 L96 102 L38 142 L78 96 Z" strokeWidth="1.3" opacity="0.7" />
        <circle cx="90" cy="90" r="14" strokeWidth="1.8" />
        <circle cx="90" cy="90" r="5" fill="currentColor" />
      </g>
    )}
  </svg>
);

export function MerchantWaxSeal({ onParchment, label }: { onParchment: boolean; label: string }) {
  const gradientId = useId();
  const rim = onParchment ? '#7a2520' : '#f0cf7b';
  const waxA = onParchment ? '#9e2531' : '#b8293b';
  const waxB = onParchment ? '#541019' : '#63111f';
  return (
    <span className={onParchment ? 'merchant-wax-seal on-parchment' : 'merchant-wax-seal'} aria-hidden="true">
      <svg width="62" height="62" viewBox="0 0 64 64" focusable="false">
        <defs>
          <radialGradient id={gradientId} cx="38%" cy="32%" r="72%">
            <stop offset="0%" stopColor={waxA} />
            <stop offset="100%" stopColor={waxB} />
          </radialGradient>
        </defs>
        {/* Irregular organic molten wax edge */}
        <path d="M32 3 C39 3 43 7 49 9 C55 11 58 17 60 24 C62 31 59 38 57 44 C55 50 49 56 42 59 C35 62 28 61 21 58 C14 55 8 50 6 43 C4 36 4 28 7 21 C10 14 16 8 23 5 C26 4 29 3 32 3 Z"
          fill={'url(#' + gradientId + ')'} stroke={rim} strokeWidth="1.3" />
        {/* Inner stamped brass impression ring */}
        <circle cx="32" cy="32" r="21" fill="none" stroke="rgba(255,235,190,0.48)" strokeWidth="1.2" strokeDasharray="3 2" />
        <circle cx="32" cy="32" r="17.5" fill="none" stroke="rgba(255,243,205,0.34)" strokeWidth="0.9" />
        {/* Crisp central heraldic diamond & check */}
        <polygon points="32,18 37,24 32,30 27,24" fill="rgba(255,243,196,0.22)" stroke="#fff3c4" strokeWidth="1.1" />
        <text x="32" y="42" textAnchor="middle" fill="#fff3c4" fontFamily="Cinzel, serif" fontSize="7.4" fontWeight="700" letterSpacing="0.7">{label}</text>
      </svg>
    </span>
  );
}
