import { useEffect } from 'react';
import type { RefObject } from 'react';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Proposal A lighting rig.
 *
 * Two light sources exist: the fixed candle (always on, low intensity) and a "reading lamp" that
 * follows the pointer. For every `[data-lit]` object the rig publishes:
 *   --lit  0..1  how brightly the object is illuminated
 *   --sx/--sy    cast-shadow offset pointing away from the pointer light
 * and for the root: --lx/--ly (pointer light in px). The candle is `[data-candle]`.
 * With `enabled=false` (Movimento Reduzido) the pointer light rests on the candle and nothing animates.
 */
export function useLightRig(rootRef: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const state = { x: 0, y: 0, tx: 0, ty: 0, ready: false };
    let raf = 0;

    const metrics = () => {
      const rr = root.getBoundingClientRect();
      const scale = parseFloat(getComputedStyle(root).fontSize) / 16 || 1;
      const candle = root.querySelector<HTMLElement>('[data-candle]');
      const cr = candle?.getBoundingClientRect();
      const cx = cr ? cr.left + cr.width * 0.5 - rr.left : rr.width * 0.82;
      const cy = cr ? cr.top + cr.height * 0.26 - rr.top : rr.height * 0.18;
      return { rr, scale, cx, cy };
    };

    const paint = () => {
      const { rr, scale, cx, cy } = metrics();
      if (!state.ready) {
        state.x = state.tx = cx;
        state.y = state.ty = cy;
        state.ready = true;
      }
      root.style.setProperty('--lx', `${state.x.toFixed(1)}px`);
      root.style.setProperty('--ly', `${state.y.toFixed(1)}px`);
      const objs = root.querySelectorAll<HTMLElement>('[data-lit]');
      objs.forEach((el) => {
        const r = el.getBoundingClientRect();
        const ox = r.left + r.width / 2 - rr.left;
        const oy = r.top + r.height / 2 - rr.top;
        const dp = Math.hypot(ox - state.x, oy - state.y);
        const dc = Math.hypot(ox - cx, oy - cy);
        const lit = Math.min(1, Math.max(0.64 * Math.exp(-((dc / (620 * scale)) ** 2)), Math.exp(-((dp / (380 * scale)) ** 2))));
        el.style.setProperty('--lit', lit.toFixed(3));
        el.style.setProperty('--sx', `${clamp(((ox - state.x) / rr.width) * 52, -22, 22).toFixed(1)}px`);
        el.style.setProperty('--sy', `${(clamp(((oy - state.y) / rr.height) * 52, -22, 22) + 8).toFixed(1)}px`);
      });
    };

    const step = () => {
      state.x += (state.tx - state.x) * 0.1;
      state.y += (state.ty - state.y) * 0.1;
      paint();
      if (Math.abs(state.tx - state.x) > 0.4 || Math.abs(state.ty - state.y) > 0.4) {
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };

    paint();
    const ro = new ResizeObserver(() => {
      state.ready = false;
      paint();
    });
    ro.observe(root);

    const onMove = (ev: PointerEvent) => {
      const rr = root.getBoundingClientRect();
      state.tx = ev.clientX - rr.left;
      state.ty = ev.clientY - rr.top;
      kick();
    };
    const onLeave = () => {
      const { cx, cy } = metrics();
      state.tx = cx;
      state.ty = cy;
      kick();
    };
    if (enabled) {
      root.addEventListener('pointermove', onMove, { passive: true });
      root.addEventListener('pointerleave', onLeave, { passive: true });
    }
    return () => {
      ro.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [rootRef, enabled]);
}
