import React, { useLayoutEffect, useState } from 'react';

interface Props {
  arenaRef: React.RefObject<HTMLElement | null>;
  active: boolean;
  stepKey: string;
  reducedMotion: boolean;
}

interface Tether {
  id: string;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  angle: number;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

function toRelRect(el: Element, base: DOMRect): Rect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left - base.left,
    top: r.top - base.top,
    right: r.right - base.left,
    bottom: r.bottom - base.top,
    cx: r.left - base.left + r.width / 2,
    cy: r.top - base.top + r.height / 2,
    width: r.width,
    height: r.height,
  };
}

function edgePoint(rect: Rect, targetX: number, targetY: number, inset = 0): { x: number; y: number } {
  const dx = targetX - rect.cx;
  const dy = targetY - rect.cy;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return { x: rect.cx, y: rect.cy };
  const hw = Math.max(1, rect.width / 2 - inset);
  const hh = Math.max(1, rect.height / 2 - inset);
  const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return { x: rect.cx + dx * scale, y: rect.cy + dy * scale };
}

function rectsOverlap(a: Rect, b: Rect, pad = 12): boolean {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

export const GuideBeaconOverlay: React.FC<Props> = ({ arenaRef, active, stepKey, reducedMotion }) => {
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [tethers, setTethers] = useState<Tether[]>([]);

  useLayoutEffect(() => {
    if (!active) {
      setTethers([]);
      return;
    }

    const measure = () => {
      const arena = arenaRef.current;
      if (!arena) return;
      const ar = arena.getBoundingClientRect();
      if (!ar.width || !ar.height) return;
      setSize({ w: ar.width, h: ar.height });

      const panel = arena.querySelector<HTMLElement>('[data-testid="duel-instruction"]');
      if (!panel || panel.getAttribute('aria-hidden') === 'true') {
        setTethers([]);
        return;
      }

      const placement = panel.getAttribute('data-placement');
      if (placement === 'center-trial' || placement === 'top-right-free') {
        setTethers([]);
        return;
      }

      const panelRect = toRelRect(panel, ar);
      if (!panelRect.width || !panelRect.height) {
        setTethers([]);
        return;
      }

      const targets = Array.from(arena.querySelectorAll('[data-instruction-highlight="true"]'));
      const computed: Tether[] = [];

      targets.forEach((el, idx) => {
        const targetRect = toRelRect(el, ar);
        if (!targetRect.width || !targetRect.height) return;
        if (rectsOverlap(panelRect, targetRect, 6)) return;

        const start = edgePoint(panelRect, targetRect.cx, targetRect.cy, 2);
        const rawEnd = edgePoint(targetRect, start.x, start.y, -7);
        const dx = rawEnd.x - start.x;
        const dy = rawEnd.y - start.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) return;

        // Subtle curve offset perpendicular to connector for artisanal brass elegance
        const bend = Math.min(26, dist * 0.14) * (dx >= 0 ? -1 : 1);
        const nx = -dy / dist;
        const ny = dx / dist;
        const cx = (start.x + rawEnd.x) / 2 + nx * bend;
        const cy = (start.y + rawEnd.y) / 2 + ny * bend;
        const angle = (Math.atan2(rawEnd.y - cy, rawEnd.x - cx) * 180) / Math.PI;

        computed.push({
          id: `${stepKey}-${idx}`,
          x1: start.x,
          y1: start.y,
          cx,
          cy,
          x2: rawEnd.x,
          y2: rawEnd.y,
          angle,
        });
      });

      setTethers(computed);
    };

    const raf = window.requestAnimationFrame(measure);
    const arena = arenaRef.current;
    const ro = arena && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && arena) ro.observe(arena);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [arenaRef, active, stepKey]);

  if (!active || tethers.length === 0 || !size.w || !size.h) return null;

  return (
    <svg
      className={`guide-beacon-svg ${reducedMotion ? 'is-reduced' : ''}`}
      viewBox={`0 0 ${size.w} ${size.h}`}
      width={size.w}
      height={size.h}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="guide-brass-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c99f49" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#f0cf7b" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#fff3c4" stopOpacity="1" />
        </linearGradient>
      </defs>
      {tethers.map((t) => {
        const d = `M ${t.x1.toFixed(1)} ${t.y1.toFixed(1)} Q ${t.cx.toFixed(1)} ${t.cy.toFixed(1)} ${t.x2.toFixed(1)} ${t.y2.toFixed(1)}`;
        return (
          <g key={t.id} className="guide-beacon-group">
            <path d={d} className="guide-beacon-glow" />
            <path d={d} className="guide-beacon-line" stroke="url(#guide-brass-grad)" />
            <circle cx={t.x1} cy={t.y1} r="3.4" className="guide-beacon-origin" />
            <g transform={`translate(${t.x2.toFixed(1)}, ${t.y2.toFixed(1)}) rotate(${t.angle.toFixed(1)})`}>
              <polygon points="5,0 -3.5,-4.2 -1.2,0 -3.5,4.2" className="guide-beacon-tip" />
            </g>
          </g>
        );
      })}
    </svg>
  );
};
