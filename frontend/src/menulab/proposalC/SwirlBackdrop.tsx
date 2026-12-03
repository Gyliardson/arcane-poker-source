import React, { useRef } from 'react';
import { useCanvasLoop } from '../hooks';

interface Props {
  reducedMotion: boolean;
  /** Shifts palette bias slightly toward the hovered card's arcane color. */
  accent: 'idle' | 'expedition' | 'chronicle' | 'duel';
  className?: string;
}

/**
 * Balatro-inspired undulating domain-warped baize vortex rendered on a compact
 * 180x104 backing buffer and scaled smoothly across the viewport. Completely
 * static (1 still frame) in Movimento Reduzido.
 */
export const SwirlBackdrop: React.FC<Props> = ({ reducedMotion, accent, className }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accentRef = useRef(accent);
  accentRef.current = accent;

  useCanvasLoop(
    canvasRef,
    (ctx, t, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const mode = accentRef.current;

      // Subtle tint modulation per focused card (always anchored in emerald-obsidian-amethyst)
      const rBoost = mode === 'expedition' ? 14 : mode === 'duel' ? 18 : 0;
      const gBoost = mode === 'chronicle' ? 14 : mode === 'expedition' ? 8 : 0;
      const bBoost = mode === 'duel' ? 22 : mode === 'chronicle' ? 10 : 0;

      const phase = t * 0.52;
      const cx = w * 0.56;
      const cy = h * 0.52;
      const invScale = 1 / Math.max(w, h);

      let idx = 0;
      for (let y = 0; y < h; y++) {
        const dy = (y - cy) * invScale * 2.4;
        for (let x = 0; x < w; x++) {
          const dx = (x - cx) * invScale * 2.4;
          const dist = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);

          // Domain-warped swirl bands
          const swirl = ang * 2.0 + dist * 3.1 - phase * 0.65;
          const u = dx + 0.34 * Math.sin(swirl + 0.7 * Math.cos(dy * 2.8 + phase * 0.5));
          const v = dy + 0.34 * Math.cos(swirl - 0.7 * Math.sin(dx * 2.8 - phase * 0.4));
          const wave = Math.sin(u * 4.2 + Math.cos(v * 3.8 + phase * 0.75));
          const band = 0.5 + 0.5 * wave;
          const rim = 0.5 + 0.5 * Math.sin(dist * 7.0 - phase * 1.1 + wave * 2.2);

          // Blend 3 tactile arcane tones: obsidian abyss, baize emerald, and deep amethyst
          const vig = Math.max(0.28, 1 - dist * 0.48);
          let r = (10 + band * 14 + rim * 26 + rBoost * band) * vig;
          let g = (22 + band * 56 + rim * 16 + gBoost * band) * vig;
          let b = (28 + (1 - band) * 34 + rim * 42 + bBoost * rim) * vig;

          // Subtle burnished-gold filament along crest ridges
          if (wave > 0.78 && rim > 0.68) {
            const crest = (wave - 0.78) * (rim - 0.68) * 14.0;
            r += crest * 165;
            g += crest * 120;
            b += crest * 34;
          }

          data[idx++] = r > 255 ? 255 : r < 0 ? 0 : r;
          data[idx++] = g > 255 ? 255 : g < 0 ? 0 : g;
          data[idx++] = b > 255 ? 255 : b < 0 ? 0 : b;
          data[idx++] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { reducedMotion, fps: 22, fixedSize: { w: 180, h: 104 } }
  );

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
};
