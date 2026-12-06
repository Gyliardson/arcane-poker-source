/* Arcane Poker — Pixel-Art Sprite & Crisp Geometric Icon Primitives (1:1 Native Grid, Zero Emojis) */
import React from 'react';
import {
  ARCHETYPE_SHIELDS,
  ARCHETYPE_SHIELDS_SM,
  CARD_ASSETS,
  HUD_SPRITES,
  SCENE_SPRITES,
} from '../assets/pixelAssets';

interface IconProps {
  size?: number;
  className?: string;
  title?: string;
}

const SpriteIcon: React.FC<{
  src: string;
  size: number;
  height?: number;
  className?: string;
  alt?: string;
}> = ({ src, size, height, className, alt = '' }) => (
  <img
    src={src}
    width={size}
    height={height ?? size}
    alt={alt}
    aria-hidden={alt === ''}
    className={`pixel-art ${className || ''}`.trim()}
    style={{ display: 'inline-block', objectFit: 'contain', flexShrink: 0 }}
    draggable={false}
  />
);

export const BrandCrestIcon: React.FC<IconProps> = ({ size = 32, className }) => {
  const useSm = size <= 40;
  return (
    <SpriteIcon
      src={useSm ? HUD_SPRITES.brandCrestSm : HUD_SPRITES.brandCrest}
      size={useSm ? 32 : 64}
      className={className}
    />
  );
};

export const SuitPip: React.FC<{
  suit: 'C' | 'D' | 'H' | 'S';
  size?: number;
  small?: boolean;
  className?: string;
}> = ({ suit, size = 12, small = false, className }) => (
  <SpriteIcon
    src={small ? CARD_ASSETS.suitSm[suit] : size <= 24 ? CARD_ASSETS.suitMd[suit] : CARD_ASSETS.suit[suit]}
    size={small ? 12 : size <= 24 ? 24 : 32}
    className={className}
  />
);

export const HeartIcon: React.FC<IconProps & { filled?: boolean }> = ({
  filled = true,
  className,
}) => (
  <SpriteIcon
    src={filled ? HUD_SPRITES.heartFull : HUD_SPRITES.heartEmpty}
    size={18}
    height={16}
    className={className}
  />
);

export const CrystalIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 22,
  filled = true,
  className,
}) => {
  if (size <= 16) {
    return <SpriteIcon src={HUD_SPRITES.arcanaGemSm} size={14} className={className} />;
  }
  return (
    <SpriteIcon
      src={filled ? HUD_SPRITES.arcanaGemFull : HUD_SPRITES.arcanaGemEmpty}
      size={22}
      className={className}
    />
  );
};

export const BossSkullIcon: React.FC<IconProps> = ({ className }) => (
  <SpriteIcon src={HUD_SPRITES.bossSkull} size={22} className={className} />
);

const DualSpriteIcon: React.FC<{
  smSrc: string;
  lgSrc: string;
  size?: number;
  className?: string;
}> = ({ smSrc, lgSrc, size = 16, className }) => {
  const useSm = size <= 20;
  return <SpriteIcon src={useSm ? smSrc : lgSrc} size={useSm ? 16 : 24} className={className} />;
};

export const CodexIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconCodexSm} lgSrc={HUD_SPRITES.iconCodex} size={size} className={className} />
);

export const SettingsIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconSettingsSm} lgSrc={HUD_SPRITES.iconSettings} size={size} className={className} />
);

export const RerollIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconRerollSm} lgSrc={HUD_SPRITES.iconReroll} size={size} className={className} />
);

export const FocusReticleIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconReticleSm} lgSrc={HUD_SPRITES.iconReticle} size={size} className={className} />
);

export const ChevronsRightIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconChevronsSm} lgSrc={HUD_SPRITES.iconChevrons} size={size} className={className} />
);

export const SwordCrossIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconSwordsSm} lgSrc={HUD_SPRITES.iconSwords} size={size} className={className} />
);

