import React, { useEffect, useMemo, useRef, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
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

const VIEW_W = 920;
const VIEW_H = 440;

const KIND_SHORT: Record<string, string> = {
  duel: 'Duelo',
  elite: 'Elite',
  boss: 'Guardião',
  merchant: 'Empório',
  sanctuary: 'Santuário',
  event: 'Evento',
  relic: 'Relicário',
  preparation: 'Altar',
  mystery: 'Mistério',
  challenge: 'Desafio',
};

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

        {/* Engraved domain cartographic backdrop + SVG Bézier path network */}
        <svg
          className="arcane-map-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`map-glow-${theme}`} cx="50%" cy="50%" r="62%">
              <stop offset="0%" stopColor={theme === 'amber' ? '#f0be59' : theme === 'amethyst' ? '#c77dff' : '#4be3a0'} stopOpacity="0.18" />
              <stop offset="68%" stopColor={theme === 'amber' ? '#8c5a1a' : theme === 'amethyst' ? '#582288' : '#12503e'} stopOpacity="0.06" />
              <stop offset="100%" stopColor="#090812" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`map-boss-aura-${theme}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={theme === 'amber' ? '#f0be59' : theme === 'amethyst' ? '#d88be8' : '#c77dff'} stopOpacity="0.28" />
              <stop offset="100%" stopColor="#090812" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill={`url(#map-glow-${theme})`} />

          {/* Guardian Citadel Atmospheric Halo on Right Horizon */}
          <circle cx={VIEW_W * 0.9} cy={VIEW_H * 0.5} r="126" fill={`url(#map-boss-aura-${theme})`} />

          {/* Domain-specific engraved occult cartography watermarks */}
          <g className="map-carto-watermarks" opacity="0.34">
            <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="176" stroke="#c99f49" strokeWidth="1" strokeDasharray="4 7" fill="none" />
            <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="112" stroke="#c99f49" strokeWidth="0.9" fill="none" />
            <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="58" stroke="#c99f49" strokeWidth="0.6" strokeDasharray="2 5" fill="none" />
            <line x1="36" y1={VIEW_H * 0.5} x2={VIEW_W - 36} y2={VIEW_H * 0.5} stroke="#c99f49" strokeWidth="0.7" strokeDasharray="2 8" />

            {/* Subtle Topographic Layer Meridians */}
            {layerColumns.map((col) => (
              <line
                key={`meridian-${col.layer}`}
                x1={col.cx}
                y1="38"
                x2={col.cx}
                y2={VIEW_H - 26}
                stroke={col.layer === activeLayer ? '#f0cf7b' : '#c99f49'}
                strokeOpacity={col.layer === activeLayer ? '0.42' : '0.18'}
                strokeWidth={col.layer === activeLayer ? '1.1' : '0.7'}
                strokeDasharray="2 7"
              />
            ))}

            {/* Corner brass filigree L-clasps */}
            <path d="M 18 48 L 18 18 L 48 18 M 18 18 L 30 30" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 902 48 L 902 18 L 872 18 M 902 18 L 890 30" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 18 392 L 18 422 L 48 422 M 18 422 L 30 410" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />
            <path d="M 902 392 L 902 422 L 872 422 M 902 422 L 890 410" stroke="#f0cf7b" strokeWidth="1.5" fill="none" />

            {theme === 'emerald' && (
              <g stroke="#4be3a0" strokeWidth="1" fill="none">
                <path d="M 110 22 Q 230 52 350 22 M 350 22 Q 460 52 570 22 M 570 22 Q 690 52 810 22" strokeDasharray="3 4" />
                <path d="M 110 418 Q 230 388 350 418 M 350 418 Q 460 388 570 418 M 570 418 Q 690 388 810 418" strokeDasharray="3 4" />
                <g transform="translate(850, 380)">
                  <circle cx="0" cy="0" r="24" stroke="#c99f49" strokeWidth="1" />
                  <polygon points="0,-22 5,-5 22,0 5,5 0,22 -5,5 -22,0 -5,-5" stroke="#f0cf7b" strokeWidth="1.1" />
                </g>
              </g>
            )}

            {theme === 'amber' && (
              <g stroke="#f0be59" strokeWidth="1" fill="none">
                <circle cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} r="205" strokeDasharray="2 9" />
                <ellipse cx={VIEW_W * 0.5} cy={VIEW_H * 0.5} rx="240" ry="118" transform={`rotate(-12 ${VIEW_W * 0.5} ${VIEW_H * 0.5})`} strokeDasharray="6 6" />
                <circle cx="850" cy="70" r="18" />
                <path d="M 850 46 V 94 M 826 70 H 874" />
              </g>
            )}

            {theme === 'amethyst' && (
              <g stroke="#d88be8" strokeWidth="1.1" fill="none">
                <polygon points="460,48 615,220 460,392 305,220" strokeDasharray="5 4" />
                <path d="M 460 220 L 210 70 M 460 220 L 710 85 M 460 220 L 230 365 M 460 220 L 730 355" strokeDasharray="2 5" />
                <circle cx="850" cy="380" r="22" strokeDasharray="4 3" />
              </g>
            )}
          </g>

          {/* Starting threshold line when before Layer 0 */}
          {!anchorNodeId &&
            actMap.entry_node_ids.map((eid) => {
              const target = nodeMap[eid];
              if (!target) return null;
              const d = cubicPath({ cx: 30, cy: VIEW_H * 0.5 }, nodeSvgPos(target));
              const isFocused = focusNodeId === eid;
              return (
                <g key={`entry-${eid}`}>
                  <path d={d} className={`map-edge-halo ${isFocused ? 'focused' : ''}`} fill="none" />
                  <path
                    d={d}
                    className={`map-edge edge-available ${isFocused ? 'edge-focused' : ''}`}
                    fill="none"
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
            const showChevron =
              edge.status === 'available' || edge.status === 'shortcut' || edge.status === 'traversed' || isFocused;
            const mid = evalCubic(p0, p3, 0.54);
            const prev = evalCubic(p0, p3, 0.48);
            const angleDeg = (Math.atan2(mid.y - prev.y, mid.x - prev.x) * 180) / Math.PI;
            return (
              <g key={`${edge.from_id}->${edge.to_id}`}>
                {edge.status === 'available' || edge.status === 'shortcut' || isFocused ? (
                  <path d={d} className={`map-edge-halo ${isFocused ? 'focused' : ''}`} fill="none" />
                ) : null}
                <path
                  d={d}
                  className={`map-edge edge-${edge.status} ${edge.is_shortcut ? 'edge-shortcut-flag' : ''} ${
                    isFocused ? 'edge-focused' : ''
                  }`}
                  fill="none"
                  data-edge-status={edge.status}
                />
                {showChevron && (
                  <polygon
                    points="-5,-4 5,0 -5,4 -2.5,0"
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
                {col.isBossLayer ? 'GUARDIÃO' : `ATO · ${LAYER_ROMANS[col.layer] || col.layer + 1}`}
              </span>
            );
          })}
        </div>

        {/* Interactive Node Medallions positioned in identical percentage space */}
        <div className="arcane-map-nodes-layer" role="group" aria-label="Nós do mapa do Ato">
          {orderedNodes.map((node, idx) => {
            const { cx, cy } = nodeSvgPos(node);
            const leftPct = (cx / VIEW_W) * 100;
            const topPct = (cy / VIEW_H) * 100;
            const status = node.status || 'future';
            const isSelected = selectedNodeId === node.node_id;
            const isBoss = node.kind === 'boss';
            const shortLabel = KIND_SHORT[node.kind] || node.kind;
            const labelText = node.kind === 'boss' ? 'Guardião' : node.kind === 'duel' ? node.subtitle : shortLabel;

            return (
              <button
                key={node.node_id}
                ref={(el) => {
                  buttonRefs.current[node.node_id] = el;
                }}
                type="button"
                disabled={busy}
                className={`map-node-btn kind-${node.kind} status-${status} ${isSelected ? 'selected' : ''} ${isBoss ? 'is-boss' : ''}`}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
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
                aria-label={`${node.title} (${shortLabel}) - ${
                  status === 'available'
                    ? 'Caminho disponível'
                    : status === 'completed'
                    ? 'Concluído'
                    : status === 'current'
                    ? 'Posição atual'
                    : status === 'locked'
                    ? 'Caminho fechado'
                    : 'Caminho futuro'
                }`}
                data-testid={`map-node-${node.node_id}`}
                data-node-status={status}
                data-node-kind={node.kind}
              >
                <span className="map-node-ring" aria-hidden="true" />
                <span className="map-node-medallion">
                  <MapNodeSigil kind={node.kind} size={isBoss ? 34 : 26} />
                </span>
                {status === 'completed' && <span className="map-node-seal" aria-hidden="true" title="Concluído" />}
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
      </div>

      {/* Diegetic Compass Legend Strip below cartographic canvas */}
      <div className="arcane-map-legend" aria-hidden="true">
        <div className="legend-items-group">
          <span className="legend-item"><i className="leg-dot traversed" /> Percorrido</span>
          <span className="legend-item"><i className="leg-dot available" /> Disponível</span>
          <span className="legend-item"><i className="leg-dot future" /> Futuro</span>
          <span className="legend-item"><i className="leg-dot locked" /> Selado</span>
        </div>
        <span className="legend-kbd-hint">Setas: inspecionar · Clique duplo ou Enter: explorar</span>
      </div>
    </div>
  );
};
