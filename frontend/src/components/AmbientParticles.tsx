import React, { useEffect, useMemo, useRef } from 'react';

interface Mote {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  drift: number;
}

interface Props {
  reducedMotion: boolean;
  density?: number;
  rgb?: string;
  alpha?: number;
  rise?: number;
  size?: number;
  className?: string;
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Lightweight ambient dust motes canvas. Sleeps when hidden; draws 1 still frame in Reduced Motion. */
export const AmbientParticles: React.FC<Props> = ({
  reducedMotion,
  density = 56,
  rgb = '205,232,226',
  alpha = 0.4,
  rise = -0.013,
  size = 1.05,
  className,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const motes = useMemo<Mote[]>(() => {
    const rnd = seededRandom(20260728);
    return Array.from({ length: 140 }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.65 + rnd() * 1.8,
      phase: rnd() * Math.PI * 2,
      speed: 0.25 + rnd() * 0.85,
      drift: (rnd() - 0.5) * 0.018,
    }));
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      canvas.width = w;
      canvas.height = h;
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const scale = Math.max(0.65, h / 1080);
      const count = Math.min(motes.length, Math.round(density * ((w * h) / (1920 * 1080)) ** 0.6 + density * 0.4));
      for (let i = 0; i < count; i++) {
        const m = motes[i];
        const y = (((m.y + rise * t * m.speed) % 1) + 1) % 1;
        const x = (((m.x + m.drift * t + Math.sin(t * 0.3 * m.speed + m.phase) * 0.012) % 1) + 1) % 1;
        const tw = 0.52 + 0.48 * Math.sin(t * 0.9 * m.speed + m.phase);
        const px = x * w;
        const py = y * h;
        const rad = m.r * size * scale * 2.4;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(${rgb},${(alpha * tw).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) draw(0);
    });
    ro.observe(canvas);

    if (reducedMotion) {
      draw(0);
      return () => ro.disconnect();
    }

    let raf = 0;
    let last = performance.now();
    const start = last;
    const frameGap = 1000 / 28;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || now - last < frameGap) return;
      last = now;
      draw((now - start) / 1000);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [motes, reducedMotion, density, rgb, alpha, rise, size]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
};
