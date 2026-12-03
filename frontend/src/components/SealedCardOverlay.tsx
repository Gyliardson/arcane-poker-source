import React from 'react';

interface Props {
  /** Subtle differentiation: player's sealed card gains warmer anticipation vs opponent's veiled mystery. */
  ownerSide?: 'player' | 'opponent';
  /** True during the phase immediately preceding unseal (e.g. Revelação before Convergência). */
  imminent?: boolean;
  /** Compact scale for smaller card sizes. */
  compact?: boolean;
}

/**
 * Diegetic Arcane Wax-Binding & Sculpted Sigil Lock rendered over a face-down Sealed Card.
 * Visually communicates:
 *  1. A distinct 3rd private card bound differently from ordinary face-down cards.
 *  2. Impossibility of inspecting its identity before the legitimate opening phase.
 *  3. Subtle golden-seam anticipation in the phase right before unsealing (Revelação -> Convergência).
 * Strictly honors Reduced Motion via CSS (.speed-reduced disables all transitions/animations).
 */
export const SealedCardOverlay: React.FC<Props> = ({
  ownerSide = 'player',
  imminent = false,
  compact = false,
}) => {
  const sealSize = compact ? 34 : 42;
  return (
    <div
      className={[
        'sealed-binding-layer',
        ownerSide === 'player' ? 'owner-player' : 'owner-opponent',
        imminent ? 'is-imminent' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {/* Veiled velvet-obsidian shroud setting Sealed apart from ordinary hidden cards */}
      <div className="sealed-velvet-veil" />

      {/* Crossed burnished brass & amethyst binding ribbons framing the card */}
      <svg
        className="sealed-ribbons-svg"
        viewBox="0 0 80 112"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="seal-strap-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8c6828" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#f0cf7b" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#7a5720" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="seal-strap-amethyst" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#35145c" stopOpacity="0.94" />
            <stop offset="50%" stopColor="#58218f" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#260e42" stopOpacity="0.94" />
          </linearGradient>
        </defs>

        {/* Vertical velvet ribbon with fine gilded piping */}
        <rect x="34" y="0" width="12" height="112" fill="url(#seal-strap-amethyst)" />
        <line x1="34.5" y1="0" x2="34.5" y2="112" stroke="url(#seal-strap-gold)" strokeWidth="1.2" />
        <line x1="45.5" y1="0" x2="45.5" y2="112" stroke="url(#seal-strap-gold)" strokeWidth="1.2" />

        {/* Horizontal velvet ribbon crossing at the wax lock */}
        <rect x="0" y="50" width="80" height="12" fill="url(#seal-strap-amethyst)" />
        <line x1="0" y1="50.5" x2="80" y2="50.5" stroke="url(#seal-strap-gold)" strokeWidth="1.2" />
        <line x1="0" y1="61.5" x2="80" y2="61.5" stroke="url(#seal-strap-gold)" strokeWidth="1.2" />

        {/* Subtle corner filigree clasps anchoring the binding */}
        <path d="M5 13 L5 5 L13 5" fill="none" stroke="#f0cf7b" strokeWidth="1.4" opacity="0.82" />
        <path d="M75 13 L75 5 L67 5" fill="none" stroke="#f0cf7b" strokeWidth="1.4" opacity="0.82" />
        <path d="M5 99 L5 107 L13 107" fill="none" stroke="#f0cf7b" strokeWidth="1.4" opacity="0.82" />
        <path d="M75 99 L75 107 L67 107" fill="none" stroke="#f0cf7b" strokeWidth="1.4" opacity="0.82" />
      </svg>

      {/* Center Sculpted Wax Seal & Rotating Micro-Rune Halo */}
      <div className="card-wax-seal">
        <svg viewBox="0 0 48 48" width={sealSize} height={sealSize} className="wax-seal-svg">
          {/* Outer rotating rune halo (static under reduced motion) */}
          <g className="wax-seal-rune-ring">
            <circle
              cx="24"
              cy="24"
              r="21"
              fill="none"
              stroke={imminent ? '#fff3c4' : '#c77dff'}
              strokeWidth="1.15"
              strokeDasharray="3 3.5"
              opacity={imminent ? '0.92' : '0.68'}
            />
          </g>

          {/* Faceted octagonal wax medallion with cast brass bezel */}
          <polygon
            points="24,4 38,10 44,24 38,38 24,44 10,38 4,24 10,10"
            fill="#2b104c"
            stroke="#f0cf7b"
            strokeWidth="2.1"
          />
          <polygon
            points="24,7.5 35.5,12.5 40.5,24 35.5,35.5 24,40.5 12.5,35.5 7.5,24 12.5,12.5"
            fill="#431a75"
            stroke="#a855f7"
            strokeWidth="1.1"
          />

          {/* Inner arcane lock keyhole / diamond emblem */}
          <circle
            cx="24"
            cy="24"
            r="9.2"
            fill="rgba(14, 8, 28, 0.72)"
            stroke={imminent ? '#fff3c4' : '#d8b4fe'}
            strokeWidth="1.35"
          />
          <polygon
            points="24,16.5 29.5,24 24,31.5 18.5,24"
            fill={imminent ? '#fff3c4' : '#f0cf7b'}
            className="wax-seal-core-gem"
          />
          <circle cx="24" cy="24" r="2.1" fill="#2b104c" />
        </svg>
      </div>
    </div>
  );
};
