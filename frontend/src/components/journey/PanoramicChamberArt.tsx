// Vector art transferred from the approved narrative chambers handoff (5a8f1f4).
import { Fragment } from 'react';
import type { DomainVisualTheme } from './ChamberScenography';

const DOMAIN_ACCENTS: Record<DomainVisualTheme, { primary: string; bright: string; deep: string }> = {
  emerald: { primary: '#4be3a0', bright: '#a7f9d4', deep: '#0e352a' },
  amber: { primary: '#f0be59', bright: '#ffe7a8', deep: '#3b240c' },
  amethyst: { primary: '#c77dff', bright: '#ebd0ff', deep: '#291246' },
};

export function AltarChamberArt(params: { uid: string; domainTheme: DomainVisualTheme; motif: string }) {
  const { uid, domainTheme, motif } = params;
  const accent = DOMAIN_ACCENTS[domainTheme] ?? DOMAIN_ACCENTS.emerald;

  const pillars = [95, 210, 650, 765].map((x, idx) => {
    const innerFace = x < 430 ? x + 22 : x - 24;
    const opacity = idx === 0 || idx === 3 ? 0.96 : 0.78;
    return (
      <Fragment key={x}>
        <g opacity={opacity}>
          {/* Carved basalt shaft with bevel & masonry joints */}
          <rect x={x - 24} y="0" width="48" height="172" fill={`url(#al-pillar-${uid})`} stroke="#3e4860" strokeWidth="1.2" />
          <line x1={x - 12} y1="14" x2={x - 12} y2="164" stroke="#090c14" strokeWidth="2.4" />
          <line x1={x} y1="14" x2={x} y2="164" stroke="#090c14" strokeWidth="2" opacity="0.72" />
          <line x1={x + 12} y1="14" x2={x + 12} y2="164" stroke="#090c14" strokeWidth="2.4" />
          {/* Stone block seams */}
          <line x1={x - 24} y1="54" x2={x + 24} y2="54" stroke="#090c14" strokeOpacity="0.55" strokeWidth="1" />
          <line x1={x - 24} y1="112" x2={x + 24} y2="112" stroke="#090c14" strokeOpacity="0.55" strokeWidth="1" />
          {/* Capital & base plinth */}
          <path d={`M${x - 30} 0 H${x + 30} L${x + 25} 14 H${x - 25} Z`} fill="#232a3a" stroke="#62708f" strokeWidth="1" />
          <rect x={x - 28} y="14" width="56" height="3" fill="#c99f49" fillOpacity="0.45" />
          <rect x={x - 32} y="168" width="64" height="14" rx="1.5" fill="#222836" stroke="#63708d" strokeWidth="1.1" />
          <line x1={x - 29} y1="170" x2={x + 29} y2="170" stroke="#c99f49" strokeOpacity="0.38" strokeWidth="0.9" />
          {/* Warm brazier bounce rim light on inner edge */}
          <rect x={innerFace} y="16" width="3" height="150" fill="#f0b85c" opacity="0.18" />
        </g>
      </Fragment>
    );
  });

  const floatingCrest = (
    <>
      {/* Floating Faceted Crystalline Seal (outer translate separated from VPL-07 .chamber-art-rift-shard) */}
      <g transform="translate(0 -54)">
        <g className="chamber-art-rift-shard">
          <circle r="32" fill={accent.primary} fillOpacity="0.2" />
          <circle r="24" fill="none" stroke={accent.bright} strokeOpacity="0.34" strokeWidth="0.9" strokeDasharray="4 3" />
          <path d="M0 -25 L16 0 L0 25 L-16 0 Z" fill={accent.deep} stroke={accent.bright} strokeWidth="1.8" />
          <path d="M0 -15 L8.5 0 L0 15 L-8.5 0 Z" fill={accent.primary} opacity="0.88" />
          <line x1="0" y1="-22" x2="0" y2="22" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="0.8" />
          <circle r="3.5" fill="#ffffff" />
        </g>
      </g>
    </>
  );

  return (
    <svg
      viewBox="0 0 860 205"
      preserveAspectRatio="xMidYMid slice"
      className="vh-event-diorama-svg nc-chamber-svg nc-altar"
      data-nc-family="altar"
      data-nc-motif={motif}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`al-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#090d18" />
          <stop offset="0.56" stopColor="#161d2e" />
          <stop offset="1" stopColor="#07090f" />
        </linearGradient>
        <linearGradient id={`al-pillar-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#131722" />
          <stop offset="0.42" stopColor="#222938" />
          <stop offset="1" stopColor="#11151f" />
        </linearGradient>
        <linearGradient id={`al-shaft-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={accent.bright} stopOpacity="0.32" />
          <stop offset="0.65" stopColor={accent.primary} stopOpacity="0.1" />
          <stop offset="1" stopColor={accent.primary} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`al-floor-pool-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={accent.bright} stopOpacity="0.28" />
          <stop offset="0.6" stopColor={accent.primary} stopOpacity="0.08" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`al-brazier-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff5cc" stopOpacity="0.94" />
          <stop offset="0.42" stopColor="#f09f3e" stopOpacity="0.46" />
          <stop offset="1" stopColor="#d45217" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`al-brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2c2" />
          <stop offset="0.5" stopColor="#c99f49" />
          <stop offset="1" stopColor="#6b4814" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="860" height="205" fill={`url(#al-bg-${uid})`} />

      {/* Recessed perspective stone floor with brass compass ring & specular pool */}
      <g>
        <rect x="0" y="144" width="860" height="61" fill="#0d1019" opacity="0.72" />
        <ellipse cx="430" cy="182" rx="220" ry="26" fill={`url(#al-floor-pool-${uid})`} />
        <g stroke={accent.primary} strokeOpacity="0.2" strokeWidth="1.15">
          <line x1="0" y1="156" x2="860" y2="156" />
          <line x1="0" y1="174" x2="860" y2="174" />
          <line x1="0" y1="194" x2="860" y2="194" />
          {[-340, -230, -135, -60, 60, 135, 230, 340].map((dx) => (
            <Fragment key={dx}>
              <line x1={430 + dx * 0.4} y1="140" x2={430 + dx * 1.48} y2="205" />
            </Fragment>
          ))}
        </g>
        <ellipse
          cx="430"
          cy="176"
          rx="132"
          ry="18"
          fill="none"
          stroke="#c99f49"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="6 4"
        />
      </g>

      {/* Carved Basalt Colonnade Pillars */}
      {pillars}

      {/* Guardian Sentinel Banners (Vigilia motif) */}

      {/* Nested Carved Gothic Pointed Arch with Voussoir Details */}
      <path d="M262 192 V86 C262 34 348 12 430 1 C512 12 598 34 598 86 V192" fill="none" stroke="#222a3c" strokeWidth="18" />
      <path d="M268 190 V86 C268 38 352 14 430 3 C508 14 592 38 592 86 V190" fill="none" stroke="#36425c" strokeWidth="6" />
      <path
        d="M280 190 V90 C280 46 356 24 430 14 C504 24 580 46 580 90 V190"
        fill="none"
        stroke={`url(#al-brass-${uid})`}
        strokeOpacity="0.62"
        strokeWidth="2"
      />
      {/* Keystone Diamond */}
      <path d="M430 3 L439 15 L430 27 L421 15 Z" fill={`url(#al-brass-${uid})`} stroke="#54380d" strokeWidth="0.9" />
      <circle cx="430" cy="15" r="2.2" fill="#fff7d6" />

      {/* Multi-layer Overhead Celestial / Forge Light Shaft */}
      <g className="nc-beam-group">
        <path className="nc-beam-outer" d="M348 0 H512 L602 198 H258 Z" fill={`url(#al-shaft-${uid})`} opacity="0.65" />
        <path className="nc-beam-core" d="M376 0 H484 L554 195 H306 Z" fill={`url(#al-shaft-${uid})`} />
      </g>

      {/* Rising light/ember motes inside shaft */}
      <g className="nc-dust-motes">
        <circle className="nc-mote m1" cx="388" cy="128" r="1.4" fill={accent.bright} />
        <circle className="nc-mote m2" cx="472" cy="118" r="1.3" fill={accent.bright} />
        <circle className="nc-mote m3" cx="412" cy="72" r="1.2" fill="#fff5cc" />
        <circle className="nc-mote m4" cx="454" cy="84" r="1.5" fill={accent.bright} />
        <circle className="nc-mote m5" cx="318" cy="108" r="1.3" fill="#ffd480" />
        <circle className="nc-mote m6" cx="542" cy="104" r="1.3" fill="#ffd480" />
      </g>

      {/* Twin Carved Iron & Brass Braziers (preserves VPL-07 .chamber-art-hearth-glow & .chamber-art-hearth-flame) */}
      {[312, 548].map((bx, i) => (
        <Fragment key={bx}>
          <g transform={`translate(${bx} 138)`}>
            <circle className="chamber-art-hearth-glow" cx="0" cy="-12" r="38" fill={`url(#al-brazier-${uid})`} />
            {/* Sculpted tripod pedestal */}
            <path d="M-12 52 L-6 18 H6 L12 52 Z" fill="#181d28" stroke="#4d5973" strokeWidth="1" />
            <rect x="-15" y="48" width="30" height="5" rx="1" fill="#232a38" stroke="#a68139" strokeWidth="0.9" />
            {/* Bowl with glowing ember bed */}
            <path d="M-19 -1 H19 L13 17 H-13 Z" fill="#272e3d" stroke={`url(#al-brass-${uid})`} strokeWidth="1.3" />
            <ellipse cx="0" cy="-1" rx="15" ry="3.2" fill="#ff9e3d" opacity="0.65" />
            <path className="chamber-art-hearth-flame" d="M-10 -1 Q-4 -20 0 -10 Q4 -24 10 -1 Q0 -6 -10 -1 Z" fill="#ffdc8c" />
            <path d="M-5 -1 Q0 -13 5 -1 Z" fill="#fff8de" opacity="0.92" />
            {/* Subtle rising embers (distinct from VPL-07 flame) */}
            <circle className={`nc-ember ${i === 0 ? 'e1' : 'e2'}`} cx="-4" cy="-14" r="1.1" fill="#ffe6a3" />
            <circle className={`nc-ember ${i === 0 ? 'e3' : 'e4'}`} cx="5" cy="-18" r="1" fill="#ffb35c" />
          </g>
        </Fragment>
      ))}

      {/* Central Sculpted Basalt Monolith Altar */}
      <g transform="translate(430 148)">
        <ellipse cx="0" cy="42" rx="96" ry="9" fill="#040509" opacity="0.72" />
        {/* Tier 1: Lower dais */}
        <rect x="-80" y="24" width="160" height="17" rx="2" fill="#1a202d" stroke="#5f6d88" strokeWidth="1.2" />
        <line x1="-76" y1="26" x2="76" y2="26" stroke="#c99f49" strokeOpacity="0.34" strokeWidth="0.8" />
        {/* Tier 2: Mid plinth with carved relief niches */}
        <rect
          x="-60"
          y="6"
          width="120"
          height="19"
          rx="2"
          fill="#242c3e"
          stroke={`url(#al-brass-${uid})`}
          strokeOpacity="0.72"
          strokeWidth="1.3"
        />
        <rect x="-46" y="10" width="24" height="10" rx="1" fill="#141924" stroke="#85652d" strokeWidth="0.7" />
        <rect x="22" y="10" width="24" height="10" rx="1" fill="#141924" stroke="#85652d" strokeWidth="0.7" />
        <polygon points="0,10 6,15 0,20 -6,15" fill={accent.primary} fillOpacity="0.45" stroke="#f0cf7b" strokeWidth="0.7" />
        {/* Tier 3: Top altar slab with engraved glowing rune array */}
        <rect x="-48" y="-13" width="96" height="20" rx="2" fill="#161c29" stroke={`url(#al-brass-${uid})`} strokeWidth="1.6" />
        <g className="nc-altar-runes" stroke={accent.primary} strokeWidth="1.6" strokeLinecap="round">
          <line x1="-32" y1="-3" x2="-12" y2="-3" />
          <polygon points="0,-7 4,-3 0,1 -4,-3" fill={accent.bright} stroke="none" />
          <line x1="12" y1="-3" x2="32" y2="-3" />
        </g>
        {floatingCrest}
      </g>

      <rect className="nc-risk-wash" x="0" y="0" width="860" height="205" fill="transparent" pointerEvents="none" />
    </svg>
  );
}

export function RiftChamberArt(params: { uid: string; motif: string }) {
  const { uid, motif } = params;
  const isAshes = motif === 'ashes';
  const isReliquary = motif === 'reliquary';

  const palette = isAshes
    ? {
        bg0: '#3a1414',
        bg1: '#1d090d',
        bg2: '#090406',
        stone: '#1f1215',
        stoneStroke: '#9c4c4c',
        crack0: '#fff4d6',
        crack1: '#ff9642',
        crack2: '#e11d48',
        crack3: '#61091d',
        glow0: '#ff6b35',
        glow1: '#be123c',
        shardFill: '#6b1826',
        shardStroke: '#ffb485',
        vein: '#ffd6a5',
      }
    : isReliquary
      ? {
          bg0: '#271a26',
          bg1: '#130e19',
          bg2: '#07060b',
          stone: '#1a1724',
          stoneStroke: '#8d7356',
          crack0: '#fff6db',
          crack1: '#f0c363',
          crack2: '#c93044',
          crack3: '#4a1220',
          glow0: '#f0b650',
          glow1: '#9f2438',
          shardFill: '#3b2438',
          shardStroke: '#f4d78b',
          vein: '#ffe4a8',
        }
      : {
          bg0: '#32123b',
          bg1: '#160a21',
          bg2: '#07050c',
          stone: '#191129',
          stoneStroke: '#8b5bb0',
          crack0: '#fff0fb',
          crack1: '#e879f9',
          crack2: '#f43f5e',
          crack3: '#6b1038',
          glow0: '#f43f5e',
          glow1: '#a855f7',
          shardFill: '#5e248a',
          shardStroke: '#f0abfc',
          vein: '#f5d0fe',
        };

  const centerpiece = isReliquary ? (
    <>
      {/* Buried Brass & Obsidian Reliquary Chest Emerging from Crystallized Ash */}
      <g transform="translate(430 132)">
        {/* Ash mound silhouette */}
        <path d="M-132 74 Q-70 24 0 32 Q70 24 132 74 Z" fill="#18131d" stroke="#5b4c63" strokeWidth="1.2" />
        <path d="M-92 66 Q-36 36 0 42 Q40 34 94 66 Z" fill="#241c29" opacity="0.8" />
        {/* Ornate Half-Buried Brass Reliquary Coffer */}
        <g transform="translate(0 8)">
          <rect x="-46" y="-8" width="92" height="40" rx="3" fill="#1b141a" stroke="#d9b466" strokeWidth="1.8" />
          <path d="M-48 -8 Q0 -26 48 -8 Z" fill="#2a1d19" stroke="#f0cf7b" strokeWidth="1.6" />
          {/* Brass straps & lock plate */}
          <rect x="-32" y="-14" width="6" height="46" fill="#b88832" opacity="0.78" />
          <rect x="26" y="-14" width="6" height="46" fill="#b88832" opacity="0.78" />
          {/* Radiant Crimson Blood Seal */}
          <circle className="nc-blood-seal" cx="0" cy="4" r="10.5" fill="#9c1c2f" stroke="#ffdba1" strokeWidth="1.3" />
          <polygon points="0,-2 4.2,4 0,10 -4.2,4" fill="#ffe6a8" />
        </g>
        {/* Liberated Relic Aura Beam */}
        <path className="nc-vein-pulse" d="M-18 -14 L0 -116 L18 -14 Z" fill={`url(#rf-crack-${uid})`} opacity="0.52" />
      </g>
    </>
  ) : isAshes ? (
    <>
      {/* Pacto das Cinzas: Incandescent Ember Brazier & Crimson Pact Crest */}
      <g transform="translate(430 104)">
        {/* Ash-cracked floor cauldron */}
        <path d="M-96 100 L-62 46 H62 L96 100 Z" fill="#1d0d10" stroke="#9e4338" strokeWidth="1.5" />
        <ellipse cx="0" cy="46" rx="58" ry="12" fill="#ff742c" fillOpacity="0.34" stroke="#f0a850" strokeWidth="1.2" />
        {/* Jagged Ember Rift Rising Above the Ashes */}
        <path
          className="nc-vein-pulse"
          d="M12 -98 L-16 -46 L22 -14 L-24 22 L8 50 L28 16 L-4 -14 L30 -50 Z"
          fill={`url(#rf-crack-${uid})`}
          opacity="0.92"
        />
        {/* Floating Crimson Pact Seal (outer translate separated from VPL-07 .chamber-art-rift-shard) */}
        <g transform="translate(0 -8)">
          <g className="chamber-art-rift-shard">
            <polygon points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12" fill="#3a0a14" stroke="#f5ce7a" strokeWidth="1.7" />
            <polygon points="0,-13 11,0 0,13 -11,0" fill="#e11d48" stroke="#fff0c4" strokeWidth="1" />
            <circle r="3" fill="#fffdf0" />
          </g>
        </g>
      </g>
    </>
  ) : (
    <>
      {/* Encruzilhada do Veu: Jagged Dimensional Veil Fissure + Ethereal Corridor Bridges */}
      <g>
        {/* Ethereal threshold bridges radiating from the rift */}
        <g opacity="0.52" stroke="#e4b4ff" strokeWidth="1.1" fill="none">
          <path d="M430 104 Q326 118 220 174" strokeDasharray="5 4" />
          <path d="M430 104 Q534 118 640 174" strokeDasharray="5 4" />
          <path d="M430 104 Q356 78 274 62" strokeDasharray="4 4" />
          <path d="M430 104 Q504 78 586 62" strokeDasharray="4 4" />
        </g>
        {/* Multi-layered fissure */}
        <path
          d="M442 4 L412 48 L454 84 L400 128 L440 162 L418 202 L448 164 L474 118 L434 82 L470 42 Z"
          fill={`url(#rf-crack-${uid})`}
          opacity="0.96"
        />
        <path
          className="nc-vein-pulse"
          d="M438 10 L422 50 L448 84 L412 126 L436 162 L426 196"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Secondary lightning energy veins */}
        <path
          className="nc-vein-pulse"
          d="M412 48 L348 64 L322 76 M454 84 L524 70 L548 80 M400 128 L334 144 M468 120 L536 138"
          stroke={palette.vein}
          strokeOpacity="0.68"
          strokeWidth="1.35"
          fill="none"
        />
      </g>
    </>
  );

  return (
    <svg
      viewBox="0 0 860 205"
      preserveAspectRatio="xMidYMid slice"
      className="vh-event-diorama-svg nc-chamber-svg nc-rift"
      data-nc-family="rift"
      data-nc-motif={motif}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`rf-bg-${uid}`} cx="0.5" cy="0.45" r="0.72">
          <stop offset="0" stopColor={palette.bg0} />
          <stop offset="0.54" stopColor={palette.bg1} />
          <stop offset="1" stopColor={palette.bg2} />
        </radialGradient>
        <linearGradient id={`rf-crack-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={palette.crack0} />
          <stop offset="0.38" stopColor={palette.crack1} />
          <stop offset="0.72" stopColor={palette.crack2} />
          <stop offset="1" stopColor={palette.crack3} />
        </linearGradient>
        <radialGradient id={`rf-glow-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={palette.glow0} stopOpacity="0.52" />
          <stop offset="0.52" stopColor={palette.glow1} stopOpacity="0.22" />
          <stop offset="1" stopColor={palette.glow1} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="860" height="205" fill={`url(#rf-bg-${uid})`} />

      {/* Outer Sculpted Gothic Stone Colonnade Framing the Vault */}
      <g fill="#120d1c" stroke={palette.stoneStroke} strokeOpacity="0.68" strokeWidth="1.3">
        <path d="M40 205 V36 L108 10 L126 36 V205 Z" />
        <path d="M820 205 V36 L752 10 L734 36 V205 Z" />
        {/* Bevel & brass inlay flutes */}
        <line x1="66" y1="34" x2="66" y2="205" stroke="#c99f49" strokeOpacity="0.4" strokeWidth="1.2" />
        <line x1="94" y1="22" x2="94" y2="205" stroke="#08060d" strokeWidth="2" />
        <line x1="794" y1="34" x2="794" y2="205" stroke="#c99f49" strokeOpacity="0.4" strokeWidth="1.2" />
        <line x1="766" y1="22" x2="766" y2="205" stroke="#08060d" strokeWidth="2" />
        {/* Luminous inner bounce edge */}
        <line x1="125" y1="38" x2="125" y2="205" stroke={palette.crack1} strokeOpacity="0.32" strokeWidth="1.4" />
        <line x1="735" y1="38" x2="735" y2="205" stroke={palette.crack1} strokeOpacity="0.32" strokeWidth="1.4" />
      </g>

      {/* Shattered Gothic Arch Stones & Suspended Fractured Masonry Blocks */}
      <g fill={palette.stone} stroke={palette.stoneStroke} strokeWidth="1.35">
        <path d="M126 205 L126 68 L184 34 L196 86 L164 122 L164 205 Z" />
        <path d="M734 205 L734 68 L676 34 L664 86 L696 122 L696 205 Z" />
        <path
          d="M184 34 Q256 14 328 24"
          fill="none"
          stroke="#c99f49"
          strokeOpacity="0.56"
          strokeWidth="2.2"
          strokeDasharray="16 8"
        />
        <path
          d="M676 34 Q604 14 532 24"
          fill="none"
          stroke="#c99f49"
          strokeOpacity="0.56"
          strokeWidth="2.2"
          strokeDasharray="16 8"
        />

        {/* Floating sculpted masonry blocks with 3D facet & slow drift */}
        <g className="nc-stone-drift">
          <polygon points="236,46 284,30 294,60 248,72" />
          <polygon points="284,30 294,60 278,66 270,40" fill="#0d0914" opacity="0.6" stroke="none" />
          <polygon points="204,128 242,114 250,142 214,152" />
        </g>
        <g className="nc-stone-drift d2">
          <polygon points="576,34 626,50 614,76 566,62" />
          <polygon points="576,34 566,62 582,66 590,42" fill="#0d0914" opacity="0.6" stroke="none" />
          <polygon points="614,118 656,130 646,154 608,144" />
        </g>
      </g>

      {/* Concentric Dimensional Ripples & Volumetric Glow (preserves VPL-07 .chamber-art-rift-glow & .chamber-art-rift-ring) */}
      <ellipse className="chamber-art-rift-glow" cx="430" cy="102" rx="236" ry="96" fill={`url(#rf-glow-${uid})`} />
      <ellipse
        className="chamber-art-rift-ring"
        cx="430"
        cy="102"
        rx="146"
        ry="68"
        fill="none"
        stroke={palette.crack1}
        strokeOpacity="0.32"
        strokeWidth="1.2"
        strokeDasharray="6 6"
      />
      <ellipse
        className="chamber-art-rift-ring"
        cx="430"
        cy="102"
        rx="96"
        ry="45"
        fill="none"
        stroke="#f6de97"
        strokeOpacity="0.26"
        strokeWidth="1"
      />

      {/* Faceted Floating Shards (preserves VPL-07 .chamber-art-rift-shard) */}
      <g opacity="0.92">
        <g className="chamber-art-rift-shard">
          <polygon
            points="296,94 312,72 322,96 306,118"
            fill={palette.shardFill}
            stroke={palette.shardStroke}
            strokeWidth="1.15"
          />
          <polygon points="312,72 322,96 309,95" fill="#ffffff" opacity="0.22" />
        </g>
        <g className="chamber-art-rift-shard s2">
          <polygon
            points="564,88 548,68 538,94 554,116"
            fill={palette.shardFill}
            stroke={palette.shardStroke}
            strokeWidth="1.15"
          />
          <polygon points="548,68 538,94 551,93" fill="#ffffff" opacity="0.22" />
        </g>
        <polygon
          className="chamber-art-rift-shard"
          points="348,144 358,128 366,148 354,162"
          fill={palette.shardFill}
          stroke="#c99f49"
          strokeWidth="1"
        />
        <polygon
          className="chamber-art-rift-shard s2"
          points="512,140 502,124 494,146 506,160"
          fill={palette.shardFill}
          stroke="#c99f49"
          strokeWidth="1"
        />
      </g>

      {centerpiece}

      {/* Drifting Ember, Gold & Arcane Motes (preserves VPL-07 .chamber-art-rift-motes) */}
      <g className="chamber-art-rift-motes" fill={palette.vein} opacity="0.86">
        <circle cx="318" cy="52" r="2.2" />
        <circle cx="364" cy="112" r="1.8" />
        <circle cx="512" cy="48" r="2.1" />
        <circle cx="548" cy="104" r="2.4" />
        <circle cx="486" cy="158" r="1.9" />
        <circle cx="378" cy="166" r="1.6" />
        <circle cx="268" cy="96" r="1.6" fill="#f6de97" />
        <circle cx="592" cy="102" r="1.6" fill="#f6de97" />
      </g>

      <rect className="nc-risk-wash" x="0" y="0" width="860" height="205" fill="transparent" pointerEvents="none" />
    </svg>
  );
}

