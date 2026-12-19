import { buildUnifiedFlamePath, lerpNum, rgbStr, rgbaStr, sampleTimerPalette, smoothstep } from './candleFlame';
import { tableCandleParts } from './tableCandleParts';

/** Confirmed display values supplied by the consumer. This renderer never subtracts elapsed time. */
export interface CandleClock {
  remainingSeconds: number;
  maxSeconds: number;
  restorationId?: number;
}

const REFORGE_MS = 1150;

export function paintTableCandle(unit: HTMLElement, side: 'player' | 'opponent') {
  const ref = tableCandleParts(unit);
  let phase = side === 'player' ? 0.4 : 2.7;
  let beadPhase = side === 'player' ? 0.15 : 0.65;
  let displayedSeconds: number | undefined;
  let lastRestoration: number | undefined;
  let restoreStart: number | undefined;
  let restoreFrom = 0;

  return (clock: CandleClock | undefined, active: boolean, now: number, dt: number, reduced: boolean, speed: number) => {
    const maximum = Math.max(1, clock?.maxSeconds ?? 1);
    const seconds = clock ? Math.max(0, Math.min(maximum, clock.remainingSeconds)) : Infinity;
    if (clock?.restorationId !== lastRestoration && clock?.restorationId !== undefined && displayedSeconds !== undefined && !reduced) {
      restoreStart = now;
      restoreFrom = Math.min(displayedSeconds / maximum, 0.35);
    }
    lastRestoration = clock?.restorationId;
    if (!clock || reduced || (restoreStart !== undefined && now - restoreStart >= REFORGE_MS)) {
      restoreStart = undefined;
    }

    // Interpolate toward each snapshot. Only a new snapshot can advance the timer.
    displayedSeconds = clock && Number.isFinite(displayedSeconds) && !reduced
      ? lerpNum(displayedSeconds!, seconds, 1 - Math.exp(-dt * 15))
      : seconds;
    let ratio = clock ? displayedSeconds / maximum : 1;
    let effSeconds = displayedSeconds;
    const restoreT = restoreStart === undefined ? -1 : (now - restoreStart) / REFORGE_MS;
    if (restoreT >= 0) {
      const growEase = 1 - Math.pow(1 - Math.min(1, restoreT / 0.72), 3);
      ratio = lerpNum(restoreFrom, seconds / maximum, growEase);
      effSeconds = lerpNum(maximum * restoreFrom, seconds, restoreT);
    }
    const meltProgress = 1 - ratio;
    const urgencyFactor = 1 - smoothstep(4.5, 14, effSeconds);
    if (!reduced) {
      phase += dt * speed * (1.22 + urgencyFactor * 0.22);
      beadPhase = (beadPhase + dt * 0.24 * speed) % 1;
    }

    // The palette follows the same continuous thermal curve as the wax.
    const pal = sampleTimerPalette(effSeconds);
    const f = (n: number) => n.toFixed(2);

    ref.haloStop0.setAttribute('stop-color', rgbStr(pal.haloInner));
    ref.haloStop0.setAttribute('stop-opacity', active ? '0.64' : '0.26');
    ref.haloStop1.setAttribute('stop-color', rgbStr(pal.haloOuter));
    ref.haloStop1.setAttribute('stop-opacity', active ? '0.30' : '0.12');
    ref.outerStop0.setAttribute('stop-color', rgbStr(pal.outerTop));
    ref.outerStop1.setAttribute('stop-color', rgbStr(pal.outerMid));
    ref.outerStop2.setAttribute('stop-color', rgbStr(pal.outerBase));
    ref.innerStop0.setAttribute('stop-color', rgbStr(pal.innerTop));
    ref.innerStop1.setAttribute('stop-color', rgbStr(pal.innerMid));

    // Wax geometry inside 58x114 viewBox (brass saucer lip sits at y=90)
    const waxHeight = 8 + ratio * 44;
    const waxTopY = 90 - waxHeight;
    const wickTopY = waxTopY - 3.3;

    ref.waxMain.setAttribute('y', f(waxTopY));
    ref.waxMain.setAttribute('height', f(waxHeight));
    ref.waxHighlight.setAttribute('y', f(waxTopY));
    ref.waxHighlight.setAttribute('height', f(waxHeight));
    ref.waxShadow.setAttribute('y', f(waxTopY));
    ref.waxShadow.setAttribute('height', f(waxHeight));
    ref.waxRim.setAttribute('cy', f(waxTopY + 1.2));
    ref.waxCupGlow.setAttribute('cy', f(waxTopY + 1.4));
    ref.waxCupGlow.setAttribute('fill', rgbStr(pal.cupGlow));

    // Molten wax pool in saucer grows as candle burns and contracts during Alchemical Reforging
    const poolRx = 6.8 + meltProgress * 5.6;
    const poolRy = 1.7 + meltProgress * 1.45;
    ref.waxPoolOuter.setAttribute('rx', f(poolRx));
    ref.waxPoolOuter.setAttribute('ry', f(poolRy));
    ref.waxPoolInner.setAttribute('rx', f(poolRx * 0.62));
    ref.waxPoolInner.setAttribute('ry', f(poolRy * 0.56));

    // Organic wax drips adapting to remaining column height
    const d1H = Math.min(waxHeight - 1, 5.2 + meltProgress * 13.5);
    const d2H = Math.min(waxHeight - 1, 3.6 + meltProgress * 10.5);
    const d3H = Math.min(waxHeight - 1, 2.2 + meltProgress * 8.2);
    ref.drip1.setAttribute(
      'd',
      `M23.5 ${f(waxTopY + 1.4)} C23.0 ${f(waxTopY + 1.4 + d1H * 0.55)} 23.1 ${f(waxTopY + 1.4 + d1H)} 24.3 ${f(waxTopY + 1.4 + d1H)} C25.3 ${f(waxTopY + 1.4 + d1H)} 25.4 ${f(waxTopY + 1.4 + d1H * 0.6)} 25.1 ${f(waxTopY + 1.4)} Z`,
    );
    ref.drip2.setAttribute(
      'd',
      `M31.5 ${f(waxTopY + 1.4)} C31.2 ${f(waxTopY + 1.4 + d2H * 0.6)} 31.3 ${f(waxTopY + 1.4 + d2H)} 32.4 ${f(waxTopY + 1.4 + d2H)} C33.3 ${f(waxTopY + 1.4 + d2H)} 33.5 ${f(waxTopY + 1.4 + d2H * 0.55)} 33.1 ${f(waxTopY + 1.4)} Z`,
    );
    ref.drip3.setAttribute(
      'd',
      `M27.2 ${f(waxTopY + 1.9)} C26.9 ${f(waxTopY + 1.9 + d3H * 0.6)} 27.0 ${f(waxTopY + 1.9 + d3H)} 27.9 ${f(waxTopY + 1.9 + d3H)} C28.7 ${f(waxTopY + 1.9 + d3H)} 28.8 ${f(waxTopY + 1.9 + d3H * 0.6)} 28.4 ${f(waxTopY + 1.9)} Z`,
    );

    // Subtle flowing molten wax bead while actively burning
    if (active && effSeconds > 1.5 && waxHeight > 14 && !reduced && restoreT < 0) {
      const bp = beadPhase;
      const by = waxTopY + 2.5 + bp * Math.min(20, waxHeight - 6);
      const bop = bp < 0.15 ? bp / 0.15 : bp > 0.8 ? (1 - bp) / 0.2 : 0.85;
      ref.bead.setAttribute('cy', f(by));
      ref.bead.setAttribute('r', f(1.15 - bp * 0.35));
      ref.bead.setAttribute('opacity', (bop * 0.85).toFixed(3));
    } else {
      ref.bead.setAttribute('opacity', '0');
    }

    // Wick position
    ref.wick.setAttribute('y', f(wickTopY));
    ref.ember.setAttribute('cy', f(wickTopY + 0.5));

    // Smooth flame ignition/extinguish factor
    let flameLife = smoothstep(0.05, 2.2, effSeconds);
    if (restoreT >= 0) {
      flameLife = smoothstep(0.45, 0.92, restoreT);
    }

    const flameH = (active ? 19.5 : 15.8) * (0.78 + 0.22 * smoothstep(2.0, 12.0, effSeconds)) * flameLife;
    const flameW = (active ? 4.15 : 3.4) * (0.8 + 0.2 * flameLife) * Math.sqrt(Math.max(0.01, flameLife));

    if (flameLife > 0.03) {
      ref.flameGroup.setAttribute('opacity', Math.min(1, flameLife * 1.15).toFixed(3));
      // Natural sway follows the continuous urgency curve.
      const sway = (1.18 + urgencyFactor * 0.24) * (active ? 1 : 0.65);
      const turb = 0.56 + urgencyFactor * 0.28;

      const outer = buildUnifiedFlamePath({
        cx: 29,
        baseY: wickTopY + 0.8,
        height: flameH,
        maxHalfWidth: flameW,
        phase: phase,
        swayScale: sway,
        turbulence: turb,
        phaseOffset: 0,
      });
      const core = buildUnifiedFlamePath({
        cx: 29,
        baseY: wickTopY + 0.5,
        height: flameH * 0.62,
        maxHalfWidth: flameW * 0.48,
        phase: phase,
        swayScale: sway * 0.68,
        turbulence: turb * 0.55,
        phaseOffset: -0.05,
      });

      ref.flameOuter.setAttribute('d', outer.d);
      ref.flameCore.setAttribute('d', core.d);
      ref.flameHalo.setAttribute('cx', f(29 + (outer.tipX - 29) * 0.32));
      ref.flameHalo.setAttribute('cy', f(wickTopY - flameH * 0.44));
      ref.flameHalo.setAttribute('r', f(14.5 * (0.65 + 0.35 * flameLife) * outer.lum));
      ref.flameMeniscus.setAttribute('cy', f(wickTopY + 0.3));
      ref.flameMeniscus.setAttribute('fill', rgbStr(pal.innerTop));
      ref.waxCupGlow.setAttribute('opacity', (0.65 * flameLife * outer.lum).toFixed(3));

      ref.glowEl.style.top = `${Math.max(2, wickTopY - 22).toFixed(1)}px`;
      ref.glowEl.style.background = `radial-gradient(circle, ${rgbaStr(pal.haloOuter, active ? 0.36 : 0.14)} 0%, transparent 72%)`;
      ref.glowEl.style.opacity = flameLife.toFixed(3);
    } else {
      ref.flameGroup.setAttribute('opacity', '0');
      ref.waxCupGlow.setAttribute('opacity', '0.08');
      ref.glowEl.style.opacity = '0';
    }

    // Dying wick ember & curling post-extinguish smoke plume
    const smokeFactor = restoreT >= 0 ? 0 : 1 - smoothstep(0.0, 2.0, effSeconds);
    if (smokeFactor > 0.02) {
      const emberPulse = 0.55 + 0.45 * Math.sin(phase * 3.4);
      ref.ember.setAttribute('opacity', (smokeFactor * emberPulse * 0.92).toFixed(3));
      const sw1 = Math.sin(phase * 1.45) * 2.6;
      const sw2 = Math.sin(phase * 1.45 - 1.3) * 3.4;
      const sw3 = Math.sin(phase * 1.45 - 2.6) * 4.1;
      ref.smokePath.setAttribute(
        'd',
        `M29 ${f(wickTopY - 0.5)} C${f(29 + sw1)} ${f(wickTopY - 8)} ${f(29 - sw2)} ${f(wickTopY - 17)} ${f(29 + sw2 * 0.7)} ${f(wickTopY - 25)} C${f(29 + sw3)} ${f(wickTopY - 31)} ${f(29 - sw1)} ${f(wickTopY - 37)} ${f(29 + sw3 * 0.5)} ${f(wickTopY - 42)}`,
      );
      ref.smokePath.setAttribute('opacity', (smokeFactor * 0.52).toFixed(3));
    } else {
      ref.ember.setAttribute('opacity', '0');
      ref.smokePath.setAttribute('opacity', '0');
    }

    // The restoration ring and wisps share the wax growth timeline.
    if (restoreT >= 0) {
      const ringBell = Math.sin(Math.PI * Math.min(1, restoreT / 0.85));
      ref.reforgeAura.setAttribute('opacity', (ringBell * 0.72).toFixed(3));
      ref.reforgeRing.setAttribute('rx', f(13 + restoreT * 7.5));
      ref.reforgeRing.setAttribute('ry', f(3.8 + restoreT * 2.1));
      ref.reforgeRing.setAttribute('opacity', (ringBell * 0.88).toFixed(3));

      const wisps = [
        { el: ref.wisp1, phase: 0, rad: 6.5 },
        { el: ref.wisp2, phase: 2.1, rad: 7.4 },
        { el: ref.wisp3, phase: 4.2, rad: 5.4 },
      ];
      for (const w of wisps) {
        const wt = Math.max(0, Math.min(1, (restoreT - w.phase * 0.03) / 0.78));
        const angle = wt * Math.PI * 2.4 + w.phase;
        const wx = 29 + Math.cos(angle) * w.rad * (1 - wt * 0.65);
        const wy = lerpNum(88, wickTopY - 2, wt);
        const wop = Math.sin(Math.PI * wt) * 0.92;
        w.el.setAttribute('cx', f(wx));
        w.el.setAttribute('cy', f(wy));
        w.el.setAttribute('opacity', Math.max(0, wop).toFixed(3));
      }
    } else {
      ref.reforgeAura.setAttribute('opacity', '0');
      ref.reforgeRing.setAttribute('opacity', '0');
      ref.wisp1.setAttribute('opacity', '0');
      ref.wisp2.setAttribute('opacity', '0');
      ref.wisp3.setAttribute('opacity', '0');
    }

    ref.plaqueEl.style.borderColor = effSeconds <= 0
      ? 'rgba(130, 138, 160, 0.45)'
      : rgbaStr(pal.plaqueAccent, active ? 0.72 : 0.34);
    ref.plaqueEl.style.setProperty('--table-candle-time-color', effSeconds <= 0 ? '#9ca5bc' : effSeconds <= 6 ? '#ffc4ca' : '#fff3c4');
  };
}
