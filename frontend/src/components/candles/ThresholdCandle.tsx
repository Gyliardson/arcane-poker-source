import { useId, useRef } from 'react';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import { AlertIcon } from '../ArcaneIcons';
import { ThresholdCandleArt } from './ThresholdCandleArt';
import { useCandleFrames } from './useCandleFrames';
import { paintThresholdCandle, type ThresholdState } from './thresholdCandlePaint';
import './candles.css';

export function ThresholdCandle({ state, motion = 'normal' }: {
  state: ThresholdState;
  motion?: 'normal' | 'fast' | 'reduced';
}) {
  const uid = useId();
  const crest = useRef<HTMLDivElement>(null);
  const paint = useRef<ReturnType<typeof paintThresholdCandle> | null>(null);

  useCandleFrames((_now, dt, reduced) => {
    if (!crest.current) return;
    paint.current ??= paintThresholdCandle(crest.current, state);
    paint.current(state, dt, reduced, motion === 'fast' ? 1.5 : 1);
  }, motion === 'reduced');

  return (
    <div ref={crest} className="vh-threshold-crest" aria-hidden="true" data-candle-state={state}>
      <span className="threshold-candle" data-reduced-motion={motion === 'reduced'}>
        <img src={HUD_SPRITES.candleArcane} width={36} height={104} alt="" className="pixel-art" draggable={false} />
        <ThresholdCandleArt uid={uid} />
      </span>
      {state === 'error' && <span className="vh-threshold-alert-badge"><AlertIcon size={14} /></span>}
    </div>
  );
}
