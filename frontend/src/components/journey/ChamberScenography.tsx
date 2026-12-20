import React, { useId } from 'react';
import { ArchiveChamberArt, type ArchiveMotif } from './ArchiveChamberArt';
import { AltarChamberArt, RiftChamberArt, SanctuaryChamberArt } from './PanoramicChamberArt';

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
  eventId?: string;
  motif?: string;
  domainTheme?: DomainVisualTheme;
}

const ARCHIVE_MOTIFS: Partial<Record<string, ArchiveMotif>> = {
  arquivo_dos_selos: 'seals',
  balanca_do_escriba: 'scales',
  espelho_cartografico: 'mirror',
  camara_do_oraculo_cego: 'oracle',
};

function archiveMotif(eventId: string, motif: string): ArchiveMotif {
  const knownMotif = ARCHIVE_MOTIFS[eventId];
  if (knownMotif) return knownMotif;
  return motif === 'seals' || motif === 'scales' || motif === 'mirror' ? motif : 'oracle';
}

export function EventScenographyArt({
  family,
  eventId = '',
  motif = 'oracle',
  domainTheme = 'emerald',
}: EventScenographyProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  switch (family) {
    case 'archive':
      return <ArchiveChamberArt uid={uid} domainTheme={domainTheme} motif={archiveMotif(eventId, motif)} />;
    case 'altar':
      return <AltarChamberArt uid={uid} domainTheme={domainTheme} motif={motif} />;
    case 'sanctuary':
      return <SanctuaryChamberArt uid={uid} motif={motif} />;
    case 'rift':
      return <RiftChamberArt uid={uid} motif={motif} />;
  }
}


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
