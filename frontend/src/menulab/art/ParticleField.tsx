import React, { useMemo, useRef } from 'react';
import { useCanvasLoop } from '../hooks';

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
  /** Particle count at 1080p; scaled by canvas area so density stays constant. */
  density?: number;
  /** CSS rgb triplet, e.g. "255,196,120". */
  rgb: string;
  /** Maximum alpha of the brightest particle. */
  alpha?: number;
  /** Vertical drift in canvas heights per second (negative rises). */
  rise?: number;
  /** Radius multiplier. */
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

/** Soft additive dust or mote field. Sleeps when hidden; renders one still frame when reduced. */
export const ParticleField: React.FC<Props> = ({
  reducedMotion,
  density = 70,
  rgb,
  alpha = 0.55,
  rise = -0.012,
  size = 1,
  className,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const motes = useMemo<Mote[]>(() => {
    const rnd = seededRandom(20260511);
    return Array.from({ length: 160 }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.6 + rnd() * 1.9,
      phase: rnd() * Math.PI * 2,
      speed: 0.25 + rnd() * 0.9,
      drift: (rnd() - 0.5) * 0.02,
    }));
  }, []);

  useCanvasLoop(
    ref,
    (ctx, t, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const scale = Math.max(0.6, h / 1080);
      const count = Math.min(motes.length, Math.round(density * ((w * h) / (1920 * 1080)) ** 0.6 + density * 0.4));
      for (let i = 0; i < count; i++) {
        const m = motes[i];
        const y = (((m.y + rise * t * m.speed) % 1) + 1) % 1;
        const x = (((m.x + m.drift * t + Math.sin(t * 0.3 * m.speed + m.phase) * 0.012) % 1) + 1) % 1;
        const tw = 0.55 + 0.45 * Math.sin(t * 0.9 * m.speed + m.phase);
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
    },
    { reducedMotion, fps: 30, maxDpr: 1 }
  );

  return <canvas ref={ref} className={className} aria-hidden="true" />;
};
