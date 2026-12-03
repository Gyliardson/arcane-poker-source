import React, { useLayoutEffect, useState } from 'react';
import type { PowerCategory } from '../types/game';

export type VfxAnchorId =
  | 'opp-crest'
  | 'opp-arcana'
  | 'my-hero'
  | 'my-arcana'
  | 'deck'
  | 'discard'
  | 'opp-card-0'
  | 'opp-card-1'
  | 'opp-card-2'
  | 'my-card-0'
  | 'my-card-1'
  | 'my-card-2'
  | 'comm-card-0'
  | 'comm-card-1'
  | 'comm-card-2'
  | 'comm-card-3'
  | 'comm-card-4'
  | 'comm-card-5'
  | 'opp-powers'
  | 'my-dock'
  | 'center';

export interface TableVfxBeam {
  key: number;
  powerId: string;
  sourcePowerId?: string | null;
  category: PowerCategory | 'phase' | 'reaction';
  origin: VfxAnchorId;
  target: VfxAnchorId;
  secondaryOrigin?: VfxAnchorId | null;
  blocked?: boolean;
  wardKind?: 'shield' | 'anchor' | null;
  isOpponent: boolean;
  mode?: 'cast' | 'aim';
  exiting?: boolean;
}

export interface ThreatTether {
  origin: VfxAnchorId;
  target: VfxAnchorId;
  powerId: string;
}

interface Props {
  arenaRef: React.RefObject<HTMLElement | null>;
  beam: TableVfxBeam | null;
  threatTether: ThreatTether | null;
  reducedMotion: boolean;
}

interface Pt {
  x: number;
  y: number;
}

interface MeasuredBeam {
  w: number;
  h: number;
  start: Pt;
  end: Pt;
  mid?: Pt | null;
}

const SCHOOL_COLORS: Record<string, { stroke: string; glow: string; core: string }> = {
  manipulation: { stroke: '#f0be59', glow: 'rgba(240, 190, 89, 0.72)', core: '#fff4c8' },
  information: { stroke: '#5bd6ff', glow: 'rgba(91, 214, 255, 0.78)', core: '#dff7ff' },
  protection: { stroke: '#4be3a0', glow: 'rgba(75, 227, 160, 0.78)', core: '#d9ffef' },
  interference: { stroke: '#c77dff', glow: 'rgba(199, 125, 255, 0.78)', core: '#f4e4ff' },
  reaction: { stroke: '#fb7185', glow: 'rgba(251, 113, 133, 0.78)', core: '#ffe4ea' },
  phase: { stroke: '#f0cf7b', glow: 'rgba(240, 207, 123, 0.65)', core: '#fff6d6' },
};

function measureAnchor(arena: HTMLElement, id: VfxAnchorId): Pt {
  const ar = arena.getBoundingClientRect();
  if (id === 'center') {
    return { x: ar.width * 0.5, y: ar.height * 0.48 };
  }
  const el = arena.querySelector<HTMLElement>(`[data-vfx-anchor="${id}"]`);
  if (!el) {
    return { x: ar.width * 0.5, y: ar.height * 0.48 };
  }
  const r = el.getBoundingClientRect();
  return {
    x: r.left - ar.left + r.width * 0.5,
    y: r.top - ar.top + r.height * 0.5,
  };
}

function buildCurvedPath(a: Pt, b: Pt, bend = 0.16): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const lift = Math.min(72, Math.max(18, dist * bend));
  const cx = (a.x + b.x) * 0.5 + nx * lift;
  const cy = (a.y + b.y) * 0.5 + ny * lift;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function buildThreatMidChevron(a: Pt, b: Pt, bend = 0.14): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const lift = Math.min(72, Math.max(18, dist * bend));
  // Quad Bezier midpoint at t=0.5 is 0.25*A + 0.5*C + 0.25*B = mid(A,B) + 0.5*lift*n
  const mx = (a.x + b.x) * 0.5 + nx * (lift * 0.5);
  const my = (a.y + b.y) * 0.5 + ny * (lift * 0.5);
  const tipX = mx + ux * 7;
  const tipY = my + uy * 7;
  const w1X = mx - ux * 5 + nx * 6;
  const w1Y = my - uy * 5 + ny * 6;
  const w2X = mx - ux * 5 - nx * 6;
  const w2Y = my - uy * 5 - ny * 6;
  return `M ${w1X.toFixed(1)} ${w1Y.toFixed(1)} L ${tipX.toFixed(1)} ${tipY.toFixed(1)} L ${w2X.toFixed(1)} ${w2Y.toFixed(1)}`;
}

