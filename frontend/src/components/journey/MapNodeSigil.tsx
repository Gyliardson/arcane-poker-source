import React from 'react';

interface SigilProps {
  kind: string;
  size?: number;
  className?: string;
}

/**
 * Engraved cartographic node medallions (Pixel Arcano Clean).
 * Each node kind carries an unmistakable silhouette, brass/metal bevel highlights,
 * and symbolic palette inspired by occult woodcuts.
 */
export const MapNodeSigil: React.FC<SigilProps> = ({ kind, size = 30, className }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    className,
    'aria-hidden': true as const,
  };

  switch (kind) {
    case 'duel':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="12.5" stroke="rgba(201,159,73,0.28)" strokeWidth="1" />
          <path d="M8.5 23.5L23 9M20 7.2L24.8 12M7.2 20.5L11.5 24.8" stroke="#fff3c4" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M23.5 23.5L9 9M12 7.2L7.2 12M24.8 20.5L20.5 24.8" stroke="#c99f49" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="16,13.2 18.8,16 16,18.8 13.2,16" fill="#f0cf7b" stroke="#211708" strokeWidth="0.9" />
        </svg>
      );
    case 'elite':
      return (
        <svg {...common}>
          <polygon
            points="16,3.2 27.2,9.4 24.6,22.2 16,28.8 7.4,22.2 4.8,9.4"
            stroke="#fb7185"
            strokeWidth="1.8"
            fill="rgba(184,37,50,0.26)"
            strokeLinejoin="round"
          />
          <polygon points="16,5.6 25,10.6 22.8,20.8 16,26.2 9.2,20.8 7,10.6" stroke="rgba(240,207,123,0.45)" strokeWidth="0.9" />
          <path d="M10.4 19.6L12 11.4L16 15L20 11.4L21.6 19.6H10.4Z" stroke="#fff3c4" strokeWidth="1.6" fill="rgba(240,207,123,0.28)" strokeLinejoin="round" />
          <circle cx="16" cy="8.8" r="1.5" fill="#fff3c4" />
        </svg>
      );
    case 'boss':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="13.2" stroke="#f0cf7b" strokeWidth="1.4" strokeDasharray="3 1.8" />
          <circle cx="16" cy="16" r="10.8" fill="rgba(96,34,158,0.28)" stroke="rgba(199,125,255,0.65)" strokeWidth="1.1" />
          <path d="M8 21.2L10 9.4L16 14.5L22 9.4L24 21.2H8Z" stroke="#fff3c4" strokeWidth="1.8" fill="rgba(240,207,123,0.24)" strokeLinejoin="round" />
          <polygon points="16,15 19.2,18.5 16,22 12.8,18.5" fill="#f0cf7b" stroke="#211708" strokeWidth="0.8" />
          <circle cx="16" cy="5.8" r="1.8" fill="#fb7185" stroke="#fff3c4" strokeWidth="0.7" />
        </svg>
      );
    case 'merchant':
      return (
        <svg {...common}>
          <path d="M16 5.2V25M10 25H22" stroke="#f0cf7b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7.5 10.6H24.5" stroke="#fff3c4" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7.5 10.6L4.8 18H10.2L7.5 10.6Z" stroke="#62d7e8" strokeWidth="1.4" fill="rgba(98,215,232,0.26)" strokeLinejoin="round" />
          <path d="M24.5 10.6L21.8 18H27.2L24.5 10.6Z" stroke="#62d7e8" strokeWidth="1.4" fill="rgba(98,215,232,0.26)" strokeLinejoin="round" />
          <circle cx="16" cy="5.8" r="1.7" fill="#fff3c4" />
        </svg>
      );
    case 'sanctuary':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="12.2" stroke="rgba(75,227,160,0.34)" strokeWidth="1" />
          <path d="M16 5C16 5 23.5 13 23.5 19A7.5 7.5 0 0 1 8.5 19C8.5 13 16 5 16 5Z" stroke="#4be3a0" strokeWidth="1.8" fill="rgba(75,227,160,0.25)" />
          <path d="M16 12.2V22M12.2 17.1H19.8" stroke="#fff3c4" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'event':
      return (
        <svg {...common}>
          <rect x="7" y="5.2" width="18" height="21.6" rx="2" stroke="#c77dff" strokeWidth="1.7" fill="rgba(199,125,255,0.2)" />
          <rect x="9.2" y="7.4" width="13.6" height="17.2" rx="1" stroke="rgba(240,207,123,0.35)" strokeWidth="0.9" />
          <path d="M11 11.4H21M11 16H18.5M11 20.6H15.8" stroke="#f0cf7b" strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="20.4,18.4 22.4,20.4 20.4,22.4 18.4,20.4" fill="#e0b3ff" />
        </svg>
      );
    case 'relic':
      return (
        <svg {...common}>
          <polygon points="16,3.8 25.2,13 16,27.8 6.8,13" stroke="#f0cf7b" strokeWidth="1.8" fill="rgba(240,207,123,0.2)" strokeLinejoin="round" />
          <polygon points="16,9.2 20.8,14 16,21.4 11.2,14" stroke="#62d7e8" strokeWidth="1.5" fill="rgba(91,214,255,0.32)" strokeLinejoin="round" />
          <circle cx="16" cy="14" r="1.4" fill="#fff3c4" />
        </svg>
      );
    case 'preparation':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="9.8" stroke="#62d7e8" strokeWidth="1.6" fill="rgba(91,214,255,0.12)" />
          <circle cx="16" cy="16" r="4.6" stroke="#f0cf7b" strokeWidth="1.6" fill="rgba(240,207,123,0.14)" />
          <path d="M16 3.8V8.2M16 23.8V28.2M3.8 16H8.2M23.8 16H28.2" stroke="#fff3c4" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'challenge':
      return (
        <svg {...common}>
          <polygon points="16,4 27,25 5,25" stroke="#ff9f43" strokeWidth="1.8" fill="rgba(255,159,67,0.22)" strokeLinejoin="round" />
          <polygon points="16,7.8 23.8,22.8 8.2,22.8" stroke="rgba(255,243,196,0.36)" strokeWidth="0.9" />
          <path d="M16 11.4V18" stroke="#fff3c4" strokeWidth="2" strokeLinecap="round" />
          <circle cx="16" cy="21.4" r="1.4" fill="#fff3c4" />
        </svg>
      );
    case 'mystery':
    default:
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="10.8" stroke="#b996f4" strokeWidth="1.6" strokeDasharray="3 2.2" fill="rgba(92,54,158,0.26)" />
          <path d="M12.5 12.2C12.5 10.2 14.1 9 16 9C18 9 19.4 10.2 19.4 12C19.4 13.7 17.8 14.4 16.5 15.3C15.9 15.7 15.8 16.3 15.8 17.5" stroke="#fff3c4" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="16" cy="21.4" r="1.4" fill="#f0cf7b" />
        </svg>
      );
  }
};

