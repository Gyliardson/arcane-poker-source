import { useLayoutEffect, useRef } from 'react';

type CandleFrame = (now: number, elapsed: number, reduced: boolean) => void;

// Animation frames drive the art only. The clock and connection state belong to the caller.
export function useCandleFrames(draw: CandleFrame, reducedMotion: boolean, obscured = false) {
  const current = useRef(draw);
  useLayoutEffect(() => {
    current.current = draw;
    if (reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(performance.now(), 0, true);
    }
  });

  useLayoutEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previous = 0;

    function tick(now: number) {
      // Keep the reference sampling cadence, even on a high-refresh panel.
      if (now - previous >= 28) {
        current.current(now, Math.min(0.06, (now - previous) / 1000), false);
        previous = now;
      }
      frame = requestAnimationFrame(tick);
    }

    function update() {
      cancelAnimationFrame(frame);
      previous = performance.now();
      const reduced = reducedMotion || preference.matches;
      current.current(previous, 0, reduced);
      if (!reduced && !obscured && !document.hidden) frame = requestAnimationFrame(tick);
    }

    update();
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [reducedMotion, obscured]);
}