export function SanctuaryChamberArt(params: { uid: string; motif: string }) {
  const { uid, motif } = params;
  const isTavern = motif === 'tavern';
  const isCollector = motif === 'collector';

  const centerScene = isTavern ? (
    <>
      {/* Taverna dos Blefes: Green-Felt Cartomancer Table, Illuminated Cards & Hanging Lanterns */}
      <g transform="translate(450 132)">
        <path
          d="M-112 62 V-44 C-112 -96 -52 -118 0 -124 C52 -118 112 -96 112 -44 V62"
          fill="none"
          stroke="#6f4b2b"
          strokeWidth="8"
          opacity="0.72"
        />
        <path
          d="M-100 62 V-40 C-100 -88 -46 -108 0 -114 C46 -108 100 -88 100 -40 V62"
          fill="none"
          stroke="#d9b466"
          strokeOpacity="0.48"
          strokeWidth="1.5"
        />
        {/* Hanging brass tavern lantern matching Emporio grammar */}
        <g className="merchant-art-lantern-l" style={{ transformOrigin: '0px -118px' }}>
          <line x1="0" y1="-118" x2="0" y2="-76" stroke="#b98e3b" strokeWidth="1.6" />
          <circle className="merchant-art-lantern-halo" cx="0" cy="-68" r="28" fill={`url(#sn-fire-${uid})`} opacity="0.62" />
          <path d="M-7 -76 H7 L5.5 -62 H-5.5 Z" fill="#fff2c2" stroke="#c99f49" strokeWidth="1.2" />
        </g>
        {/* Carved Walnut & Emerald-Felt Card Table */}
        <ellipse cx="0" cy="34" rx="108" ry="32" fill="#2d1a0e" stroke="#c99f49" strokeWidth="2.2" />
        <ellipse cx="0" cy="31" rx="94" ry="23" fill="#0f3a2c" stroke="#2d7a5e" strokeWidth="1.2" />
        <ellipse
          cx="0"
          cy="31"
          rx="76"
          ry="16"
          fill="none"
          stroke="#f0cf7b"
          strokeOpacity="0.3"
          strokeWidth="0.9"
          strokeDasharray="4 3"
        />
        {/* Fanned illuminated arcane cards & golden shard chips */}
        <g transform="translate(-14 28)">
          <rect
            x="-24"
            y="-12"
            width="16"
            height="22"
            rx="2"
            fill="#f5e9ce"
            stroke="#8a6526"
            strokeWidth="1"
            transform="rotate(-18 -16 -1)"
          />
          <rect
            x="-8"
            y="-15"
            width="16"
            height="22"
            rx="2"
            fill="#faf0d8"
            stroke="#c99f49"
            strokeWidth="1.1"
            transform="rotate(-4 0 -4)"
          />
          <polygon points="0,-7 3,-3 0,1 -3,-3" fill="#9c2231" />
          <rect
            x="8"
            y="-12"
            width="16"
            height="22"
            rx="2"
            fill="#1e1430"
            stroke="#c99f49"
            strokeWidth="1"
            transform="rotate(14 16 -1)"
          />
          <polygon points="16,-5 19,-1 16,3 13,-1" fill="#c77dff" />
        </g>
        {/* Brass goblet & coin stack */}
        <g transform="translate(52 24)">
          <ellipse cx="0" cy="8" rx="6" ry="2.2" fill="#c99f49" />
          <ellipse cx="0" cy="5.5" rx="6" ry="2.2" fill="#f0cf7b" stroke="#7a5418" strokeWidth="0.6" />
          <ellipse cx="14" cy="6" rx="5.5" ry="2" fill="#f0cf7b" stroke="#7a5418" strokeWidth="0.6" />
        </g>
      </g>
    </>
  ) : isCollector ? (
    <>
      {/* Colecionador Errante: Emporio-Harmonized Curio Case, Luminous Phials & Relic Display */}
      <g transform="translate(450 132)">
        <path
          d="M-112 62 V-44 C-112 -96 -52 -118 0 -124 C52 -118 112 -96 112 -44 V62"
          fill="none"
          stroke="#7a5b3b"
          strokeWidth="8"
          opacity="0.72"
        />
        <path
          d="M-100 62 V-40 C-100 -88 -46 -108 0 -114 C46 -108 100 -88 100 -40 V62"
          fill="none"
          stroke="#d9b466"
          strokeOpacity="0.52"
          strokeWidth="1.6"
        />
        {/* Curio Display Shelves Behind Velvet Counter */}
        <rect x="-78" y="-58" width="156" height="4" fill="#3b2313" stroke="#8f6729" strokeWidth="0.7" />
        <rect
          className="merchant-art-phial-a"
          x="-62"
          y="-76"
          width="10"
          height="18"
          rx="3"
          fill="#185947"
          stroke="#5ef0b4"
          strokeWidth="1"
        />
        <rect
          className="merchant-art-phial-b"
          x="-44"
          y="-72"
          width="9"
          height="14"
          rx="2.5"
          fill="#632682"
          stroke="#d59bff"
          strokeWidth="0.9"
        />
        <circle className="merchant-art-phial-b" cx="54" cy="-67" r="7.5" fill="#5e1b2d" stroke="#f0a875" strokeWidth="1" />
        <rect x="30" y="-75" width="10" height="17" rx="1.5" fill="#23364d" stroke="#c99f49" strokeWidth="0.8" />
        {/* Velvet-lined Collector's Traveling Relic Chest */}
        <rect x="-92" y="14" width="184" height="44" rx="4" fill="#28160d" stroke="#c99f49" strokeWidth="2" />
        <rect x="-80" y="21" width="160" height="28" rx="2" fill="#26122e" stroke="#9e7430" strokeWidth="1" />
        {/* Three displayed curios under glass domes */}
        {[-48, 0, 48].map((rx, idx) => (
          <Fragment key={rx}>
            <g transform={`translate(${rx} 14)`}>
              <path
                d="M-14 14 V-4 C-14 -14 14 -14 14 -4 V14 Z"
                fill="#a8e8ff"
                fillOpacity="0.09"
                stroke="#d9b466"
                strokeOpacity="0.65"
                strokeWidth="0.9"
              />
              <ellipse cx="0" cy="14" rx="15" ry="3.5" fill="#8f6729" />
              {idx === 0 ? (
                <>
                  <polygon points="0,-6 6,3 0,10 -6,3" fill="#4be3a0" stroke="#c8ffe7" strokeWidth="0.8" />
                </>
              ) : idx === 1 ? (
                <>
                  <circle
                    className="chamber-art-star-crest"
                    cx="0"
                    cy="2"
                    r="6.5"
                    fill="#f0cf7b"
                    stroke="#fff7d6"
                    strokeWidth="1"
                  />
                </>
              ) : (
                <>
                  <polygon points="0,-6 7,2 0,10 -7,2" fill="#c77dff" stroke="#f5d0fe" strokeWidth="0.8" />
                </>
              )}
            </g>
          </Fragment>
        ))}
      </g>
    </>
  ) : (
    <>
      {/* Central Cloister Arch & Emerald Healing Spring Basin (preserves all VPL-07 classes) */}
      <g transform="translate(450 132)">
        <path
          d="M-114 64 V-44 C-114 -98 -52 -120 0 -126 C52 -120 114 -98 114 -44 V64"
          fill="none"
          stroke="#6d5137"
          strokeWidth="10"
          opacity="0.72"
        />
        <path
          d="M-100 62 V-40 C-100 -88 -46 -108 0 -114 C46 -108 100 -88 100 -40 V62"
          fill="none"
          stroke="#d9b466"
          strokeOpacity="0.52"
          strokeWidth="1.6"
        />
        {/* Spring mist aura */}
        <ellipse cx="0" cy="26" rx="116" ry="40" fill="#4be3a0" fillOpacity="0.22" />
        {/* Sculpted dressed stone basin rim with warm hearth reflection on left */}
        <ellipse cx="0" cy="36" rx="106" ry="32" fill="#1b1714" stroke="#755a3c" strokeWidth="2" />
        <ellipse cx="0" cy="33" rx="102" ry="29" fill="#2d2721" stroke="#c9a563" strokeWidth="2.2" />
        <ellipse cx="0" cy="32" rx="88" ry="22" fill={`url(#sn-spring-${uid})`} />
        {/* Warm firelight reflection shimmer on left water edge */}
        <path
          d="M-76 28 Q-58 20 -36 24"
          fill="none"
          stroke="#ffd890"
          strokeOpacity="0.34"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Concentric water ripples (VPL-07 preserved) */}
        <ellipse
          className="chamber-art-spring-ripple-a"
          cx="0"
          cy="32"
          rx="58"
          ry="13"
          fill="none"
          stroke="#c8ffe7"
          strokeOpacity="0.62"
          strokeWidth="1.2"
        />
        <ellipse
          className="chamber-art-spring-ripple-b"
          cx="0"
          cy="32"
          rx="28"
          ry="6"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.76"
          strokeWidth="1.2"
        />
        {/* Carved Brass Sun/Cloister Crest above spring (VPL-07 preserved) */}
        <g transform="translate(0 -46)">
          <circle r="24" fill="#4be3a0" fillOpacity="0.1" />
          <circle r="20" fill="#152821" stroke="#e4c16f" strokeWidth="1.9" />
          <circle r="15.5" fill="none" stroke="#a6f5d0" strokeOpacity="0.35" strokeWidth="0.8" strokeDasharray="2.5 2.5" />
          <path className="chamber-art-star-crest" d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" fill="#a7f9d4" />
        </g>
      </g>
    </>
  );

  return (
    <svg
      viewBox="0 0 860 205"
      preserveAspectRatio="xMidYMid slice"
      className="vh-event-diorama-svg nc-chamber-svg nc-sanctuary"
      data-nc-family="sanctuary"
      data-nc-motif={motif}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`sn-bg-${uid}`} cx="0.5" cy="0.38" r="0.74">
          <stop offset="0" stopColor="#342014" />
          <stop offset="0.56" stopColor="#160f0d" />
          <stop offset="1" stopColor="#090709" />
        </radialGradient>
        <radialGradient id={`sn-fire-${uid}`} cx="0.5" cy="0.6" r="0.55">
          <stop offset="0" stopColor="#fff2c2" stopOpacity="0.96" />
          <stop offset="0.42" stopColor="#f0953c" stopOpacity="0.56" />
          <stop offset="1" stopColor="#b8421b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`sn-spring-${uid}`} cx="0.5" cy="0.48" r="0.58">
          <stop offset="0" stopColor="#9effd4" stopOpacity="0.92" />
          <stop offset="0.52" stopColor="#2ea877" stopOpacity="0.68" />
          <stop offset="1" stopColor="#0a2e25" stopOpacity="0.96" />
        </radialGradient>
        <radialGradient id={`sn-vignette-${uid}`} cx="0.5" cy="0.5" r="0.7">
          <stop offset="0.56" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#050406" stopOpacity="0.52" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="860" height="205" fill={`url(#sn-bg-${uid})`} />

      {/* Carved Timber Chapel Rafters with Iron Tie-Plates */}
      <g>
        <line x1="36" y1="0" x2="184" y2="56" stroke="#3c2617" strokeWidth="11" />
        <line x1="36" y1="0" x2="184" y2="56" stroke="#6c492d" strokeOpacity="0.6" strokeWidth="3" />
        <line x1="824" y1="0" x2="676" y2="56" stroke="#3c2617" strokeWidth="11" />
        <line x1="824" y1="0" x2="676" y2="56" stroke="#6c492d" strokeOpacity="0.6" strokeWidth="3" />
        <rect x="148" y="32" width="564" height="8" fill="#3a2516" stroke="#69472c" strokeWidth="0.9" />
        {/* Iron bracket rivets */}
        <rect x="166" y="31" width="12" height="10" fill="#231c1a" stroke="#9e7430" strokeWidth="0.7" />
        <rect x="682" y="31" width="12" height="10" fill="#231c1a" stroke="#9e7430" strokeWidth="0.7" />
      </g>

      {/* Left Dressed-Stone Hearth Alcove with Grate & Firewood (preserves VPL-07 hearth classes) */}
      <g transform="translate(175 130)">
        <path
          d="M-72 68 V-18 C-72 -66 -39 -86 0 -86 C39 -86 72 -66 72 -18 V68 Z"
          fill="#251c17"
          stroke="#856343"
          strokeWidth="3"
        />
        {/* Carved keystone & masonry voussoir joints */}
        <path
          d="M-64 66 V-16 C-64 -58 -34 -76 0 -76 C34 -76 64 -58 64 -16 V66"
          fill="none"
          stroke="#c99f49"
          strokeOpacity="0.32"
          strokeWidth="1.1"
        />
        <path d="M-50 64 V-12 C-50 -46 -26 -62 0 -62 C26 -62 50 -46 50 -12 V64 Z" fill="#100908" />
        <circle className="chamber-art-hearth-glow" cx="0" cy="24" r="58" fill={`url(#sn-fire-${uid})`} />
        {/* Stacked glowing logs & iron hearth grate */}
        <rect x="-28" y="48" width="56" height="7" rx="3" fill="#2a160c" stroke="#7d3a18" strokeWidth="0.9" />
        <rect x="-20" y="44" width="40" height="5" rx="2.5" fill="#47200f" stroke="#d97228" strokeWidth="0.7" />
        <path className="chamber-art-hearth-flame" d="M-22 50 Q-12 5 0 25 Q12 -6 22 50 Z" fill="#ffce73" opacity="0.94" />
        <path className="chamber-art-hearth-core" d="M-12 50 Q0 17 12 50 Z" fill="#fff6d4" />
        <line x1="-34" y1="56" x2="34" y2="56" stroke="#423630" strokeWidth="2.4" />
      </g>

      {centerScene}

      {/* Right Votive Candle Niche with Brass Saucers & Melted Wax (preserves VPL-07 votive classes) */}
      <g transform="translate(705 144)">
        <path
          d="M-48 54 V-24 C-48 -58 -25 -72 0 -72 C25 -72 48 -58 48 -24 V54 Z"
          fill="#1c1512"
          stroke="#856343"
          strokeWidth="2.4"
        />
        <path
          d="M-41 52 V-22 C-41 -50 -20 -64 0 -64 C20 -64 41 -50 41 -22 V52"
          fill="none"
          stroke="#c99f49"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <rect x="-38" y="25" width="76" height="6" rx="1.5" fill="#322219" stroke="#9e7430" strokeWidth="0.9" />
        {[
          { x: -18, h: 28, flame: 'chamber-art-votive-flame' },
          { x: 0, h: 38, flame: 'chamber-art-votive-flame v2' },
          { x: 18, h: 24, flame: 'chamber-art-votive-flame v3' },
        ].map((c) => (
          <Fragment key={c.x}>
            <g>
              <circle className="chamber-art-votive-halo" cx={c.x} cy={22 - c.h} r="19" fill="#ffcf72" fillOpacity="0.24" />
              <ellipse cx={c.x} cy="26" rx="7" ry="2" fill="#b88832" stroke="#5c3e12" strokeWidth="0.6" />
              <rect
                x={c.x - 4.2}
                y={26 - c.h}
                width="8.4"
                height={c.h}
                rx="1.5"
                fill="#f5e9ce"
                stroke="#a68a5c"
                strokeWidth="0.55"
              />
              <path
                d={`M${c.x - 3} ${29 - c.h} Q${c.x - 1.8} ${34 - c.h} ${c.x - 2.6} ${38 - c.h}`}
                stroke="#fff8e3"
                strokeWidth="1.1"
                strokeLinecap="round"
                fill="none"
                opacity="0.82"
              />
              <ellipse className={c.flame} cx={c.x} cy={20.5 - c.h} rx="2.7" ry="5.2" fill="#fff3c4" />
            </g>
          </Fragment>
        ))}
      </g>

      <rect x="0" y="0" width="860" height="205" fill={`url(#sn-vignette-${uid})`} pointerEvents="none" />
      <rect className="nc-risk-wash" x="0" y="0" width="860" height="205" fill="transparent" pointerEvents="none" />
    </svg>
  );
}