export const PlayerMapTokenSvg: React.FC<{ size?: number; className?: string }> = ({ size = 26, className }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <circle cx="14" cy="14" r="12.2" fill="#112922" stroke="#fff3c4" strokeWidth="1.9" />
    <circle cx="14" cy="14" r="9.8" stroke="rgba(240,207,123,0.45)" strokeWidth="0.9" />
    <polygon points="14,4.5 17.2,11.8 24,14 17.2,16.2 14,23.5 10.8,16.2 4,14 10.8,11.8" fill="#f0cf7b" stroke="#836226" strokeWidth="1" />
    <circle cx="14" cy="14" r="2.2" fill="#4be3a0" />
  </svg>
);

export const EventMotifSigil: React.FC<{ motif?: string; size?: number }> = ({ motif = 'oracle', size = 44 }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    fill: 'none',
    'aria-hidden': true as const,
  };
  switch (motif) {
    case 'mirror':
      return (
        <svg {...common}>
          <ellipse cx="24" cy="22" rx="12" ry="16" stroke="#f0cf7b" strokeWidth="2" fill="rgba(91,214,255,0.18)" />
          <ellipse cx="24" cy="22" rx="9" ry="12.8" stroke="rgba(255,243,196,0.35)" strokeWidth="1" />
          <path d="M18 16L29 27M17 25L24 32" stroke="#9eefff" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 41H32" stroke="#c99f49" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'scales':
      return (
        <svg {...common}>
          <path d="M24 8V38M15 38H33M11 16H37" stroke="#f0cf7b" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M11 16L7 27H15L11 16Z" stroke="#62d7e8" strokeWidth="1.8" fill="rgba(98,215,232,0.24)" />
          <path d="M37 16L33 27H41L37 16Z" stroke="#c77dff" strokeWidth="1.8" fill="rgba(199,125,255,0.24)" />
          <circle cx="24" cy="8" r="2" fill="#fff3c4" />
        </svg>
      );
    case 'ashes':
      return (
        <svg {...common}>
          <path d="M24 8C24 8 34 19 34 28A10 10 0 0 1 14 28C14 19 24 8 24 8Z" stroke="#fb7185" strokeWidth="2" fill="rgba(184,37,50,0.28)" />
          <path d="M24 19C24 19 29 24.5 29 29A5 5 0 0 1 19 29C19 24.5 24 19 24 19Z" fill="#f0cf7b" opacity="0.9" />
        </svg>
      );
    case 'forge':
      return (
        <svg {...common}>
          <path d="M10 26H38L34 34H14L10 26Z" stroke="#f0cf7b" strokeWidth="2" fill="rgba(240,207,123,0.2)" />
          <path d="M18 12L30 22M26 10L32 16" stroke="#ff9f43" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="15" cy="18" r="2.2" fill="#fff3c4" />
        </svg>
      );
    case 'reliquary':
      return <MapNodeSigil kind="relic" size={size} />;
    case 'tavern':
      return (
        <svg {...common}>
          <rect x="10" y="10" width="16" height="24" rx="2" stroke="#f0cf7b" strokeWidth="1.9" fill="rgba(240,207,123,0.14)" />
          <rect x="22" y="14" width="16" height="24" rx="2" stroke="#c77dff" strokeWidth="1.9" fill="rgba(199,125,255,0.2)" />
          <polygon points="30,22 33,26 30,30 27,26" fill="#fff3c4" />
        </svg>
      );
    case 'rift':
      return (
        <svg {...common}>
          <path d="M24 6L28 19L21 27L27 42" stroke="#c77dff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="16" stroke="#5bd6ff" strokeWidth="1.4" strokeDasharray="4 3" />
        </svg>
      );
    case 'collector':
      return <MapNodeSigil kind="merchant" size={size} />;
    case 'vigil':
      return <MapNodeSigil kind="boss" size={size} />;
    case 'sanctuary':
      return <MapNodeSigil kind="sanctuary" size={size} />;
    case 'prep':
      return <MapNodeSigil kind="preparation" size={size} />;
    case 'oracle':
    default:
      return (
        <svg {...common}>
          <path d="M6 24C11 14 17 10 24 10C31 10 37 14 42 24C37 34 31 38 24 38C17 38 11 34 6 24Z" stroke="#62d7e8" strokeWidth="2" fill="rgba(98,215,232,0.16)" />
          <circle cx="24" cy="24" r="6.5" stroke="#f0cf7b" strokeWidth="2" fill="rgba(240,207,123,0.24)" />
          <circle cx="24" cy="24" r="2.2" fill="#fff3c4" />
        </svg>
      );
  }
};
