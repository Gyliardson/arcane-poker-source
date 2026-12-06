import React from 'react';
import {
  POWER_MEDALLIONS,
  POWER_MEDALLIONS_MD,
  POWER_MEDALLIONS_SM,
} from '../assets/pixelAssets';

interface Props {
  powerId: string;
  size?: 16 | 32 | 48;
  className?: string;
}

export const PowerSigil: React.FC<Props> = ({ powerId, size = 48, className }) => {
  const src =
    size <= 16
      ? POWER_MEDALLIONS_SM[powerId] || POWER_MEDALLIONS_SM.transmutacao
      : size <= 32
      ? POWER_MEDALLIONS_MD[powerId] || POWER_MEDALLIONS_MD.transmutacao
      : POWER_MEDALLIONS[powerId] || POWER_MEDALLIONS.transmutacao;

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={`pixel-art ${className || ''}`.trim()}
      style={{ display: 'inline-block', objectFit: 'contain', flexShrink: 0 }}
      data-power-sigil
      draggable={false}
    />
  );
};