export const CrownIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconCrownSm} lgSrc={HUD_SPRITES.iconCrown} size={size} className={className} />
);

export const FlagIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <DualSpriteIcon smSrc={HUD_SPRITES.iconFlagSm} lgSrc={HUD_SPRITES.iconFlag} size={size} className={className} />
);

export const ArchetypeEmblem: React.FC<{
  archetypeId: string;
  isBoss?: boolean;
  accentColor?: string;
  size?: number;
  responsiveCompact?: boolean;
  className?: string;
}> = ({ archetypeId, isBoss = false, size = 56, responsiveCompact = false, className }) => {
  const key = isBoss ? 'boss' : archetypeId;
  const lgSrc = ARCHETYPE_SHIELDS[key] || ARCHETYPE_SHIELDS.sentinela;
  const smSrc = ARCHETYPE_SHIELDS_SM[key] || ARCHETYPE_SHIELDS_SM.sentinela;

  if (responsiveCompact) {
    return (
      <picture className={className} style={{ display: 'inline-block', flexShrink: 0 }}>
        <source media="(max-height: 780px) and (min-width: 1020px)" srcSet={smSrc} />
        <img
          src={lgSrc}
          alt=""
          aria-hidden="true"
          className="pixel-art enemy-shield-responsive-img"
          draggable={false}
        />
      </picture>
    );
  }

  const useSm = size <= 46;
  return (
    <SpriteIcon
      src={useSm ? smSrc : lgSrc}
      size={useSm ? 42 : 56}
      height={useSm ? 48 : 64}
      className={className}
    />
  );
};

/* Clean geometric micro-icons for compact controls and status tags */
export const MenuIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" className={className} aria-hidden="true">
    <line x1="3.5" y1="5.5" x2="16.5" y2="5.5" />
    <line x1="3.5" y1="10" x2="16.5" y2="10" />
    <line x1="3.5" y1="14.5" x2="16.5" y2="14.5" />
  </svg>
);

export const ChevronLeftIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12.8 4.6L7.4 10l5.4 5.4" />
    <polygon points="15.2,10 13.4,8.2 11.6,10 13.4,11.8" fill="currentColor" stroke="none" opacity="0.72" />
  </svg>
);

export const ArcaneAdvanceIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <polygon points="5,10 7.2,7.8 9.4,10 7.2,12.2" fill="currentColor" stroke="none" opacity="0.76" />
    <path d="M10.4 5.2L15.4 10l-5 4.8" />
    <line x1="8.8" y1="10" x2="14.6" y2="10" />
  </svg>
);

export const CheckIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="square" className={className} aria-hidden="true">
    <polyline points="4.5 10.5 8.5 14.5 15.5 6" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" className={className} aria-hidden="true">
    <line x1="5" y1="5" x2="15" y2="15" />
    <line x1="15" y1="5" x2="5" y2="15" />
  </svg>
);

export const ShieldIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="miter" className={className} aria-hidden="true">
    <path d="M10 2.5l6.5 2.8v4.5c0 4.1-2.8 6.8-6.5 7.9-3.7-1.1-6.5-3.8-6.5-7.9V5.3L10 2.5z" fill="currentColor" fillOpacity="0.2" />
  </svg>
);

export const AnchorIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" className={className} aria-hidden="true">
    <circle cx="10" cy="4.5" r="1.8" />
    <line x1="10" y1="6.3" x2="10" y2="16.8" />
    <path d="M5 11.5c0 3 2.2 5.3 5 5.3s5-2.3 5-5.3" />
    <line x1="7" y1="9" x2="13" y2="9" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
    <circle cx="10" cy="10" r="2.4" fill="currentColor" />
  </svg>
);

export const SilenceIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="6.8" />
    <line x1="5.2" y1="5.2" x2="14.8" y2="14.8" />
  </svg>
);

export const InfoIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="7.5" />
    <line x1="10" y1="9" x2="10" y2="14" />
    <circle cx="10" cy="6.2" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

