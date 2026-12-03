import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { LAUNCH_FAILSAFE_MS } from './motion';
import type { ModeId } from './types';

/** True when the player chose Movimento Reduzido in-game or the OS requests reduced motion. */
export function useReducedMotionFlag(gameReduced: boolean): boolean {
  const [osReduced, setOsReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setOsReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return gameReduced || osReduced;
}

interface PointerFieldOptions {
  enabled: boolean;
  /** 0..1 smoothing factor applied per frame (lower is heavier). */
  ease?: number;
}

/**
 * Publishes the pointer position as CSS custom properties on `ref`:
 *   --px / --py : -1..1 relative to the element center (parallax drivers)
 *   --mx / --my : 0..100 percentages (light and glow origins)
 * Values are smoothed on a single rAF loop that sleeps once the target is reached.
 */
export function usePointerField(ref: RefObject<HTMLElement | null>, options: PointerFieldOptions): void {
  const { enabled, ease = 0.12 } = options;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (px: number, py: number) => {
      el.style.setProperty('--px', px.toFixed(4));
      el.style.setProperty('--py', py.toFixed(4));
      el.style.setProperty('--mx', (50 + px * 50).toFixed(2));
      el.style.setProperty('--my', (50 + py * 50).toFixed(2));
    };
    apply(0, 0);
    if (!enabled) return;

    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let raf = 0;

    const step = () => {
      current.x += (target.x - current.x) * ease;
      current.y += (target.y - current.y) * ease;
      apply(current.x, current.y);
      if (Math.abs(target.x - current.x) > 0.001 || Math.abs(target.y - current.y) > 0.001) {
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };
    const onMove = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      target.x = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width) * 2 - 1));
      target.y = Math.max(-1, Math.min(1, ((ev.clientY - r.top) / r.height) * 2 - 1));
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, enabled, ease]);
}

/**
 * Plays a short visual transition, then runs the real mode handler. When motion is reduced the
 * handler runs immediately, so Movimento Reduzido never delays navigation.
 */
export function useLaunch(reducedMotion: boolean, durationMs: number) {
  const [launching, setLaunching] = useState<ModeId | null>(null);
  const lockRef = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    },
    []
  );

  const launch = useCallback(
    (id: ModeId, action: () => void) => {
      if (lockRef.current) return;
      if (reducedMotion || durationMs <= 0) {
        action();
        return;
      }
      lockRef.current = true;
      setLaunching(id);
      timers.current.push(window.setTimeout(action, durationMs));
      timers.current.push(
        window.setTimeout(() => {
          lockRef.current = false;
          setLaunching(null);
        }, durationMs + LAUNCH_FAILSAFE_MS)
      );
    },
    [reducedMotion, durationMs]
  );

  return { launching, launch };
}

interface CanvasLoopOptions {
  reducedMotion: boolean;
  /** Target frames per second (the loop never exceeds the display refresh rate). */
  fps?: number;
  /** Device pixel ratio cap to keep fill-rate predictable. */
  maxDpr?: number;
  /** Fixed backing-store resolution; when set the canvas is scaled by CSS instead of by DPR. */
  fixedSize?: { w: number; h: number };
}

export type CanvasDraw = (ctx: CanvasRenderingContext2D, timeSec: number, w: number, h: number, dtSec: number) => void;

/** Runs a throttled canvas animation that sleeps when hidden and renders one still frame when reduced. */
export function useCanvasLoop(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  draw: CanvasDraw,
  options: CanvasLoopOptions
): void {
  const { reducedMotion, fps = 30, maxDpr = 1.5, fixedSize } = options;
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      if (fixedSize) {
        canvas.width = fixedSize.w;
        canvas.height = fixedSize.h;
        w = fixedSize.w;
        h = fixedSize.h;
      } else {
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        const rect = canvas.getBoundingClientRect();
        w = Math.max(1, Math.round(rect.width * dpr));
        h = Math.max(1, Math.round(rect.height * dpr));
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) drawRef.current(ctx, 0, w, h, 0);
    });
    ro.observe(canvas);

    if (reducedMotion) {
      drawRef.current(ctx, 0, w, h, 0);
      return () => ro.disconnect();
    }

    let raf = 0;
    let last = performance.now();
    const start = last;
    const frameGap = 1000 / fps;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - last < frameGap) return;
      const dt = (now - last) / 1000;
      last = now;
      drawRef.current(ctx, (now - start) / 1000, w, h, Math.min(dt, 0.1));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [canvasRef, reducedMotion, fps, maxDpr, fixedSize?.w, fixedSize?.h]);
}