function buildJaggedBoltPath(a: Pt, b: Pt): string {
  const segments = 7;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const pts: string[] = [`M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`];
  const offsets = [0, 14, -16, 18, -14, 12, -10, 0];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jitter = offsets[i] || 0;
    const px = a.x + dx * t + nx * jitter;
    const py = a.y + dy * t + ny * jitter;
    pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  pts.push(`L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
  return pts.join(' ');
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export const TableVfxLayer: React.FC<Props> = ({
  arenaRef,
  beam,
  threatTether,
  reducedMotion,
}) => {
  const [measuredBeam, setMeasuredBeam] = useState<MeasuredBeam | null>(null);
  const [measuredThreat, setMeasuredThreat] = useState<MeasuredBeam | null>(null);

  useLayoutEffect(() => {
    const arena = arenaRef.current;
    if (!arena || !beam || reducedMotion) {
      setMeasuredBeam(null);
      return;
    }
    const ar = arena.getBoundingClientRect();
    setMeasuredBeam({
      w: Math.max(1, ar.width),
      h: Math.max(1, ar.height),
      start: measureAnchor(arena, beam.origin),
      end: measureAnchor(arena, beam.target),
      mid: beam.secondaryOrigin ? measureAnchor(arena, beam.secondaryOrigin) : null,
    });
  }, [arenaRef, beam, reducedMotion]);

  useLayoutEffect(() => {
    const arena = arenaRef.current;
    if (!arena || !threatTether) {
      setMeasuredThreat(null);
      return;
    }
    const ar = arena.getBoundingClientRect();
    setMeasuredThreat({
      w: Math.max(1, ar.width),
      h: Math.max(1, ar.height),
      start: measureAnchor(arena, threatTether.origin),
      end: measureAnchor(arena, threatTether.target),
      mid: null,
    });
  }, [arenaRef, threatTether]);

  if (!measuredBeam && !measuredThreat) return null;

  const w = measuredBeam?.w ?? measuredThreat?.w ?? 1000;
  const h = measuredBeam?.h ?? measuredThreat?.h ?? 640;

  const palette = beam ? SCHOOL_COLORS[beam.category] || SCHOOL_COLORS.phase : SCHOOL_COLORS.reaction;
  const isMirror = beam?.sourcePowerId === 'espelho';
  const pid = beam?.powerId || '';

  return (
    <svg
      className="table-vfx-svg"
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      aria-hidden="true"
      data-testid="table-vfx-layer"
    >
      <defs>
        <filter id="vfx-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Active Reaction Threat Tether (also safe & static under reduced motion) */}
      {measuredThreat && (
        <g className={reducedMotion ? 'vfx-threat-static' : 'vfx-threat-group'}>
          <path
            d={buildCurvedPath(measuredThreat.start, measuredThreat.end, 0.14)}
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeDasharray="7 6"
            strokeLinecap="round"
            opacity="0.88"
            filter="url(#vfx-glow)"
            className={reducedMotion ? '' : 'vfx-dash-flow'}
          />
          <path
            d={buildThreatMidChevron(measuredThreat.start, measuredThreat.end, 0.14)}
            fill="none"
            stroke="#ffe4ea"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.95"
            filter="url(#vfx-glow)"
          />
          <circle
            cx={measuredThreat.end.x}
            cy={measuredThreat.end.y}
            r="34"
            fill="none"
            stroke="#fb7185"
            strokeWidth="2"
            strokeDasharray="6 5"
            opacity="0.72"
            className={reducedMotion ? '' : 'vfx-reticle-spin'}
          />
        </g>
      )}

      {/* Choreographed Power / Event Conduit */}
      {beam && measuredBeam && !reducedMotion && (() => {
        const { start, end, mid } = measuredBeam;
        const intercept = beam.blocked ? lerpPt(start, end, 0.72) : end;
        const mainStart = isMirror && mid ? mid : start;
        const mainPath =
          pid === 'desorientar'
            ? buildJaggedBoltPath(mainStart, intercept)
            : pid === 'eco_do_passado'
            ? buildCurvedPath(mainStart, intercept, -0.26)
            : pid === 'reescrever_destino'
            ? buildCurvedPath(mainStart, intercept, 0.22)
            : buildCurvedPath(mainStart, intercept, beam.isOpponent ? 0.16 : -0.16);

        const isAimOnly = beam.mode === 'aim';
        const isSealUnseal = pid === 'sealed_unseal';
        const isConcentrateFx = pid === 'concentrate';
        const isGuardianFx = pid === 'guardian_ability';

        if (isSealUnseal) {
          // Bespoke Arcane Wax-Seal Fracture & Rune Bloom directly on the unsealing card(s)
          const rays = [0, 45, 90, 135, 180, 225, 270, 315];
          return (
            <g
              key={beam.key}
              className={`vfx-beam-group vfx-power-sealed_unseal ${beam.exiting ? 'vfx-beam-exiting' : ''}`}
            >
              {/* Primary golden-amethyst seal break over player's 3rd card */}
              <g className="vfx-impact-pop">
                <circle
                  cx={end.x}
                  cy={end.y}
                  r="48"
                  fill="none"
                  stroke="#f0cf7b"
                  strokeWidth="2.4"
                  filter="url(#vfx-glow)"
                  className="vfx-ring-expand"
                />
                <circle
                  cx={end.x}
                  cy={end.y}
                  r="34"
                  fill="rgba(199, 125, 255, 0.16)"
                  stroke="#c77dff"
                  strokeWidth="2"
                  strokeDasharray="6 5"
                  className="vfx-reticle-spin"
                />
                <polygon
                  points={`${end.x},${end.y - 34} ${end.x + 28},${end.y} ${end.x},${end.y + 34} ${end.x - 28},${end.y}`}
                  fill="none"
                  stroke="#fff3c4"
                  strokeWidth="2"
                  filter="url(#vfx-glow)"
                />
                {rays.map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const x1 = end.x + Math.cos(rad) * 14;
                  const y1 = end.y + Math.sin(rad) * 14;
                  const x2 = end.x + Math.cos(rad) * 44;
                  const y2 = end.y + Math.sin(rad) * 44;
                  return (
                    <line
                      key={deg}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={deg % 90 === 0 ? '#fff3c4' : '#c77dff'}
                      strokeWidth={deg % 90 === 0 ? '2.2' : '1.4'}
                      strokeLinecap="round"
                      className="vfx-spark-ray"
                    />
                  );
                })}
              </g>
              {/* Subtle symmetrical veiled fracture halo over opponent's 3rd card (never revealing its identity) */}
              {mid && (
                <g className="vfx-impact-pop">
                  <circle
                    cx={mid.x}
                    cy={mid.y}
                    r="38"
                    fill="none"
                    stroke="#c77dff"
                    strokeWidth="2"
                    opacity="0.72"
                    className="vfx-ring-expand"
                  />
                  <polygon
                    points={`${mid.x},${mid.y - 24} ${mid.x + 20},${mid.y} ${mid.x},${mid.y + 24} ${mid.x - 20},${mid.y}`}
                    fill="none"
                    stroke="#d8b4fe"
                    strokeWidth="1.6"
                    opacity="0.75"
                  />
                </g>
              )}
            </g>
          );
        }

        if (isConcentrateFx) {
          // Localized Arcana Channeling Halo on caster (sapphire-gold crystal resonance)
          return (
            <g
              key={beam.key}
              className={`vfx-beam-group vfx-power-concentrate ${beam.exiting ? 'vfx-beam-exiting' : ''}`}
            >
              <g className="vfx-impact-pop">
                <circle
                  cx={end.x}
                  cy={end.y}
                  r="34"
                  fill="rgba(91, 214, 255, 0.14)"
                  stroke="#5bd6ff"
                  strokeWidth="2.2"
                  filter="url(#vfx-glow)"
                  className="vfx-ring-expand"
                />
                <polygon
                  points={`${end.x},${end.y - 20} ${end.x + 16},${end.y} ${end.x},${end.y + 20} ${end.x - 16},${end.y}`}
                  fill="none"
                  stroke="#fff3c4"
                  strokeWidth="1.8"
                  filter="url(#vfx-glow)"
                />
              </g>
            </g>
          );
        }

        if (isGuardianFx) {
          // Imperial Guardian Seal Burst radiating from crest to Arcana conduit
          return (
            <g
              key={beam.key}
              className={`vfx-beam-group vfx-power-guardian_ability ${beam.exiting ? 'vfx-beam-exiting' : ''}`}
            >
              <circle
                cx={start.x}
                cy={start.y}
                r="28"
                fill="rgba(240, 207, 123, 0.18)"
                stroke="#f0cf7b"
                strokeWidth="2.4"
                filter="url(#vfx-glow)"
                className="vfx-ring-expand"
              />
              <path
                d={mainPath}
                pathLength={100}
                fill="none"
                stroke="#f0cf7b"
                strokeWidth="3.2"
                strokeLinecap="round"
                filter="url(#vfx-glow)"
                className="vfx-path-draw"
              />
              <g className="vfx-impact-pop">
                <polygon
                  points={`${end.x},${end.y - 28} ${end.x + 24},${end.y} ${end.x},${end.y + 28} ${end.x - 24},${end.y}`}
                  fill="rgba(199, 125, 255, 0.18)"
                  stroke="#fff3c4"
                  strokeWidth="2.2"
                  filter="url(#vfx-glow)"
                />
                <circle cx={end.x} cy={end.y} r="38" fill="none" stroke="#c77dff" strokeWidth="2" className="vfx-ring-expand" />
              </g>
            </g>
          );
        }

        return (
          <g
            key={beam.key}
            className={`vfx-beam-group vfx-power-${pid} ${beam.exiting ? 'vfx-beam-exiting' : ''}`}
          >
            {/* Aiming telegraph before reaction resolves (avoids drawing solid impact beam twice) */}
            {isAimOnly ? (
              <>
                <circle
                  cx={start.x}
                  cy={start.y}
                  r="16"
                  fill={palette.glow}
                  opacity="0.55"
                  className="vfx-origin-flare"
                />
                <path
                  d={mainPath}
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.4"
                  strokeDasharray="8 6"
                  strokeLinecap="round"
                  opacity="0.86"
                  filter="url(#vfx-glow)"
                  className="vfx-dash-flow"
                />
                <circle
                  cx={end.x}
                  cy={end.y}
                  r="30"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                  strokeDasharray="6 5"
                  opacity="0.72"
                  className="vfx-reticle-spin"
                />
              </>
            ) : (
              <>
                {/* Mirror refraction prism leg: Caster -> Opp Powers -> Target */}
                {isMirror && mid && (
                  <>
                    <path
                      d={buildCurvedPath(start, mid, 0.12)}
                      pathLength={100}
                      fill="none"
                      stroke="#e0b3ff"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      filter="url(#vfx-glow)"
                      className="vfx-path-draw"
                    />
                    <polygon
                      points={`${mid.x},${mid.y - 16} ${mid.x + 14},${mid.y} ${mid.x},${mid.y + 16} ${mid.x - 14},${mid.y}`}
                      fill="rgba(224, 179, 255, 0.24)"
                      stroke="#f5e6ff"
                      strokeWidth="2"
                      className="vfx-impact-pop"
                    />
                  </>
                )}

                {/* Secondary deck/discard conduit (e.g., Transmutacao deck -> hand) */}
                {!isMirror && mid && (
                  <path
                    d={buildCurvedPath(mid, end, -0.18)}
                    fill="none"
                    stroke={palette.stroke}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    opacity="0.78"
                    filter="url(#vfx-glow)"
                    className="vfx-secondary-draw"
                  />
                )}

                {/* Origin cast flare */}
                <circle
                  cx={start.x}
                  cy={start.y}
                  r="18"
                  fill={palette.glow}
                  opacity="0.65"
                  className="vfx-origin-flare"
                />

                {/* Main arcane vector beam */}
                <path
                  d={mainPath}
                  pathLength={100}
                  fill="none"
                  stroke={beam.blocked ? '#fb7185' : palette.stroke}
                  strokeWidth={pid === 'olho_arcano' ? '2.4' : pid === 'reescrever_destino' ? '4.2' : '3.2'}
                  strokeLinecap="round"
                  filter="url(#vfx-glow)"
                  className="vfx-path-draw"
                />
                <path
                  d={mainPath}
                  pathLength={100}
                  fill="none"
                  stroke={palette.core}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  opacity="0.9"
                  className="vfx-path-draw"
                />
              </>
            )}

            {/* Power-Specific Localized Impact Glyphs */}
            {!isAimOnly && (beam.blocked ? (
              <g className="vfx-impact-pop">
                {/* Mid-air defensive barrier intercept */}
                <polygon
                  points={`${intercept.x},${intercept.y - 26} ${intercept.x + 22},${intercept.y - 11} ${intercept.x + 22},${intercept.y + 11} ${intercept.x},${intercept.y + 26} ${intercept.x - 22},${intercept.y + 11} ${intercept.x - 22},${intercept.y - 11}`}
                  fill={beam.wardKind === 'anchor' ? 'rgba(240, 190, 89, 0.25)' : 'rgba(75, 227, 160, 0.26)'}
                  stroke={beam.wardKind === 'anchor' ? '#f0be59' : '#4be3a0'}
                  strokeWidth="3"
                  filter="url(#vfx-glow)"
                />
                {/* Deflected sparks */}
                {[-38, -16, 18, 40].map((ang, i) => {
                  const rad = (ang * Math.PI) / 180;
                  const sx = intercept.x + Math.cos(rad) * 34;
                  const sy = intercept.y + Math.sin(rad) * 34;
                  return (
                    <line
                      key={i}
                      x1={intercept.x}
                      y1={intercept.y}
                      x2={sx}
                      y2={sy}
                      stroke="#fff4c8"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className="vfx-spark-ray"
                    />
                  );
                })}
                {/* Protected card lock halo */}
                <circle
                  cx={end.x}
                  cy={end.y}
                  r="42"
                  fill="none"
                  stroke={beam.wardKind === 'anchor' ? '#f0be59' : '#4be3a0'}
                  strokeWidth="2.5"
                  className="vfx-ring-expand"
                />
              </g>
            ) : pid === 'olho_arcano' ? (
              <g className="vfx-impact-pop">
                {/* Sapphire scrying iris & crosshairs */}
                <path
                  d={`M ${end.x - 32} ${end.y} Q ${end.x} ${end.y - 22} ${end.x + 32} ${end.y} Q ${end.x} ${end.y + 22} ${end.x - 32} ${end.y} Z`}
                  fill="rgba(91, 214, 255, 0.16)"
                  stroke="#7ee3ff"
                  strokeWidth="2.2"
                  filter="url(#vfx-glow)"
                />
                <circle cx={end.x} cy={end.y} r="9" fill="none" stroke="#dff7ff" strokeWidth="2" />
                <circle cx={end.x} cy={end.y} r="36" fill="none" stroke="#5bd6ff" strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ) : pid === 'oraculo' || pid === 'pressagio' ? (
              <g className="vfx-impact-pop">
                {/* Twin celestial deck rings */}
                <circle cx={end.x} cy={end.y} r="34" fill="none" stroke="#5bd6ff" strokeWidth="2" strokeDasharray="8 5" className="vfx-reticle-spin" />
                <circle cx={end.x} cy={end.y} r="46" fill="none" stroke="#7ee3ff" strokeWidth="1.6" className="vfx-ring-expand" />
              </g>
            ) : pid === 'silencio' ? (
              <g className="vfx-impact-pop">
                {/* Crossed-seal silence wave */}
                <circle cx={end.x} cy={end.y} r="32" fill="rgba(199, 125, 255, 0.16)" stroke="#c77dff" strokeWidth="2.8" filter="url(#vfx-glow)" />
                <line x1={end.x - 20} y1={end.y - 20} x2={end.x + 20} y2={end.y + 20} stroke="#f4e4ff" strokeWidth="3" strokeLinecap="round" />
                <circle cx={end.x} cy={end.y} r="48" fill="none" stroke="#c77dff" strokeWidth="2" className="vfx-ring-expand" />
              </g>
            ) : pid === 'ancora' ? (
              <g className="vfx-impact-pop">
                {/* Iron corner brackets clamping down on community card */}
                <rect
                  x={end.x - 42}
                  y={end.y - 54}
                  width="84"
                  height="108"
                  fill="none"
                  stroke="#f0be59"
                  strokeWidth="2.8"
                  strokeDasharray="18 28"
                  filter="url(#vfx-glow)"
                />
                <circle cx={end.x} cy={end.y} r="40" fill="none" stroke="#4be3a0" strokeWidth="2" className="vfx-ring-expand" />
              </g>
            ) : pid === 'escudo_arcano' ? (
              <g className="vfx-impact-pop">
                <polygon
                  points={`${end.x},${end.y - 44} ${end.x + 36},${end.y - 20} ${end.x + 36},${end.y + 20} ${end.x},${end.y + 44} ${end.x - 36},${end.y + 20} ${end.x - 36},${end.y - 20}`}
                  fill="rgba(75, 227, 160, 0.15)"
                  stroke="#5bd6ff"
                  strokeWidth="2.4"
                  filter="url(#vfx-glow)"
                />
                <circle cx={end.x} cy={end.y} r="48" fill="none" stroke="#4be3a0" strokeWidth="2" className="vfx-ring-expand" />
              </g>
            ) : pid === 'eco_do_passado' ? (
              <g className="vfx-impact-pop">
                <circle cx={end.x} cy={end.y} r="24" fill="none" stroke="#f0be59" strokeWidth="2" className="vfx-ring-expand" />
                <circle cx={end.x} cy={end.y} r="42" fill="none" stroke="#fff4c8" strokeWidth="1.6" strokeDasharray="6 6" className="vfx-ring-expand" />
              </g>
            ) : pid === 'transposicao_arcana' ? (
              <g className="vfx-impact-pop">
                {/* Twin opposing golden-violet swap arcs + arrowheads */}
                <path
                  d={`M ${end.x - 32} ${end.y - 10} Q ${end.x} ${end.y - 36} ${end.x + 32} ${end.y - 10}`}
                  fill="none"
                  stroke="#f0be59"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  filter="url(#vfx-glow)"
                />
                <polygon points={`${end.x + 34},${end.y - 10} ${end.x + 23},${end.y - 16} ${end.x + 25},${end.y - 4}`} fill="#fff3c4" />
                <path
                  d={`M ${end.x + 32} ${end.y + 10} Q ${end.x} ${end.y + 36} ${end.x - 32} ${end.y + 10}`}
                  fill="none"
                  stroke="#c77dff"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  filter="url(#vfx-glow)"
                />
                <polygon points={`${end.x - 34},${end.y + 10} ${end.x - 23},${end.y + 16} ${end.x - 25},${end.y + 4}`} fill="#f4e4ff" />
              </g>
            ) : pid === 'dissipacao' ? (
              <g className="vfx-impact-pop">
                {/* Shattered hexagonal seal splitting along a diagonal fissure + outward shards */}
                <path
                  d={`M ${end.x - 8} ${end.y - 34} L ${end.x - 28} ${end.y - 16} L ${end.x - 28} ${end.y + 16} L ${end.x - 14} ${end.y + 28}`}
                  fill="none"
                  stroke="#c77dff"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  filter="url(#vfx-glow)"
                />
                <path
                  d={`M ${end.x + 10} ${end.y - 28} L ${end.x + 28} ${end.y - 14} L ${end.x + 28} ${end.y + 16} L ${end.x + 8} ${end.y + 34}`}
                  fill="none"
                  stroke="#c77dff"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  filter="url(#vfx-glow)"
                />
                <line x1={end.x - 24} y1={end.y + 24} x2={end.x + 24} y2={end.y - 24} stroke="#fff3c4" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx={end.x} cy={end.y} r="44" fill="none" stroke="#c77dff" strokeWidth="1.8" strokeDasharray="8 8" className="vfx-ring-expand" />
              </g>
            ) : pid === 'pacto_arcano' || pid === 'pact_recovery' ? (
              <g className="vfx-impact-pop">
                {/* Crimson blood-wax ring + ascending sapphire Arcana embers */}
                <circle cx={end.x} cy={end.y} r="28" fill="rgba(219, 58, 69, 0.16)" stroke="#fb7185" strokeWidth="2.4" filter="url(#vfx-glow)" />
                <polygon points={`${end.x},${end.y - 36} ${end.x + 7},${end.y - 24} ${end.x},${end.y - 14} ${end.x - 7},${end.y - 24}`} fill="#6ee2ff" stroke="#e0f7ff" strokeWidth="1.2" />
                <circle cx={end.x} cy={end.y} r="42" fill="none" stroke="#5bd6ff" strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ) : pid === 'catalisador' ? (
              <g className="vfx-impact-pop">
                {/* Twin sapphire crystal prisms flanking Arcana conduit */}
                <polygon points={`${end.x - 20},${end.y - 22} ${end.x - 10},${end.y} ${end.x - 20},${end.y + 22} ${end.x - 30},${end.y}`} fill="rgba(110, 226, 255, 0.24)" stroke="#6ee2ff" strokeWidth="2" filter="url(#vfx-glow)" />
                <polygon points={`${end.x + 20},${end.y - 22} ${end.x + 30},${end.y} ${end.x + 20},${end.y + 22} ${end.x + 10},${end.y}`} fill="rgba(110, 226, 255, 0.24)" stroke="#6ee2ff" strokeWidth="2" filter="url(#vfx-glow)" />
                <line x1={end.x - 10} y1={end.y} x2={end.x + 10} y2={end.y} stroke="#fff3c4" strokeWidth="2" />
                <circle cx={end.x} cy={end.y} r="42" fill="none" stroke="#5bd6ff" strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ) : pid === 'marca_do_destino' ? (
              <g className="vfx-impact-pop">
                {/* Concentric sapphire-brass astrolabe brand stamping onto rival card */}
                <circle cx={end.x} cy={end.y} r="32" fill="rgba(91, 214, 255, 0.14)" stroke="#5bd6ff" strokeWidth="2.2" strokeDasharray="10 4" filter="url(#vfx-glow)" className="vfx-reticle-spin" />
                <polygon points={`${end.x},${end.y - 20} ${end.x + 20},${end.y} ${end.x},${end.y + 20} ${end.x - 20},${end.y}`} fill="none" stroke="#f0cf7b" strokeWidth="2" />
                <circle cx={end.x} cy={end.y} r="5" fill="#e0f7ff" />
              </g>
            ) : pid === 'investida_arcana' ? (
              <g className="vfx-impact-pop">
                {/* Forward gilded gambit thrust chevron */}
                <polyline points={`${end.x - 22},${end.y + 18} ${end.x + 20},${end.y - 20}`} stroke="#fff3c4" strokeWidth="3.2" strokeLinecap="round" filter="url(#vfx-glow)" />
                <polygon points={`${end.x + 26},${end.y - 26} ${end.x + 6},${end.y - 22} ${end.x + 22},${end.y - 6}`} fill="#f0be59" />
                <circle cx={end.x} cy={end.y} r="38" fill="none" stroke="#f0be59" strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ) : pid === 'transmutacao' ? (
              <g className="vfx-impact-pop">
                {/* Circular golden alchemical transmutation ring */}
                <circle cx={end.x} cy={end.y} r="30" fill="rgba(240, 190, 89, 0.14)" stroke="#f0be59" strokeWidth="2.4" strokeDasharray="16 8" filter="url(#vfx-glow)" className="vfx-reticle-spin" />
                <circle cx={end.x} cy={end.y} r="44" fill="none" stroke="#fff4c8" strokeWidth="1.6" className="vfx-ring-expand" />
              </g>
            ) : pid === 'desorientar' ? (
              <g className="vfx-impact-pop">
                {/* Twin amethyst disruption shock rings */}
                <circle cx={end.x} cy={end.y} r="26" fill="none" stroke="#c77dff" strokeWidth="2.6" strokeDasharray="9 5" className="vfx-reticle-spin" />
                <circle cx={end.x} cy={end.y} r="42" fill="none" stroke="#f472b6" strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ) : (
              <g className="vfx-impact-pop">
                {/* Escolha Arcana / Reescrever Destino star-diamond burst */}
                <polygon
                  points={`${end.x},${end.y - 28} ${end.x + 28},${end.y} ${end.x},${end.y + 28} ${end.x - 28},${end.y}`}
                  fill="rgba(240, 190, 89, 0.14)"
                  stroke={palette.stroke}
                  strokeWidth="2.4"
                  filter="url(#vfx-glow)"
                />
                <circle cx={end.x} cy={end.y} r="42" fill="none" stroke={palette.core} strokeWidth="1.8" className="vfx-ring-expand" />
              </g>
            ))}
          </g>
        );
      })()}
    </svg>
  );
};