export const CardMiniIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
    <rect x="4.5" y="2.5" width="11" height="15" rx="1" fill="currentColor" fillOpacity="0.14" />
    <polygon points="10,7 11.8,10 10,13 8.2,10" fill="currentColor" stroke="none" />
  </svg>
);

/* Arcane Compass-Dart Embark Glyph (replaces generic media-player triangle) */
export const PlayIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon points="3.5,10 6.2,7.4 8.2,10 6.2,12.6" fill="currentColor" opacity="0.62" />
    <path d="M7.6 5.2L16.4 10L7.6 14.8L9.8 10L7.6 5.2Z" fill="currentColor" stroke="currentColor" strokeWidth="0.6" strokeLinejoin="round" />
  </svg>
);

export const SparkIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon points="10,2 12.2,7.8 18,10 12.2,12.2 10,18 7.8,12.2 2,10 7.8,7.8" fill="currentColor" />
  </svg>
);

export const AlertIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="miter" className={className} aria-hidden="true">
    <polygon points="10,3 18,16.5 2,16.5" fill="currentColor" fillOpacity="0.18" />
    <line x1="10" y1="8.2" x2="10" y2="12.2" />
    <circle cx="10" cy="14.4" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

export const LabChartIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" className={className} aria-hidden="true">
    <polyline points="3 14.5 7.5 10 11 12.5 17 5.5" />
    <polyline points="13.5 5.5 17 5.5 17 9" />
    <line x1="3" y1="17" x2="17" y2="17" opacity="0.55" />
  </svg>
);

export const VolumeOnIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter" className={className} aria-hidden="true">
    <polygon points="3.5,7.5 7.5,7.5 11.5,4 11.5,16 7.5,12.5 3.5,12.5" fill="currentColor" fillOpacity="0.2" />
    <path d="M14 7.2c1.2 1.1 1.2 4.5 0 5.6" />
    <path d="M16.2 5c2.2 2.4 2.2 7.6 0 10" />
  </svg>
);

export const VolumeMuteIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter" className={className} aria-hidden="true">
    <polygon points="3.5,7.5 7.5,7.5 11.5,4 11.5,16 7.5,12.5 3.5,12.5" fill="currentColor" fillOpacity="0.14" />
    <line x1="13.8" y1="7.2" x2="18" y2="12.8" />
    <line x1="18" y1="7.2" x2="13.8" y2="12.8" />
  </svg>
);

export const FragmentShardIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={`vh-shard-icon ${className || ''}`.trim()} aria-hidden="true">
    <polygon points="10,2 15.5,7.5 13,18 7,18 4.5,7.5" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" />
    <line x1="10" y1="2" x2="10" y2="18" stroke="currentColor" strokeWidth="1.2" opacity="0.72" />
  </svg>
);

export const UpgradeStarIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon points="10,2 12.6,7.4 18,10 12.6,12.6 10,18 7.4,12.6 2,10 7.4,7.4" fill="rgba(240,207,123,0.34)" stroke="#f0cf7b" strokeWidth="1.5" />
  </svg>
);

export const MerchantScaleIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
    <line x1="10" y1="3" x2="10" y2="16.5" />
    <line x1="4" y1="6.5" x2="16" y2="6.5" />
    <path d="M4 6.5L2.5 11.5H5.5L4 6.5ZM16 6.5L14.5 11.5H17.5L16 6.5Z" fill="currentColor" fillOpacity="0.2" />
    <line x1="6.5" y1="16.5" x2="13.5" y2="16.5" />
  </svg>
);

export const WagerSealIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="6.8" fill="currentColor" fillOpacity="0.16" />
    <polygon points="10,5.8 13.5,10 10,14.2 6.5,10" stroke="#f0cf7b" fill="rgba(240,207,123,0.28)" />
  </svg>
);

export const CompassWatermark: React.FC<{ className?: string }> = ({ className }) => (
  <SpriteIcon src={SCENE_SPRITES.chronicleCompass} size={192} className={className} />
);
