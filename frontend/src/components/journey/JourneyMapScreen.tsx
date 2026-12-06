import React, { useEffect, useMemo, useState } from 'react';
import { ModalOverlay } from '../ModalOverlay';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import { domainName, domainText, journeyOutcomeText, nodeText, pendingBountyText } from './journeyContent';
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
import { useGrimoireArrangement } from '../useGrimoireArrangement';
import { ArcaneMapCanvas } from './ArcaneMapCanvas';
import { DomainWatermarkCrest, type DomainVisualTheme } from './ChamberScenography';
import JourneyRivalSpecialty from './JourneyRivalSpecialty';
import { MapNodeSigil } from './MapNodeSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  busy: boolean;
  actionError?: string | null;
  onTravel: (nodeId: string) => void;
  onUpdateLoadout: (grimoireFormation?: string[], equippedArtifacts?: string[]) => void;
  onSellPower: (powerId: string) => void;
  onSellArtifact: (artifactId: string) => void;
}

const RISK_LEVEL_PIPS: Record<string, number> = {
  baixo: 1,
  medio: 2,
  alto: 3,
  extremo: 4,
  variavel: 2,
};

export const JourneyMapScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  animationSpeed,
  busy,
  actionError,
  onTravel,
  onUpdateLoadout,
  onSellPower,
  onSellArtifact,
}) => {
  const { t, locale } = useI18n();
  const actMap = session.act_map!;
  const build = session.build!;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    actMap.available_node_ids[0] ?? actMap.nodes[0]?.node_id ?? null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const arrangement = useGrimoireArrangement(build.grimoire_formation, busy, next => {
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
  });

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

  const slotLabel = (idx: number) => (idx < 3 ? t('journey.slot.fixed', { slot: idx + 1 }) : idx === 3 ? t('journey.slot.flex') : t('journey.slot.reserve', { slot: idx - 3 }));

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
    arrangement.choose(idx, build.grimoire_formation[selectedSlot]);
  };

  const handleVaultSwap = (vaultPid: string) => {
    if (busy) return;
    const targetIdx = selectedSlot !== null ? selectedSlot : 4;
    arrangement.choose(targetIdx, vaultPid);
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
    setSelectedSlot(null);
    setDrawerOpen(true);
  };

  const riskKey = selectedNode?.risk_level || 'medio';
  const riskPips = RISK_LEVEL_PIPS[riskKey] ?? 2;
  const outcome = journeyOutcomeText(t, locale, session);

  return (
    <div className={`journey-stage-screen journey-map-screen vh-map-table theme-${actMap.domain_theme}`} data-testid="journey-map-screen">
      {/* Integrated Engraved Domain Ribbon */}
      <header className="map-domain-header map-ribbon-v2 vh-brass-clasp anim-stage-enter">
        <div className="mdh-seal-crest" aria-hidden="true">
          <span className="mdh-roman">{actMap.act_roman || 'I'}</span>
        </div>

        <div className="mdh-left">
          <div className="journey-eyebrow">
            <SparkIcon size={13} />
            <span>
              {isChronicle ? t('journey.map.chronicle') : t('journey.map.expedition', { act: actMap.act_roman })}
            </span>
          </div>
          <div className="mdh-title-row">
            <h1 className="journey-title" style={{ margin: 0 }}>{domainName(t, actMap)}</h1>
            <span className="badge-pill gold">{domainText(t, actMap, 'subtitle')}</span>
            {actMap.is_procedural && session.seed != null && (
              <span className="map-seed-tag tabular-nums" title={t('journey.map.seedTitle')}>{t('journey.map.seed', { seed: String(session.seed) })}</span>
            )}
          </div>
          <p className="mdh-lore">{domainText(t, actMap, 'lore')}</p>
        </div>

        <div className="mdh-right">
          <div className="map-domain-mod" title={domainText(t, actMap, 'modifier_summary')}>
            <span className="mdm-lbl">{t('journey.map.domainRule')}</span>
            <strong>{domainText(t, actMap, 'modifier_name')}</strong>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm map-grimoire-trigger"
            onClick={openGrimoireDrawer}
            data-testid="btn-map-open-grimoire"
          >
            <UpgradeStarIcon size={14} />
            <span>{t('journey.grimoireRelics')}</span>
            <span className="map-grimoire-count tabular-nums">
              {build.equipped_artifacts.length}/{build.max_equipped_artifacts}
            </span>
          </button>
        </div>
      </header>

      {/* Persistent outcome notice after Event / Challenge bypass / Act traversal */}
      {outcome && (
        <div className="map-outcome-banner pixel-panel-inset anim-stage-enter" data-testid="map-outcome-banner">
          <strong>{outcome.title}</strong>{' '}
          <span>{outcome.detail}</span>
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

        <aside className="map-inspector-panel dossier-v2 vh-mat-parchment vh-brass-clasp" data-testid="map-node-inspector">
          <DomainWatermarkCrest
            theme={(actMap.domain_theme as DomainVisualTheme) || 'emerald'}
            className="mip-parchment-watermark"
          />
          {selectedNode ? (
            <div className="mip-dossier-body">
              <div className="mip-header">
                <div className={`mip-medallion kind-${selectedNode.kind}`}>
                  <MapNodeSigil kind={selectedNode.kind} size={30} />
                </div>
                <div className="mip-title-wrap">
                  <div className="mip-badges">
                    <span className="badge-pill gold">{t(`journey.kind.${selectedNode.kind}`, {}, selectedNode.kind)}</span>
                    {selectedNode.route_tag && (
                      <span className={`map-risk-tag risk-${riskKey}`}>
                        {t(`journey.route.${selectedNode.route_tag}`, {}, selectedNode.route_tag)}
                      </span>
                    )}
                  </div>
                  <h2 className="mip-title">{nodeText(t, selectedNode, 'title')}</h2>
                  <div className="mip-sub">{nodeText(t, selectedNode, 'subtitle')}</div>
                </div>
              </div>

              {selectedNode.lore_note && (
                <p className={`mip-lore ${!selectedNode.enemy ? 'mip-lore-chamber' : ''}`}>
                  {nodeText(t, selectedNode, 'lore_note')}
                </p>
              )}

              {/* Structured Tactical Telemetry Strip (Risk Pips + Reward Perspective) */}
              <div className="mip-tactical-ledger">
                <div className="mip-risk-meter-row">
                  <span className="mip-ledger-k">{t('journey.map.threat')}</span>
                  <div className="mip-risk-meter">
                    <span className="mip-risk-pips" aria-hidden="true">
                      {[1, 2, 3, 4].map((lvl) => (
                        <i key={lvl} className={`risk-pip ${lvl <= riskPips ? `lit risk-${riskKey}` : ''}`} />
                      ))}
                    </span>
                    <strong className={`risk-text-${riskKey}`}>
                      {t(`journey.risk.${riskKey}`, {}, riskKey)}
                    </strong>
                  </div>
                </div>
                {selectedNode.reward_hint && (
                  <div className="mip-reward-row">
                    <span className="mip-ledger-k">{t('journey.map.reward')}</span>
                    <strong className="mip-reward-val">{nodeText(t, selectedNode, 'reward_hint')}</strong>
                  </div>
                )}
                {selectedNode.encounter_condition && (
                  <div className="journey-rival-specialty">
                    <p><strong>{t(`journey.condition.${selectedNode.encounter_condition.id}.name`, {}, selectedNode.encounter_condition.name)}</strong> · {t(`journey.condition.${selectedNode.encounter_condition.id}.summary`, {}, selectedNode.encounter_condition.summary)}</p>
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
                      <div className="j-block-label">{t(`journey.archetype.${selectedNode.enemy.archetype.id}`, {}, selectedNode.enemy.archetype.name)}</div>
                      <div className="jwb-desc">{t(`journey.enemy.${selectedNode.enemy.enemy_id}.flavor`, {}, selectedNode.enemy.flavor)}</div>
                    </div>
                  </div>
                  <div className="mip-enemy-powers-block">
                    <span className="mip-enemy-powers-k">
                      {t('journey.prep.scouted', {
                        current: selectedNode.enemy.scouted_powers.length,
                        total: selectedNode.enemy.grimoire_size,
                      })}
                    </span>
                    <div className="jos-pills">
                      {selectedNode.enemy.scouted_powers.map((pid) => (
                        <span key={pid} className="enemy-power-tag">
                          <PowerSigil powerId={pid} size={16} />
                          <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                        </span>
                      ))}
                      {selectedNode.enemy.artifacts.map((aid) => (
                        <span key={aid} className="journey-relic-pill">
                          <ArtifactSigil artifactId={aid} size={14} />
                          <span>{t(`content.artifact.${aid}.name`, {}, artifactsMap[aid]?.name || aid)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <JourneyRivalSpecialty enemy={selectedNode.enemy} />
                </div>
              ) : selectedNode.kind === 'duel' || selectedNode.kind === 'elite' || selectedNode.kind === 'boss' ? (
                <div className="mip-veiled-box">
                  {t('journey.map.veiledDossier')}
                </div>
              ) : null}

              {/* Pending tactical modifiers from Events */}
              {(session.pending_next_duel_rival_focus || 0) > 0 || session.pending_conditional_bounty ? (
                <div className="mip-alerts-box">
                  {(session.pending_next_duel_rival_focus || 0) > 0 && (
                    <div className="jwb-warn">
                      {t('journey.nextRivalFocus', { focus: session.pending_next_duel_rival_focus ?? 0 })}
                    </div>
                  )}
                  {session.pending_conditional_bounty && (
                    <div className="mip-bounty-note">
                      {pendingBountyText(t, session.pending_conditional_bounty)}
                    </div>
                  )}
                </div>
              ) : null}

              <div className="mip-footer-dock">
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
                        <span>{t('journey.map.explore', { name: nodeText(t, selectedNode, 'title') })}</span>
                      </button>
                      <div className="mip-travel-hint">{t('journey.map.travelHint')}</div>
                    </>
                  ) : (
                    <div className="mip-status-note">
                      {selectedNode.status === 'completed'
                        ? t('journey.map.completed')
                        : selectedNode.status === 'locked'
                        ? t('journey.map.locked')
                        : t('journey.map.future')}
                    </div>
                  )}
                </div>

                {/* Interactive Compact Build Snapshot (Click to open Grimoire Workbench) */}
                <button
                  type="button"
                  className="mip-build-strip mip-build-trigger"
                  onClick={openGrimoireDrawer}
                  title={t('journey.map.openGrimoire')}
                >
                  <div className="mip-build-head">
                    <span className="j-block-label">{t('journey.grimoireFormation')}</span>
                    <span className="mip-build-edit">{t('journey.map.edit')}</span>
                  </div>
                  <div className="mip-sigil-row mip-sigil-split">
                    {build.grimoire_formation.map((pid, idx) => (
                      <span
                        key={`${pid}-${idx}`}
                        className={`mip-mini-slot ${idx === 3 ? 'adapt' : idx >= 4 ? 'reserve' : ''}`}
                        title={t('journey.slotPower', { slot: slotLabel(idx), power: t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid) })}
                      >
                        <PowerSigil powerId={pid} size={16} />
                      </span>
                    ))}
                  </div>
                </button>
              </div>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Inline Grimório & Relíquias Drawer with 3+1 Active vs 2 Reserve Architectural Split */}
      {drawerOpen && (
        <ModalOverlay
          aria-label={t('journey.grimoireRelics')}
          data-testid="map-grimoire-drawer"
          onDismiss={() => {
            arrangement.cancel();
            arcaneAudio.play('ui_cancel', { volume: 0.65 });
            setDrawerOpen(false);
          }}
        >
          <div className="pixel-panel map-drawer-modal vh-brass-clasp anim-modal-enter">
            <div className="journey-section-header">
              <div>
                <div className="journey-eyebrow">
                  <SparkIcon size={13} />
                  <span>{t('journey.map.drawerEyebrow')}</span>
                </div>
                <h2 tabIndex={-1} data-dialog-focus className="journey-title" style={{ fontSize: '1.28rem', margin: 0 }}>{t('journey.map.drawTitle')}</h2>
                <p className="journey-subtitle">
                  {selectedSlot === null
                    ? t('journey.slot.choose')
                    : t('journey.slot.swap', { slot: slotLabel(selectedSlot) })}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  arrangement.cancel();
                  arcaneAudio.play('ui_cancel', { volume: 0.65 });
                  setDrawerOpen(false);
                }}
                data-testid="btn-close-map-drawer"
              >
                <span>{t('journey.close')}</span>
                <CloseIcon size={14} />
              </button>
            </div>

            {actionError && <p role="alert" className="decision-error">{actionError}</p>}
            <div ref={arrangement.scope} className="grimoire-altar-split">
              <div className="grimoire-zone-active">
                <div className="grimoire-zone-label">
                  <span>{t('journey.slot.activeGroup')}</span>
                  <span className="grimoire-zone-hint">{t('journey.slot.activeHelp')}</span>
                </div>
                <div className="journey-grimoire-grid four-cols">
                  {build.grimoire_formation.slice(0, 4).map((pid, idx) => {
                    const spec = powersMap[pid];
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={busy}
                        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${selectedSlot === idx ? 'selected' : ''} ${idx === 3 ? 'slot-adapt' : 'slot-fixed'}`}
                        {...arrangement.slotProps(idx)}
                        aria-pressed={selectedSlot === idx}
                        onClick={event => { if (arrangement.acceptClick(event.detail)) handleGrimoireClick(idx); }}
                      >
                        <div className="jsc-top">
                          <span className="jsc-role">{slotLabel(idx)}</span>
                          <div className="grimoire-slot-head-right">
                            <span className="jsc-cost-chip tabular-nums">
                              <CrystalIcon size={11} filled />
                              {spec?.base_cost ?? 0}
                            </span>
                            <span className="vh-card-grip-mark" aria-hidden="true">
                              <i /><i /><i /><i /><i /><i />
                            </span>
                          </div>
                        </div>
                        <div className="jsc-main">
                          <span className="jsc-sigil-well">
                            <PowerSigil powerId={pid} size={32} />
                          </span>
                          <div className="jsc-meta">
                            <strong>
                              {t(`content.power.${pid}.name`, {}, spec?.name || pid)}
                              {spec?.upgrade_name && (
                                <span className="power-upgrade-seal"><UpgradeStarIcon size={10} /></span>
                              )}
                            </strong>
                            <span className="jsc-sub">{idx === 3 ? t('journey.slot.flexHelp') : t('journey.slot.fixedHelp')}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grimoire-zone-reserve">
                <div className="grimoire-zone-label">
                  <span>{t('journey.slot.reserveGroup')}</span>
                  <span className="grimoire-zone-hint">{t('journey.slot.reserveHelp')}</span>
                </div>
                <div className="journey-grimoire-grid two-cols">
                  {build.grimoire_formation.slice(4, 6).map((pid, offset) => {
                    const idx = offset + 4;
                    const spec = powersMap[pid];
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={busy}
                        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${selectedSlot === idx ? 'selected' : ''} slot-reserve`}
                        {...arrangement.slotProps(idx)}
                        aria-pressed={selectedSlot === idx}
                        onClick={event => { if (arrangement.acceptClick(event.detail)) handleGrimoireClick(idx); }}
                      >
                        <div className="jsc-top">
                          <span className="jsc-role">{slotLabel(idx)}</span>
                          <div className="grimoire-slot-head-right">
                            <span className="jsc-cost-chip tabular-nums">
                              <CrystalIcon size={11} filled />
                              {spec?.base_cost ?? 0}
                            </span>
                            <span className="vh-card-grip-mark" aria-hidden="true">
                              <i /><i /><i /><i /><i /><i />
                            </span>
                          </div>
                        </div>
                        <div className="jsc-main">
                          <span className="jsc-sigil-well">
                            <PowerSigil powerId={pid} size={32} />
                          </span>
                          <div className="jsc-meta">
                            <strong>
                              {t(`content.power.${pid}.name`, {}, spec?.name || pid)}
                              {spec?.upgrade_name && (
                                <span className="power-upgrade-seal"><UpgradeStarIcon size={10} /></span>
                              )}
                            </strong>
                            <span className="jsc-sub">{spec && t(`content.power.${spec.text_id ?? spec.id}.summary`, {}, spec.summary)}</span>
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
                <div className="j-block-label" style={{ marginBottom: 6 }}>{t('journey.map.collectionReserve', { count: build.vault_powers.length })}</div>
                <div className="journey-vault-list">
                  {build.vault_powers.map((pid) => (
                    <div key={pid} className="journey-vault-row">
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => handleVaultSwap(pid)}>
                        <PowerSigil powerId={pid} size={16} />
                        <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                      </button>
                      {build.power_collection.length > 6 && (
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onSellPower(pid)}>
                          {t('journey.sellRefund', { refund: build.power_upgrades[pid] ? 30 : 20 })}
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
                  {t('journey.map.artifacts', { current: build.equipped_artifacts.length, total: build.max_equipped_artifacts })}
                </div>
                <div className="journey-artifact-list">
                  {build.owned_artifacts.map((aid) => {
                    const art = artifactsMap[aid];
                    const isEq = build.equipped_artifacts.includes(aid);
                    return (
                      <div key={aid} className={`journey-artifact-row ${isEq ? 'equipped' : ''}`}>
                        <ArtifactSigil artifactId={aid} size={20} />
                        <div className="jar-info">
                          <strong>{t(`content.artifact.${aid}.name`, {}, art?.name || aid)}</strong>
                          <span>{art && t(`content.artifact.${aid}.summary`, {}, art.summary)}</span>
                        </div>
                        <div className="jar-actions">
                          <button
                            type="button"
                            className={`btn btn-sm ${isEq ? 'btn-arcane' : 'btn-secondary'}`}
                            disabled={busy || (!isEq && build.equipped_artifacts.length >= build.max_equipped_artifacts)}
                            onClick={() => handleToggleArtifact(aid)}
                          >
                            {isEq ? t('journey.equipped') : t('journey.equip')}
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
        </ModalOverlay>
      )}
    </div>
  );
};
