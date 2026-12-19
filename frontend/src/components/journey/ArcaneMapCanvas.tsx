import React, { useEffect, useMemo, useRef, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import { nodeText } from './journeyContent';
import type { ActMapDTO, JourneyNodeDTO, MapEdgeDTO } from '../../types/game';
import { MapNodeSigil, PlayerMapTokenSvg } from './MapNodeSigil';

interface Props {
  actMap: ActMapDTO;
  selectedNodeId: string | null;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  busy: boolean;
  onSelectNode: (nodeId: string) => void;
  onTravelToNode: (nodeId: string) => void;
}

const DOMAIN_MOTE_POSITIONS = [
  [14, 74], [24, 28], [36, 66], [48, 22], [58, 78],
  [68, 32], [77, 68], [86, 28], [31, 48], [63, 52],
] as const;

const VIEW_W = 920;
const VIEW_H = 440;

const LAYER_ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function nodeSvgPos(node: JourneyNodeDTO): { cx: number; cy: number } {
  const x = typeof node.x === 'number' ? node.x : 0.1 + (node.layer ?? 0) * 0.2;
  const y = typeof node.y === 'number' ? node.y : 0.5;
  return { cx: x * VIEW_W, cy: y * VIEW_H };
}

function cubicPath(from: { cx: number; cy: number }, to: { cx: number; cy: number }): string {
  const dx = (to.cx - from.cx) * 0.48;
  return `M ${from.cx} ${from.cy} C ${from.cx + dx} ${from.cy}, ${to.cx - dx} ${to.cy}, ${to.cx} ${to.cy}`;
}

function evalCubic(
  p0: { cx: number; cy: number },
  p3: { cx: number; cy: number },
  t: number,
): { x: number; y: number } {
  const dx = (p3.cx - p0.cx) * 0.48;
  const p1x = p0.cx + dx;
  const p1y = p0.cy;
  const p2x = p3.cx - dx;
  const p2y = p3.cy;
  const u = 1 - t;
  const x = u * u * u * p0.cx + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * p3.cx;
  const y = u * u * u * p0.cy + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * p3.cy;
  return { x, y };
}

export const ArcaneMapCanvas: React.FC<Props> = ({
  actMap,
  selectedNodeId,
  animationSpeed,
  busy,
  onSelectNode,
  onTravelToNode,
}) => {
  const { t } = useI18n();
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [travelPos, setTravelPos] = useState<{ x: number; y: number } | null>(null);
  const [travelingTarget, setTravelingTarget] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const nodeMap = useMemo(() => {
    const m: Record<string, JourneyNodeDTO> = {};
    for (const n of actMap.nodes) m[n.node_id] = n;
    return m;
  }, [actMap.nodes]);

  const layerColumns = useMemo(() => {
    const byLayer = new Map<number, number[]>();
    for (const n of actMap.nodes) {
      const layer = n.layer ?? 0;
      const { cx } = nodeSvgPos(n);
      const arr = byLayer.get(layer) ?? [];
      arr.push(cx);
      byLayer.set(layer, arr);
    }
    return Array.from(byLayer.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([layer, xs]) => ({
        layer,
        cx: xs.reduce((a, b) => a + b, 0) / xs.length,
        isBossLayer: actMap.nodes.some((n) => (n.layer ?? 0) === layer && n.kind === 'boss'),
      }));
  }, [actMap.nodes]);

  const closestLayers = layerColumns.reduce((gap, column, index) =>
    index === 0 ? gap : Math.min(gap, column.cx - layerColumns[index - 1].cx), VIEW_W);

  const anchorNodeId = useMemo(() => {
    if (actMap.current_node_id && nodeMap[actMap.current_node_id]) return actMap.current_node_id;
    const pathLast = actMap.visited_path[actMap.visited_path.length - 1];
    if (pathLast && nodeMap[pathLast]) return pathLast;
    return null;
  }, [actMap.current_node_id, actMap.visited_path, nodeMap]);

  const anchorCoords = useMemo(() => {
    if (anchorNodeId && nodeMap[anchorNodeId]) {
      const { cx, cy } = nodeSvgPos(nodeMap[anchorNodeId]);
      return { x: cx, y: cy };
    }
    return { x: 34, y: VIEW_H * 0.5 };
  }, [anchorNodeId, nodeMap]);

  useEffect(() => {
    setTravelPos(null);
    setTravelingTarget(null);
  }, [actMap.act_number, actMap.current_node_id]);

  const triggerTravel = (targetId: string) => {
    if (busy || travelingTarget) return;
    const target = nodeMap[targetId];
    if (!target || target.status !== 'available') return;

    if (animationSpeed === 'reduced') {
      onTravelToNode(targetId);
      return;
    }

    const from = anchorNodeId && nodeMap[anchorNodeId]
      ? nodeSvgPos(nodeMap[anchorNodeId])
      : { cx: 34, cy: VIEW_H * 0.5 };
    const to = nodeSvgPos(target);
    const duration = animationSpeed === 'fast' ? 150 : 340;
    const start = performance.now();
    setTravelingTarget(targetId);

    const step = (now: number) => {
      const rawT = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - rawT, 3);
      setTravelPos(evalCubic(from, to, eased));
      if (rawT < 1) {
        requestAnimationFrame(step);
      } else {
        setTravelPos(null);
        setTravelingTarget(null);
        onTravelToNode(targetId);
      }
    };
    requestAnimationFrame(step);
  };

  const orderedNodes = useMemo(
    () => [...actMap.nodes].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || (a.lane ?? 0) - (b.lane ?? 0)),
    [actMap.nodes],
  );

  const handleKeyDown = (e: React.KeyboardEvent, idx: number, node: JourneyNodeDTO) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = orderedNodes[(idx + 1) % orderedNodes.length];
      onSelectNode(next.node_id);
      buttonRefs.current[next.node_id]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = orderedNodes[(idx - 1 + orderedNodes.length) % orderedNodes.length];
      onSelectNode(prev.node_id);
      buttonRefs.current[prev.node_id]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (node.status === 'available') {
        e.preventDefault();
        triggerTravel(node.node_id);
      } else {
        e.preventDefault();
        onSelectNode(node.node_id);
      }
    }
  };

  const tokenPos = travelPos ?? anchorCoords;
  const theme = actMap.domain_theme || 'emerald';
  const focusNodeId = hoveredNodeId ?? selectedNodeId;
  const activeLayer = (actMap.current_layer ?? -1) + 1;

  return (
    <div className="arcane-map-stack">
      <div
        className={`arcane-map-canvas theme-${theme}`}
        data-testid="arcane-map-canvas"
        data-theme={theme}
      >
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Engraved domain cartographic backdrop + SVG Bézier path network (PT-17) */}
        <svg
          className="arcane-map-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`map-glow-${theme}`} cx="48%" cy="50%" r="64%">
              <stop offset="0%" stopColor={theme === 'amber' ? '#f0be59' : theme === 'amethyst' ? '#c77dff' : '#4be3a0'} stopOpacity="0.2" />
              <stop offset="62%" stopColor={theme === 'amber' ? '#8c5a1a' : theme === 'amethyst' ? '#582288' : '#12503e'} stopOpacity="0.08" />
              <stop offset="100%" stopColor="#090812" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`map-boss-aura-${theme}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={theme === 'amber' ? '#f6d27a' : theme === 'amethyst' ? '#e59eff' : '#c77dff'} stopOpacity="0.34" />
              <stop offset="55%" stopColor={theme === 'amber' ? '#b8761c' : theme === 'amethyst' ? '#7b2cbf' : '#6b2ca8'} stopOpacity="0.12" />
              <stop offset="100%" stopColor="#090812" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`map-entry-aura-${theme}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f6de97" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#090812" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill={`url(#map-glow-${theme})`} />

          {/* Starting Threshold & Guardian Citadel Atmospheric Halos */}
          <circle cx="34" cy={VIEW_H * 0.5} r="58" fill={`url(#map-entry-aura-${theme})`} />
          <circle className="map-art-guardian-aura" cx={VIEW_W * 0.9} cy={VIEW_H * 0.5} r="138" fill={`url(#map-boss-aura-${theme})`} />

          {/* Domain-Distinct Structural Cartography Worlds (PT-17: Architectural identity beyond color) */}
          <g className="map-carto-watermarks" opacity="0.42">
            {/* Subtle Topographic Layer Meridians */}
            {layerColumns.map((col) => (
              <g key={`meridian-${col.layer}`}>
                <line
                  x1={col.cx}
                  y1="38"
                  x2={col.cx}
                  y2={VIEW_H - 22}
                  stroke={col.layer === activeLayer ? '#f0cf7b' : '#c99f49'}
                  strokeOpacity={col.layer === activeLayer ? '0.42' : '0.16'}
                  strokeWidth={col.layer === activeLayer ? '1.2' : '0.75'}
                  strokeDasharray="2 7"
                />
                <polygon
                  points={`${col.cx},36 ${col.cx + 3},40 ${col.cx},${44} ${col.cx - 3},40`}
                  fill={col.layer === activeLayer ? '#f6de97' : '#c99f49'}
                  fillOpacity={col.layer === activeLayer ? '0.72' : '0.28'}
                />
              </g>
            ))}

            {/* Corner brass filigree L-clasps */}
            <path d="M 16 48 L 16 16 L 48 16 M 16 16 L 28 28" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 904 48 L 904 16 L 872 16 M 904 16 L 892 28" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 16 392 L 16 424 L 48 424 M 16 424 L 28 412" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 904 392 L 904 424 L 872 424 M 904 424 L 892 412" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />

            {/* ACT I: CLAUSTRO DE ESMERALDA — Gothic Cloister Vaults, Stone Flagstones & 8-Point Compass Rose */}
            {theme === 'emerald' && (
              <g fill="none">
                {/* Gothic vaulted cloister arcades along upper and lower borders */}
                <path d="M 60 18 Q 140 62 220 18 Q 300 62 380 18 Q 460 62 540 18 Q 620 62 700 18 Q 780 62 860 18" stroke="#4be3a0" strokeOpacity="0.45" strokeWidth="1.1" />
                <path d="M 60 422 Q 140 378 220 422 Q 300 378 380 422 Q 460 378 540 422 Q 620 378 700 422 Q 780 378 860 422" stroke="#4be3a0" strokeOpacity="0.45" strokeWidth="1.1" />
                {/* Sacred cloister rose tracery in center */}
                <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="168" stroke="#c99f49" strokeOpacity="0.42" strokeWidth="1" strokeDasharray="5 6" />
                <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="108" stroke="#4be3a0" strokeOpacity="0.34" strokeWidth="1" />
                <polygon points="460,112 568,220 460,328 352,220" stroke="#c99f49" strokeOpacity="0.32" strokeWidth="0.9" />
                <line x1="42" y1={VIEW_H * 0.5} x2={VIEW_W - 42} y2={VIEW_H * 0.5} stroke="#c99f49" strokeOpacity="0.28" strokeWidth="0.8" strokeDasharray="3 8" />
                {/* Intricate 8-Point Illuminated Compass Rose */}
                <g transform="translate(848, 372)">
                  <circle cx="0" cy="0" r="30" stroke="#c99f49" strokeWidth="1.1" strokeDasharray="3 4" />
                  <circle cx="0" cy="0" r="22" stroke="#4be3a0" strokeOpacity="0.55" strokeWidth="0.9" />
                  <polygon className="map-art-compass-star" points="0,-28 5,-6 28,0 5,6 0,28 -5,6 -28,0 -5,-6" stroke="#f0cf7b" strokeWidth="1.15" fill="rgba(240,207,123,0.12)" />
                  <polygon className="map-art-compass-star" points="0,-16 3,-3 16,0 3,3 0,16 -3,3 -16,0 -3,-3" transform="rotate(45)" stroke="#4be3a0" strokeWidth="0.9" />
                  <circle cx="0" cy="0" r="3.2" fill="#f6de97" />
                </g>
              </g>
            )}

            {/* ACT II: OBSERVATÓRIO DE ÂMBAR — Graduated Brass Astrolabe, Orbital Arcs & Solar Sighting Crosshairs */}
            {theme === 'amber' && (
              <g fill="none">
                {/* Main graduated astrolabe rings */}
                <circle className="map-art-astrolabe-ring" cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="196" stroke="#f0be59" strokeOpacity="0.46" strokeWidth="1.2" strokeDasharray="2 7" />
                <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="144" stroke="#c99f49" strokeOpacity="0.48" strokeWidth="1" />
                <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="78" stroke="#f0be59" strokeOpacity="0.34" strokeWidth="0.9" strokeDasharray="6 4" />
                {/* Inclined celestial ecliptic orbits with planetary nodes */}
                <ellipse cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} rx="295" ry="118" transform={`rotate(-11 ${VIEW_W * 0.5} ${VIEW_H * 0.5})`} stroke="#f0be59" strokeOpacity="0.42" strokeWidth="1.05" strokeDasharray="8 6" />
                <ellipse cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} rx="260" ry="92" transform={`rotate(14 ${VIEW_W * 0.5} ${VIEW_H * 0.5})`} stroke="#c99f49" strokeOpacity="0.3" strokeWidth="0.9" />
                <circle cx="235" cy="148" r="5" fill="#f6de97" fillOpacity="0.55" stroke="#f0be59" strokeWidth="1" />
                <circle cx="695" cy="288" r="4.5" fill="#f6de97" fillOpacity="0.55" stroke="#f0be59" strokeWidth="1" />
                {/* Solar degree ticks along upper & lower brass vernier arcs */}
                <path d="M 110 24 H 810 M 110 416 H 810" stroke="#f0be59" strokeOpacity="0.35" strokeWidth="0.9" strokeDasharray="1 18" />
                {/* Astrolabe sighting crosshair in upper right */}
                <g transform="translate(848, 72)" stroke="#f0be59">
                  <circle className="map-art-astrolabe-ring" cx="0" cy="0" r="24" strokeWidth="1.1" strokeDasharray="4 3" />
                  <circle cx="0" cy="0" r="13" strokeWidth="0.9" />
                  <path d="M 0 -30 V 30 M -30 0 H 30" strokeWidth="0.95" opacity="0.8" />
                  <circle cx="0" cy="0" r="2.8" fill="#ffe49a" />
                </g>
              </g>
            )}

            {/* ACT III: ABISMO DE AMETISTA — Fractured Obsidian Chasm Faults, Veil Lattice & Floating Monoliths */}
            {theme === 'amethyst' && (
              <g fill="none">
                {/* Jagged chasm rock faults framing upper & lower abyss */}
                <polyline points="42,20 128,44 214,22 318,54 432,24 548,50 656,22 764,46 876,20" stroke="#c77dff" strokeOpacity="0.46" strokeWidth="1.2" />
                <polyline points="42,420 142,392 238,418 354,386 462,414 584,388 688,418 784,394 876,420" stroke="#c77dff" strokeOpacity="0.46" strokeWidth="1.2" />
                {/* Dimensional fractured diamond lattice */}
                <polygon points="460,38 648,220 460,402 272,220" stroke="#d88be8" strokeOpacity="0.46" strokeWidth="1.2" strokeDasharray="7 5" />
                <polygon points="460,92 588,220 460,348 332,220" stroke="#c99f49" strokeOpacity="0.38" strokeWidth="0.95" />
                <path d="M 460 220 L 180 68 M 460 220 L 740 76 M 460 220 L 195 372 M 460 220 L 745 366" stroke="#d88be8" strokeOpacity="0.34" strokeWidth="0.9" strokeDasharray="3 6" />
                {/* Floating carved monolith shards in corners */}
                <polygon className="map-art-monolith-float" points="828,342 848,326 864,360 844,394 824,370" fill="rgba(138, 66, 204, 0.16)" stroke="#d88be8" strokeWidth="1.15" />
                <line x1="846" y1="336" x2="844" y2="384" stroke="#f6de97" strokeOpacity="0.6" strokeWidth="1" />
                <polygon className="map-art-monolith-float" points="84,74 96,62 106,86 92,98" fill="rgba(138, 66, 204, 0.14)" stroke="#c77dff" strokeWidth="0.9" />
              </g>
            )}

            {/* Starting Threshold Brass Archway on Left Margin */}
            <g transform={`translate(34, ${VIEW_H * 0.5})`}>
              <circle cx="0" cy="0" r="18" stroke="#c99f49" strokeOpacity="0.58" strokeWidth="1.2" strokeDasharray="3 3" fill="rgba(10,14,22,0.55)" />
            </g>
          </g>

          {/* Starting threshold line when before Layer 0 */}
          {!anchorNodeId &&
            actMap.entry_node_ids.map((eid) => {
              const target = nodeMap[eid];
              if (!target) return null;
              const p0 = { cx: 34, cy: VIEW_H * 0.5 };
              const p3 = nodeSvgPos(target);
              const d = cubicPath(p0, p3);
              const isFocused = focusNodeId === eid;
              const mid = evalCubic(p0, p3, 0.54);
              const prev = evalCubic(p0, p3, 0.48);
              const angleDeg = (Math.atan2(mid.y - prev.y, mid.x - prev.x) * 180) / Math.PI;
              return (
                <g key={`entry-${eid}`}>
                  <path d={d} className={`map-edge-halo ${isFocused ? 'focused' : ''}`} fill="none" />
                  <path
                    d={d}
                    className={`map-edge edge-available ${isFocused ? 'edge-focused' : ''}`}
                    fill="none"
                  />
                  {animationSpeed !== 'reduced' && (
                    <path d={d} className={`map-edge-spark ${isFocused ? 'focused' : ''}`} fill="none" />
                  )}
                  <polygon
                    points="-5,-3.6 5.5,0 -5,3.6 -2.2,0"
                    transform={`translate(${mid.x.toFixed(1)}, ${mid.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}
                    className={`map-edge-chevron status-available ${isFocused ? 'focused' : ''}`}
                  />
                </g>
              );
            })}

          {/* Authoritative DAG edges rendered cleanly underneath medallions */}
          {actMap.edges.map((edge: MapEdgeDTO) => {
            const fromNode = nodeMap[edge.from_id];
            const toNode = nodeMap[edge.to_id];
            if (!fromNode || !toNode) return null;
            const p0 = nodeSvgPos(fromNode);
            const p3 = nodeSvgPos(toNode);
            const d = cubicPath(p0, p3);
            const isFocused = Boolean(focusNodeId && (edge.from_id === focusNodeId || edge.to_id === focusNodeId));
            const isLive = edge.status === 'available' || edge.status === 'shortcut';
            const showChevron = isLive || edge.status === 'traversed' || isFocused;
            const mid = evalCubic(p0, p3, 0.54);
            const prev = evalCubic(p0, p3, 0.48);
            const angleDeg = (Math.atan2(mid.y - prev.y, mid.x - prev.x) * 180) / Math.PI;
            return (
              <g key={`${edge.from_id}->${edge.to_id}`}>
                {isLive || edge.status === 'traversed' || isFocused ? (
                  <path
                    d={d}
                    className={`map-edge-halo ${edge.status === 'traversed' ? 'traversed' : ''} ${isFocused ? 'focused' : ''}`}
                    fill="none"
                  />
                ) : null}
                <path
                  d={d}
                  className={`map-edge edge-${edge.status} ${edge.is_shortcut ? 'edge-shortcut-flag' : ''} ${
                    isFocused ? 'edge-focused' : ''
                  }`}
                  fill="none"
                  data-edge-status={edge.status}
                />
                {(isLive || isFocused) && animationSpeed !== 'reduced' && (
                  <path d={d} className={`map-edge-spark ${isFocused ? 'focused' : ''}`} fill="none" />
                )}
                {showChevron && (
                  <polygon
                    points="-5,-3.6 5.5,0 -5,3.6 -2.2,0"
                    transform={`translate(${mid.x.toFixed(1)}, ${mid.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}
                    className={`map-edge-chevron status-${edge.status} ${isFocused ? 'focused' : ''}`}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Etched Roman Layer Milestone Headers along top of chart */}
        <div className="map-layer-milestones" aria-hidden="true">
          {layerColumns.map((col) => {
            const leftPct = (col.cx / VIEW_W) * 100;
            const isCurrent = col.layer === activeLayer;
            const isPast = col.layer < activeLayer;
            return (
              <span
                key={`lm-${col.layer}`}
                className={`map-layer-pip ${isCurrent ? 'current' : isPast ? 'past' : ''} ${col.isBossLayer ? 'boss' : ''}`}
                style={{ left: `${leftPct}%` }}
              >
                {col.isBossLayer ? t('journey.map.short.boss') : t('journey.map.layerMarker', { layer: LAYER_ROMANS[col.layer] || col.layer + 1 })}
              </span>
            );
          })}
        </div>

        {/* Interactive Node Medallions positioned in identical percentage space */}
        <div className="arcane-map-nodes-layer" role="group" aria-label={t('journey.map.group')}
          style={{ '--map-column-gap': `${(closestLayers / VIEW_W) * 100}cqw` } as React.CSSProperties}>
          {orderedNodes.map((node, idx) => {
            const { cx, cy } = nodeSvgPos(node);
            const leftPct = (cx / VIEW_W) * 100;
            const topPct = (cy / VIEW_H) * 100;
            const status = node.status || 'future';
            const isSelected = selectedNodeId === node.node_id;
            const isBoss = node.kind === 'boss';
            const shortLabel = t(`journey.map.short.${node.kind}`, {}, node.kind);
            const labelText = node.kind === 'duel' ? nodeText(t, node, 'subtitle') : shortLabel;

            return (
              <button
                key={node.node_id}
                ref={(el) => {
                  buttonRefs.current[node.node_id] = el;
                }}
                type="button"
                disabled={busy}
                className={`map-node-btn kind-${node.kind} status-${status} ${isSelected ? 'selected' : ''} ${isBoss ? 'is-boss' : ''}`}
                style={{ left: `${leftPct}%`, top: `${topPct}%`, '--map-node-x': `${leftPct}cqw` } as React.CSSProperties}
                onMouseEnter={() => setHoveredNodeId(node.node_id)}
                onMouseLeave={() => setHoveredNodeId((prev) => (prev === node.node_id ? null : prev))}
                onClick={() => {
                  if (status === 'available' && isSelected) {
                    triggerTravel(node.node_id);
                  } else {
                    arcaneAudio.play('map_node_select', { volume: 0.72, throttleMs: 80 });
                    onSelectNode(node.node_id);
                  }
                }}
                onDoubleClick={() => {
                  if (status === 'available') triggerTravel(node.node_id);
                }}
                onKeyDown={(e) => handleKeyDown(e, idx, node)}
                aria-label={t('journey.map.nodeLabel', { location: nodeText(t, node, 'title'), kind: shortLabel, state: t(`journey.map.status.${status}`, {}, t('journey.map.status.future')) })}
                data-testid={`map-node-${node.node_id}`}
                data-node-status={status}
                data-node-kind={node.kind}
              >
                <span className="map-node-ring" aria-hidden="true" />
                {isSelected && <span className="map-node-reticle" aria-hidden="true" />}
                <span className="map-node-medallion">
                  <MapNodeSigil kind={node.kind} size={isBoss ? 34 : 26} />
                </span>
                {status === 'completed' && (
                  <span className="map-node-seal" aria-hidden="true" title={t('journey.map.status.completed')}>
                    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#081612" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="2.2 6.4 4.8 9 9.8 3.2" />
                    </svg>
                  </span>
                )}
                <span className="map-node-caption">{labelText}</span>
              </button>
            );
          })}

          {/* Expressive Player Position Token */}
          <div
            className={`map-player-token ${travelingTarget ? 'traveling' : ''}`}
            style={{
              left: `${(tokenPos.x / VIEW_W) * 100}%`,
              top: `${(tokenPos.y / VIEW_H) * 100}%`,
            }}
            data-testid="map-player-token"
            aria-hidden="true"
          >
            <PlayerMapTokenSvg size={28} />
          </div>
        </div>
        <div className="map-atmosphere-motes" aria-hidden="true">
          {DOMAIN_MOTE_POSITIONS.map(([x, y]) => (
            <span key={x} className="map-atmosphere-mote" style={{ left: x + '%', top: y + '%' }} />
          ))}
        </div>
      </div>

      {/* Diegetic Compass Legend Strip below cartographic canvas */}
      <div className="arcane-map-legend" aria-hidden="true">
        <div className="legend-items-group">
          <span className="legend-item"><i className="leg-dot traversed" />{t('journey.map.legend.traversed')}</span>
          <span className="legend-item"><i className="leg-dot available" />{t('journey.map.legend.available')}</span>
          <span className="legend-item"><i className="leg-dot future" />{t('journey.map.legend.future')}</span>
          <span className="legend-item"><i className="leg-dot locked" />{t('journey.map.legend.locked')}</span>
        </div>
        <span className="legend-kbd-hint">{t('journey.map.keyboard')}</span>
      </div>
    </div>
  );
};
