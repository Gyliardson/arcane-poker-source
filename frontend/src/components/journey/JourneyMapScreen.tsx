import React, { useEffect, useMemo, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import type {
  JourneyArtifactSpec,
  JourneyNodeDTO,
  JourneySessionPayloadDTO,
  PowerCatalogItem,
} from '../../types/game';
import {
  ArchetypeEmblem,
  CloseIcon,
  CrystalIcon,
  PlayIcon,
  SparkIcon,
  UpgradeStarIcon,
} from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';
import { ArcaneMapCanvas } from './ArcaneMapCanvas';
import JourneyRivalSpecialty from './JourneyRivalSpecialty';
import { MapNodeSigil } from './MapNodeSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  busy: boolean;
  onTravel: (nodeId: string) => void;
  onUpdateLoadout: (grimoireFormation?: string[], equippedArtifacts?: string[]) => void;
  onSellPower: (powerId: string) => void;
  onSellArtifact: (artifactId: string) => void;
}

const RISK_LABEL: Record<string, string> = {
  baixo: 'Risco Baixo',
  medio: 'Risco Moderado',
  alto: 'Risco Alto',
  extremo: 'Guardião',
  variavel: 'Destino Velado',
};

const RISK_LEVEL_PIPS: Record<string, number> = {
  baixo: 1,
  medio: 2,
  alto: 3,
  extremo: 4,
  variavel: 2,
};

const ROUTE_LABEL: Record<string, string> = {
  risco: 'Ala de Risco',
  economia: 'Ala Econômica',
  misterio: 'Ala de Mistério',
  santuario: 'Ala de Repouso',
  equilibrio: 'Rota Equilibrada',
  guardiao: 'Selo do Ato',
};

const KIND_LABEL: Record<string, string> = {
  duel: 'Duelo Arcano',
  elite: 'Guarda de Elite',
  boss: 'Guardião do Domínio',
  merchant: 'Empório Arcano',
  sanctuary: 'Santuário',
  event: 'Evento do Véu',
  relic: 'Relicário',
  preparation: 'Altar de Preparo',
  mystery: 'Mistério Velado',
  challenge: 'Desafio Opcional',
};

