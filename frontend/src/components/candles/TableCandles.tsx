import { useId, useRef } from 'react';
import { TableCandleArt } from './TableCandleArt';
import { paintTableCandle, type CandleClock } from './tableCandlePaint';
import { useCandleFrames } from './useCandleFrames';
import './candles.css';

type Side = 'opponent' | 'player';

function formatClock(seconds: number) {
  const clamped = Math.max(0, Math.ceil(seconds));
  return Math.floor(clamped / 60) + ':' + (clamped % 60).toString().padStart(2, '0');
}

export function TableCandles({ opponent, player, active, motion, clocks, obscured }: {
  opponent: string;
  player: string;
  active?: Side;
  motion: 'normal' | 'fast' | 'reduced';
  clocks?: Partial<Record<Side, CandleClock>>;
  obscured?: boolean;
}) {
  const uid = useId();
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const painters = useRef<ReturnType<typeof paintTableCandle>[] | null>(null);

  useCandleFrames((now, dt, reduced) => {
    if (!left.current || !right.current) return;
    painters.current ??= [paintTableCandle(left.current, 'opponent'), paintTableCandle(right.current, 'player')];
    const [paintOpponent, paintPlayer] = painters.current;
    const speed = motion === 'fast' ? 1.5 : 1;
    paintOpponent(clocks?.opponent, active === 'opponent', now, dt, reduced, speed);
    paintPlayer(clocks?.player, active === 'player', now, dt, reduced, speed);
  }, motion === 'reduced', obscured);

  return (
    <div className="table-candles" data-testid="table-candles" aria-hidden="true">
      {(['opponent', 'player'] as const).map(side => (
        <div key={side} ref={side === 'opponent' ? left : right}
          className={['table-candle-unit', 'owner-' + side, active !== side && 'candle-idle'].filter(Boolean).join(' ')}>
          <div className="table-candle-sconce">
            <div className="table-candle-glow" />
            <TableCandleArt uid={uid + '-' + side} />
          </div>
          <div className="table-candle-plaque">
            <span className="table-candle-owner">{side === 'opponent' ? opponent : player}</span>
            {clocks?.[side] && <span className="table-candle-time tabular-nums">{formatClock(clocks[side].remainingSeconds)}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
