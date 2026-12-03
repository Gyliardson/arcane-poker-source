import React from 'react';

interface Props {
  artifactId: string;
  size?: number;
  className?: string;
}

/**
 * Bespoke multi-layered geometric inline SVG sigils for all 12 Passive Artifacts (Pixel Arcano Clean).
 * Each artifact rests inside an obsidian-and-brass beveled medallion plate so it reads cleanly
 * both at 15px in the duel HUD relic strip and at 28-30px in Merchant/Reward chambers.
 */
export const ArtifactSigil: React.FC<Props> = ({ artifactId, size = 24, className }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    className,
    'aria-hidden': true as const,
  };

  const renderGlyph = () => {
    switch (artifactId) {
      case 'reservatorio_arcano':
        return (
          <>
            <path
              d="M12 3.8L17.5 8.8L15.4 18.6H8.6L6.5 8.8L12 3.8Z"
              stroke="#62d7e8"
              strokeWidth="1.5"
              fill="rgba(98,215,232,0.22)"
              strokeLinejoin="round"
            />
            <polygon points="12,5 15.6,8.8 12,12 8.4,8.8" fill="rgba(224,247,255,0.28)" />
            <path d="M12 7.2V15.4M9.2 11.4H14.8" stroke="#fff3c4" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case 'ressonancia_do_destino':
        return (
          <>
            <rect
              x="6.5"
              y="4.6"
              width="11"
              height="14.8"
              rx="1.6"
              stroke="#f0cf7b"
              strokeWidth="1.45"
              fill="rgba(240,207,123,0.14)"
            />
            <circle cx="12" cy="12" r="3.4" stroke="#d88be8" strokeWidth="1.5" fill="rgba(199,125,255,0.25)" />
            <circle cx="12" cy="12" r="1.3" fill="#fff3c4" />
            <path d="M12 6.8V8.2M12 15.8V17.2" stroke="#f0cf7b" strokeWidth="1.2" strokeLinecap="round" />
          </>
        );
      case 'meditacao_profunda':
        return (
          <>
            <circle cx="12" cy="12" r="7.2" stroke="#62d7e8" strokeWidth="1.4" strokeDasharray="3 1.8" />
            <polygon
              points="12,6.2 16,12 12,17.8 8,12"
              stroke="#f0cf7b"
              strokeWidth="1.45"
              fill="rgba(98,215,232,0.24)"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="1.4" fill="#fff3c4" />
          </>
        );
      case 'fluxo_residual':
        return (
          <>
            <path d="M5.8 12.8C5.8 8.8 8.8 5.8 12.8 5.8C15.5 5.8 17.6 7.3 18.3 9.7" stroke="#62d7e8" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M18.2 11.2C18.2 15.2 15.2 18.2 11.2 18.2C8.5 18.2 6.4 16.7 5.7 14.3" stroke="#f0cf7b" strokeWidth="1.6" strokeLinecap="round" />
            <polygon points="18.6,10.2 16.4,9.6 18.1,7.8" fill="#62d7e8" />
            <polygon points="5.4,13.8 7.6,14.4 5.9,16.2" fill="#f0cf7b" />
            <circle cx="12" cy="12" r="2.1" fill="#e0f7ff" />
          </>
        );
      case 'pacto_carmesim':
        return (
          <>
            <path
              d="M12 4C12 4 17.5 10 17.5 14.1A5.5 5.5 0 0 1 6.5 14.1C6.5 10 12 4 12 4Z"
              stroke="#fb7185"
              strokeWidth="1.55"
              fill="rgba(219,58,69,0.28)"
            />
            <path d="M9.6 14.2H14.4M12 11.8V16.6" stroke="#fff3c4" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case 'lente_astral':
        return (
          <>
            <path
              d="M3.8 12C6 8 8.9 6.3 12 6.3C15.1 6.3 18 8 20.2 12C18 16 15.1 17.7 12 17.7C8.9 17.7 6 16 3.8 12Z"
              stroke="#62d7e8"
              strokeWidth="1.5"
              fill="rgba(91,214,255,0.16)"
            />
            <circle cx="12" cy="12" r="3.1" stroke="#f0cf7b" strokeWidth="1.5" fill="#0d2638" />
            <circle cx="12" cy="12" r="1.2" fill="#fff3c4" />
          </>
        );
      case 'egide_recursiva':
        return (
          <>
            <path
              d="M12 4L18.2 6.8V11.8C18.2 15.9 15.4 18.8 12 20C8.6 18.8 5.8 15.9 5.8 11.8V6.8L12 4Z"
              stroke="#4be3a0"
              strokeWidth="1.55"
              fill="rgba(75,227,160,0.2)"
              strokeLinejoin="round"
            />
            <polyline points="9.2,12 11.4,14.2 15.2,9.8" stroke="#fff3c4" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'cadinho_duplo':
        return (
          <>
            <polygon points="8.6,5.2 12.6,12 8.6,18.8 4.6,12" stroke="#f0cf7b" strokeWidth="1.5" fill="rgba(240,207,123,0.2)" strokeLinejoin="round" />
            <polygon points="15.4,5.2 19.4,12 15.4,18.8 11.4,12" stroke="#62d7e8" strokeWidth="1.5" fill="rgba(98,215,232,0.2)" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="1.3" fill="#fff3c4" />
          </>
        );
      case 'grimorio_fluido':
        return (
          <>
            <rect x="4.8" y="5.4" width="6.4" height="13.2" rx="1.1" stroke="#c99f49" strokeWidth="1.45" fill="rgba(201,159,73,0.18)" />
            <rect x="12.8" y="5.4" width="6.4" height="13.2" rx="1.1" stroke="#62d7e8" strokeWidth="1.45" fill="rgba(98,215,232,0.18)" />
            <path d="M9.6 9.8H14.4M14.4 14.2H9.6" stroke="#fff3c4" strokeWidth="1.45" strokeLinecap="round" />
          </>
        );
      case 'selo_do_sabotador':
        return (
          <>
            <circle cx="12" cy="12" r="6.8" stroke="#c77dff" strokeWidth="1.5" fill="rgba(199,125,255,0.18)" />
            <path d="M8.2 15.8L15.8 8.2M8.8 8.8L15.2 15.2" stroke="#fff3c4" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case 'amuleto_do_mercador':
        return (
          <>
            <circle cx="12" cy="12" r="6.8" stroke="#f0cf7b" strokeWidth="1.6" fill="rgba(240,207,123,0.18)" />
            <polygon points="12,7.6 15.5,12 12,16.4 8.5,12" stroke="#4be3a0" strokeWidth="1.4" fill="rgba(75,227,160,0.3)" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="1.1" fill="#fff3c4" />
          </>
        );
      case 'ampulheta_da_convergencia':
        return (
          <>
            <path
              d="M7.4 5.2H16.6L12.8 11.7L16.6 18.8H7.4L11.2 12.3L7.4 5.2Z"
              stroke="#f0cf7b"
              strokeWidth="1.5"
              fill="rgba(199,125,255,0.22)"
              strokeLinejoin="round"
            />
            <line x1="6.2" y1="5.2" x2="17.8" y2="5.2" stroke="#fff3c4" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="6.2" y1="18.8" x2="17.8" y2="18.8" stroke="#fff3c4" strokeWidth="1.6" strokeLinecap="round" />
          </>
        );
      default:
        return (
          <polygon points="12,4.2 19,12 12,19.8 5,12" stroke="#f0cf7b" strokeWidth="1.6" fill="rgba(240,207,123,0.2)" />
        );
    }
  };

  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10.8" fill="#0d1323" stroke="rgba(201,159,73,0.52)" strokeWidth="1.1" />
      <circle cx="12" cy="12" r="9.3" stroke="rgba(255,243,196,0.14)" strokeWidth="0.7" />
      {renderGlyph()}
    </svg>
  );
};