export const JourneyMapScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  animationSpeed,
  busy,
  onTravel,
  onUpdateLoadout,
  onSellPower,
  onSellArtifact,
}) => {
  const actMap = session.act_map!;
  const build = session.build!;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    actMap.available_node_ids[0] ?? actMap.nodes[0]?.node_id ?? null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  useEffect(() => {
    const firstAvail = actMap.available_node_ids[0];
    if (firstAvail) {
      setSelectedNodeId(firstAvail);
    } else if (actMap.current_node_id) {
      setSelectedNodeId(actMap.current_node_id);
    }
  }, [actMap.act_number, actMap.current_node_id, actMap.available_node_ids]);

  const selectedNode: JourneyNodeDTO | null = useMemo(
    () => actMap.nodes.find((n) => n.node_id === selectedNodeId) ?? actMap.nodes[0] ?? null,
    [actMap.nodes, selectedNodeId],
  );

  const isChronicle = session.mode === 'chronicle';
  const canTravelSelected = Boolean(selectedNode && selectedNode.status === 'available');

  const slotLabel = (idx: number) => (idx < 3 ? `Fixo ${idx + 1}` : idx === 3 ? 'Adaptável' : `Reserva ${idx - 3}`);

  const handleGrimoireClick = (idx: number) => {
    if (busy) return;
    if (selectedSlot === null) {
      setSelectedSlot(idx);
      return;
    }
    if (selectedSlot === idx) {
      setSelectedSlot(null);
      return;
    }
    const next = [...build.grimoire_formation];
    const tmp = next[selectedSlot];
    next[selectedSlot] = next[idx];
    next[idx] = tmp;
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
  };

  const handleVaultSwap = (vaultPid: string) => {
    if (busy) return;
    const targetIdx = selectedSlot !== null ? selectedSlot : 4;
    const next = [...build.grimoire_formation];
    next[targetIdx] = vaultPid;
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
  };

  const handleToggleArtifact = (aid: string) => {
    if (busy) return;
    const isEq = build.equipped_artifacts.includes(aid);
    if (isEq) {
      onUpdateLoadout(undefined, build.equipped_artifacts.filter((x) => x !== aid));
    } else if (build.equipped_artifacts.length < build.max_equipped_artifacts) {
      onUpdateLoadout(undefined, [...build.equipped_artifacts, aid]);
    }
  };

  const openGrimoireDrawer = () => {
    arcaneAudio.play('grimoire_open', { volume: 0.78 });
    setDrawerOpen(true);
  };

  const riskKey = selectedNode?.risk_level || 'medio';
  const riskPips = RISK_LEVEL_PIPS[riskKey] ?? 2;

  return (
    <div className={`journey-stage-screen journey-map-screen theme-${actMap.domain_theme}`} data-testid="journey-map-screen">
      {/* Integrated Engraved Domain Ribbon */}
      <header className="map-domain-header map-ribbon-v2 anim-stage-enter">
        <div className="mdh-seal-crest" aria-hidden="true">
          <span className="mdh-roman">{actMap.act_roman || 'I'}</span>
        </div>

        <div className="mdh-left">
          <div className="journey-eyebrow">
            <SparkIcon size={13} />
            <span>
              {isChronicle ? 'Crônica Narrativa · Percurso Fixo' : `Expedição Procedural · Ato ${actMap.act_roman}`}
            </span>
          </div>
          <div className="mdh-title-row">
            <h1 className="journey-title" style={{ margin: 0 }}>{actMap.domain_name}</h1>
            <span className="badge-pill gold">{actMap.domain_subtitle}</span>
            {actMap.is_procedural && session.seed != null && (
              <span className="map-seed-tag tabular-nums" title="Seed da jornada">Selo #{session.seed}</span>
            )}
          </div>
          <p className="mdh-lore">{actMap.domain_lore}</p>
        </div>

        <div className="mdh-right">
          <div className="map-domain-mod" title={actMap.domain_modifier_summary}>
            <span className="mdm-lbl">Lei do Domínio</span>
            <strong>{actMap.domain_modifier_name}</strong>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm map-grimoire-trigger"
            onClick={openGrimoireDrawer}
            data-testid="btn-map-open-grimoire"
          >
            <UpgradeStarIcon size={14} />
            <span>Grimório &amp; Relíquias</span>
            <span className="map-grimoire-count tabular-nums">
              {build.equipped_artifacts.length}/{build.max_equipped_artifacts}
            </span>
          </button>
        </div>
      </header>

      {/* Persistent outcome notice after Event / Challenge bypass / Act traversal */}
      {session.last_event_outcome && (
        <div className="map-outcome-banner pixel-panel-inset anim-stage-enter" data-testid="map-outcome-banner">
          <strong>{session.last_event_outcome.event_title} — {session.last_event_outcome.title}:</strong>{' '}
          <span>{session.last_event_outcome.outcome_detail}</span>
        </div>
      )}

      {/* Main Split: Illuminated Cartographic Canvas + Cartographer's Field Dossier */}
      <div className="map-workspace-grid anim-stagger-1">
        <div className="map-canvas-column">
          <ArcaneMapCanvas
            actMap={actMap}
            selectedNodeId={selectedNodeId}
            animationSpeed={animationSpeed}
            busy={busy}
            onSelectNode={setSelectedNodeId}
            onTravelToNode={onTravel}
          />
        </div>

        <aside className="map-inspector-panel dossier-v2" data-testid="map-node-inspector">
          {selectedNode ? (
            <>
              <div className="mip-header">
                <div className={`mip-medallion kind-${selectedNode.kind}`}>
                  <MapNodeSigil kind={selectedNode.kind} size={30} />
                </div>
                <div className="mip-title-wrap">
                  <div className="mip-badges">
                    <span className="badge-pill gold">{KIND_LABEL[selectedNode.kind] || selectedNode.kind}</span>
                    {selectedNode.route_tag && (
                      <span className={`map-risk-tag risk-${riskKey}`}>
                        {ROUTE_LABEL[selectedNode.route_tag] || selectedNode.route_tag}
                      </span>
                    )}
                  </div>
                  <h2 className="mip-title">{selectedNode.title}</h2>
                  <div className="mip-sub">{selectedNode.subtitle}</div>
                </div>
              </div>

              {selectedNode.lore_note && (
                <p className="mip-lore">{selectedNode.lore_note}</p>
              )}

              {/* Structured Tactical Telemetry Strip (Risk Pips + Reward Perspective) */}
              <div className="mip-tactical-ledger">
                <div className="mip-risk-meter-row">
                  <span className="mip-ledger-k">Ameaça</span>
                  <div className="mip-risk-meter">
                    <span className="mip-risk-pips" aria-hidden="true">
                      {[1, 2, 3, 4].map((lvl) => (
                        <i key={lvl} className={`risk-pip ${lvl <= riskPips ? `lit risk-${riskKey}` : ''}`} />
                      ))}
                    </span>
                    <strong className={`risk-text-${riskKey}`}>
                      {RISK_LABEL[riskKey] || riskKey}
                    </strong>
                  </div>
                </div>
                {selectedNode.reward_hint && (
                  <div className="mip-reward-row">
                    <span className="mip-ledger-k">Recompensa</span>
                    <strong className="mip-reward-val">{selectedNode.reward_hint}</strong>
                  </div>
                )}
                {selectedNode.encounter_condition && (
                  <div className="journey-rival-specialty">
                    <p><strong>{selectedNode.encounter_condition.name}</strong> · {selectedNode.encounter_condition.summary}</p>
                  </div>
                )}
              </div>

              {selectedNode.enemy ? (
                <div className="mip-enemy-card">
                  <div className="mip-enemy-head">
                    <ArchetypeEmblem
                      archetypeId={selectedNode.enemy.archetype.id}
                      isBoss={selectedNode.enemy.is_boss}
                      accentColor={selectedNode.enemy.archetype.accent_color}
                      size={42}
                    />
                    <div className="mip-enemy-copy">
                      <div className="j-block-label">{selectedNode.enemy.archetype.name}</div>
                      <div className="jwb-desc">{selectedNode.enemy.flavor}</div>
                    </div>
                  </div>
                  <div className="jos-pills" style={{ marginTop: 6 }}>
                    {selectedNode.enemy.scouted_powers.map((pid) => (
                      <span key={pid} className="enemy-power-tag">
                        <PowerSigil powerId={pid} size={16} />
                        <span>{powersMap[pid]?.name || pid}</span>
                      </span>
                    ))}
                    {selectedNode.enemy.artifacts.map((aid) => (
                      <span key={aid} className="journey-relic-pill">
                        <ArtifactSigil artifactId={aid} size={14} />
                        <span>{artifactsMap[aid]?.name || aid}</span>
                      </span>
                    ))}
                  </div>
                  <JourneyRivalSpecialty enemy={selectedNode.enemy} />
                </div>
              ) : selectedNode.kind === 'duel' || selectedNode.kind === 'elite' || selectedNode.kind === 'boss' ? (
                <div className="mip-veiled-box">
                  Dossiê completo do adversário será revelado ao alcançar a camada adjacente ou via eventos de clarividência.
                </div>
              ) : null}

              {/* Pending tactical modifiers from Events */}
              {(session.pending_next_duel_rival_focus || 0) > 0 || session.pending_conditional_bounty ? (
                <div className="mip-alerts-box">
                  {(session.pending_next_duel_rival_focus || 0) > 0 && (
                    <div className="jwb-warn">
                      Contrapartida ativa: próximo rival inicia a Mão 1 com +{session.pending_next_duel_rival_focus} Foco.
                    </div>
                  )}
                  {session.pending_conditional_bounty && (
                    <div className="mip-bounty-note">
                      Contrato de Evento ({session.pending_conditional_bounty.source_event}): vitória no próximo duelo concede +
                      {session.pending_conditional_bounty.win_fragments} Fragmentos.
                    </div>
                  )}
                </div>
              ) : null}

              <div className="mip-cta-area">
                {canTravelSelected ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={busy}
                      onClick={() => onTravel(selectedNode.node_id)}
                      data-testid="btn-map-travel"
                    >
                      <PlayIcon size={15} />
                      <span>Explorar {selectedNode.title}</span>
                    </button>
                    <div className="mip-travel-hint">Ou clique novamente / pressione Enter no nó selecionado.</div>
                  </>
                ) : (
                  <div className="mip-status-note">
                    {selectedNode.status === 'completed'
                      ? 'Câmara já concluída nesta travessia.'
                      : selectedNode.status === 'locked'
                      ? 'Rota fechada pela escolha de caminho anterior.'
                      : 'Câmara futura: conclua um caminho conectado anterior para alcançá-la.'}
                  </div>
                )}
              </div>
            </>
          ) : null}

          {/* Interactive Compact Build Snapshot (Click to open Grimoire Workbench) */}
          <button
            type="button"
            className="mip-build-strip mip-build-trigger"
            onClick={openGrimoireDrawer}
            title="Abrir Grimório (3+1+2) & Relíquias"
          >
            <div className="mip-build-head">
              <span className="j-block-label">Grimório (3+1+2)</span>
              <span className="mip-build-edit">Editar</span>
            </div>
            <div className="mip-sigil-row">
              {build.grimoire_formation.map((pid, idx) => (
                <span
                  key={`${pid}-${idx}`}
                  className={`mip-mini-slot ${idx === 3 ? 'adapt' : idx >= 4 ? 'reserve' : ''}`}
                  title={`${slotLabel(idx)}: ${powersMap[pid]?.name || pid}`}
                >
                  <PowerSigil powerId={pid} size={16} />
                </span>
              ))}
            </div>
          </button>
        </aside>
      </div>

      {/* Inline Grimório & Relíquias Drawer with 3+1 Active vs 2 Reserve Architectural Split */}
      {drawerOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Grimório e Relíquias" data-testid="map-grimoire-drawer">
          <div className="pixel-panel map-drawer-modal anim-modal-enter">
            <div className="journey-section-header">
              <div>
                <div className="journey-eyebrow">
                  <SparkIcon size={13} />
                  <span>Altar Portátil do Viajante</span>
                </div>
                <h2 className="journey-title" style={{ fontSize: '1.28rem', margin: 0 }}>Grimório (3+1+2) &amp; Relíquias</h2>
                <p className="journey-subtitle">
                  {selectedSlot === null
                    ? 'Clique em um espaço para reorganizar a formação ou trocar com a coleção.'
                    : `Espaço "${slotLabel(selectedSlot)}" selecionado: clique no destino para trocar.`}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  arcaneAudio.play('ui_cancel', { volume: 0.65 });
                  setDrawerOpen(false);
                }}
                data-testid="btn-close-map-drawer"
              >
                <span>Fechar</span>
                <CloseIcon size={14} />
              </button>
            </div>

            <div className="grimoire-altar-split">
              <div className="grimoire-zone-active">
                <div className="grimoire-zone-label">
                  <span>Na Mesa de Duelo (3 Fixos + 1 Adaptável)</span>
                  <span className="grimoire-zone-hint">4 placas ativas em combate</span>
                </div>
                <div className="journey-grimoire-grid four-cols">
                  {build.grimoire_formation.slice(0, 4).map((pid, idx) => {
                    const spec = powersMap[pid];
                    return (
                      <button
                        key={`${pid}-${idx}`}
                        type="button"
                        disabled={busy}
                        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${selectedSlot === idx ? 'selected' : ''} ${idx === 3 ? 'slot-adapt' : 'slot-fixed'}`}
                        onClick={() => handleGrimoireClick(idx)}
                      >
                        <div className="jsc-top">
                          <span className="jsc-role">{slotLabel(idx)}</span>
                          <span className="jsc-cost-chip tabular-nums">
                            <CrystalIcon size={11} filled />
                            {spec?.base_cost ?? 0}
                          </span>
                        </div>
                        <div className="jsc-main">
                          <PowerSigil powerId={pid} size={32} />
                          <div className="jsc-meta">
                            <strong>
                              {spec?.name || pid}
                              {spec?.upgrade_name && (
                                <span className="power-upgrade-seal"><UpgradeStarIcon size={10} /></span>
                              )}
                            </strong>
                            <span className="jsc-sub">{idx === 3 ? 'Troca entre mãos' : 'Fixo no duelo'}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grimoire-zone-reserve">
                <div className="grimoire-zone-label">
                  <span>Banco de Reservas (2)</span>
                  <span className="grimoire-zone-hint">Disponíveis no Showdown para o espaço Adaptável</span>
                </div>
                <div className="journey-grimoire-grid two-cols">
                  {build.grimoire_formation.slice(4, 6).map((pid, offset) => {
                    const idx = offset + 4;
                    const spec = powersMap[pid];
                    return (
                      <button
                        key={`${pid}-${idx}`}
                        type="button"
                        disabled={busy}
                        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${selectedSlot === idx ? 'selected' : ''} slot-reserve`}
                        onClick={() => handleGrimoireClick(idx)}
                      >
                        <div className="jsc-top">
                          <span className="jsc-role">{slotLabel(idx)}</span>
                          <span className="jsc-cost-chip tabular-nums">
                            <CrystalIcon size={11} filled />
                            {spec?.base_cost ?? 0}
                          </span>
                        </div>
                        <div className="jsc-main">
                          <PowerSigil powerId={pid} size={32} />
                          <div className="jsc-meta">
                            <strong>
                              {spec?.name || pid}
                              {spec?.upgrade_name && (
                                <span className="power-upgrade-seal"><UpgradeStarIcon size={10} /></span>
                              )}
                            </strong>
                            <span className="jsc-sub">{spec?.summary}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {build.vault_powers.length > 0 && (
              <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
                <div className="j-block-label" style={{ marginBottom: 6 }}>Reserva da Coleção ({build.vault_powers.length})</div>
                <div className="journey-vault-list">
                  {build.vault_powers.map((pid) => (
                    <div key={pid} className="journey-vault-row">
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => handleVaultSwap(pid)}>
                        <PowerSigil powerId={pid} size={16} />
                        <span>{powersMap[pid]?.name || pid}</span>
                      </button>
                      {build.power_collection.length > 6 && (
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onSellPower(pid)}>
                          Vender (+{build.power_upgrades[pid] ? 30 : 20})
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {build.owned_artifacts.length > 0 && (
              <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
                <div className="j-block-label" style={{ marginBottom: 6 }}>
                  Artefatos ({build.equipped_artifacts.length}/{build.max_equipped_artifacts} equipados)
                </div>
                <div className="journey-artifact-list">
                  {build.owned_artifacts.map((aid) => {
                    const art = artifactsMap[aid];
                    const isEq = build.equipped_artifacts.includes(aid);
                    return (
                      <div key={aid} className={`journey-artifact-row ${isEq ? 'equipped' : ''}`}>
                        <ArtifactSigil artifactId={aid} size={20} />
                        <div className="jar-info">
                          <strong>{art?.name || aid}</strong>
                          <span>{art?.summary}</span>
                        </div>
                        <div className="jar-actions">
                          <button
                            type="button"
                            className={`btn btn-sm ${isEq ? 'btn-arcane' : 'btn-secondary'}`}
                            disabled={busy || (!isEq && build.equipped_artifacts.length >= build.max_equipped_artifacts)}
                            onClick={() => handleToggleArtifact(aid)}
                          >
                            {isEq ? 'Equipado' : 'Equipar'}
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onSellArtifact(aid)}>
                            +{art ? Math.floor(art.price / 2) : 25}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
