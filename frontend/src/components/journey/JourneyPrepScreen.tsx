import { SCENE_SPRITES } from '../../assets/pixelAssets';
import { useI18n } from '../../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import type {
  JourneyArtifactSpec,
  JourneySessionPayloadDTO,
  PowerCatalogItem,
} from '../../types/game';
import {
  ArchetypeEmblem,
  CrystalIcon,
  FragmentShardIcon,
  SparkIcon,
  SwordCrossIcon,
  UpgradeStarIcon,
  WagerSealIcon,
} from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';
import { useGrimoireArrangement } from '../useGrimoireArrangement';
import { artifactSummary, nodeText, pendingBountyText, prepServiceText } from './journeyContent';
import JourneyRivalSpecialty from './JourneyRivalSpecialty';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  onUpdateLoadout: (grimoireFormation?: string[], equippedArtifacts?: string[]) => void;
  onSellPower: (powerId: string) => void;
  onSellArtifact: (artifactId: string) => void;
  onStartDuel: (wagerId: string | null) => void;
  onBuyService: (serviceId: string) => void;
  onDeclineChallenge?: () => void;
}

export const JourneyPrepScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  busy,
  onUpdateLoadout,
  onSellPower,
  onSellArtifact,
  onStartDuel,
  onBuyService,
  onDeclineChallenge,
}) => {
  const { t, formatNumber } = useI18n();
  const build = session.build!;
  const prep = session.prep!;
  const enemy = prep.enemy;
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [selectedWagerId, setSelectedWagerId] = useState<string | null>(null);
  const activeWager = prep.available_wagers.find(wager => wager.wager_id === selectedWagerId && wager.affordable);
  const services = prep.services ?? [];
  const serviceStatus = useRef<HTMLDivElement>(null);
  const requestedService = useRef(false);
  useEffect(() => {
    if (prep.service_used && requestedService.current) {
      serviceStatus.current?.focus();
      requestedService.current = false;
    }
  }, [prep.service_used]);

  const grimoire = build.grimoire_formation;
  const arrangement = useGrimoireArrangement(grimoire, busy, next => {
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
  });
  const collection = build.power_collection;
  const vault = build.vault_powers;
  const ownedArtifacts = build.owned_artifacts;
  const equippedArtifacts = build.equipped_artifacts;
  const canSellPowers = collection.length > 6;

  const slotLabel = (idx: number) => {
    if (idx < 3) return t('journey.slot.fixed', { slot: idx + 1 });
    if (idx === 3) return t('journey.slot.flex');
    return t('journey.slot.reserve', { slot: idx - 3 });
  };

  const handleGrimoireClick = (idx: number) => {
    if (busy) return;
    if (selectedSlot === null) {
      arcaneAudio.play('ui_select', { volume: 0.65 });
      setSelectedSlot(idx);
      return;
    }
    if (selectedSlot === idx) {
      arcaneAudio.play('ui_cancel', { volume: 0.6 });
      setSelectedSlot(null);
      return;
    }
    arrangement.choose(idx, grimoire[selectedSlot]);
  };

  const handleVaultSwap = (vaultPowerId: string) => {
    if (busy) return;
    const targetIdx = selectedSlot !== null ? selectedSlot : 4;
    arrangement.choose(targetIdx, vaultPowerId);
  };

  const handleToggleArtifact = (aid: string) => {
    if (busy) return;
    const isEq = equippedArtifacts.includes(aid);
    if (isEq) {
      onUpdateLoadout(undefined, equippedArtifacts.filter((x) => x !== aid));
    } else if (equippedArtifacts.length < build.max_equipped_artifacts) {
      onUpdateLoadout(undefined, [...equippedArtifacts, aid]);
    }
  };

  const activeAvgCost = (() => {
    const activeSpecs = grimoire.slice(0, 4).map((pid) => powersMap[pid]).filter(Boolean);
    if (!activeSpecs.length) return 0;
    return activeSpecs.reduce((acc, s) => acc + (s?.base_cost ?? 0), 0) / activeSpecs.length;
  })();

  const renderSlotButton = (pid: string, idx: number, showSummary = false) => {
    const spec = powersMap[pid];
    const isSel = selectedSlot === idx;
    const isSwapCandidate = selectedSlot !== null && selectedSlot !== idx;
    const upgName = spec?.upgrade_name && t(`content.upgrade.${spec.upgrade_id}.name`, {}, spec.upgrade_name);
    return (
      <button
        key={idx}
        type="button"
        disabled={busy}
        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${isSel ? 'selected' : ''} ${
          isSwapCandidate ? 'swap-candidate' : ''
        } ${idx === 3 ? 'slot-adapt' : idx >= 4 ? 'slot-reserve' : 'slot-fixed'}`}
        {...arrangement.slotProps(idx)}
        aria-pressed={isSel}
        onClick={event => { if (arrangement.acceptClick(event.detail)) handleGrimoireClick(idx); }}
        onKeyDown={event => { if (event.key === 'Escape') setSelectedSlot(null); }}
        title={spec && t(`content.power.${spec.text_id ?? spec.id}.rules_detail`, {}, spec.rules_detail)}
        data-testid={`grimoire-slot-${idx}`}
      >
        <div className="jsc-top">
          <span className="jsc-role">{slotLabel(idx)}</span>
          <div className="grimoire-slot-head-right">
            <span className="jsc-cost-chip tabular-nums" title={t('journey.prep.arcanaCost')}>
              <CrystalIcon size={11} filled />
              <span>{spec?.base_cost ?? 0}</span>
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
              {upgName && (
                <span className="power-upgrade-seal" title={t('journey.slotPower', { slot: upgName, power: t(`content.upgrade.${spec?.upgrade_text_id ?? spec?.upgrade_id}.summary`, {}, spec?.upgrade_summary ?? '') })}>
                  <UpgradeStarIcon size={10} />
                </span>
              )}
            </strong>
            <span className="jsc-sub">
              {showSummary && spec?.summary ? t(`content.power.${spec.text_id ?? spec.id}.summary`, {}, spec.summary) : t(idx === 3 ? 'journey.slot.flexHelp' : 'journey.slot.fixedHelp')}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="journey-stage-screen vh-stage-wide" data-testid="journey-prep-screen">
      <div className="sanctuary-chamber-shell prep-wartable-shell vh-prep-workbench anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <div className="journey-prep-grid prep-v2-grid">
          {/* Left: Physical Ivory Parchment Rival Bounty Dossier + Wax-Sealed Risk Contracts + Battle CTA */}
          <section className="prep-dossier-col vh-brass-clasp anim-stagger-1">
            <div className="prep-rival-banner">
              <div className="jcc-enemy-head">
                <div className="prep-emblem-socket">
                  <ArchetypeEmblem
                    archetypeId={enemy.archetype.id}
                    isBoss={enemy.is_boss}
                    accentColor={enemy.archetype.accent_color}
                  />
                </div>
                <div>
                  <span className={`badge-pill ${enemy.is_boss ? 'purple' : 'gold'}`}>{session.current_node ? nodeText(t, session.current_node, 'title') : prep.title}</span>
                  <h1 className="journey-title" style={{ fontSize: '1.32rem', marginTop: 4 }}>{t(`journey.enemy.${enemy.enemy_id}.name`, {}, enemy.name)}</h1>
                  <div className="journey-subtitle" style={{ margin: 0 }}>{t(`journey.enemy.${enemy.enemy_id}.title`, {}, enemy.title)}</div>
                </div>
              </div>

              <p className="jcc-desc">{t(`journey.enemy.${enemy.enemy_id}.flavor`, {}, enemy.flavor)}</p>
              {prep.briefing && <p className="jcc-desc">{session.current_node ? nodeText(t, session.current_node, 'lore_note') : prep.briefing}</p>}
              <JourneyRivalSpecialty enemy={enemy} />
              {prep.encounter_condition && (
                <div className="journey-rival-specialty">
                  <p><strong>{t(`journey.condition.${prep.encounter_condition.id}.name`, {}, prep.encounter_condition.name)}</strong> · {t(`journey.condition.${prep.encounter_condition.id}.summary`, {}, prep.encounter_condition.summary)}</p>
                </div>
              )}
            </div>

            <div className="prep-inset-ledger">
              <div className="j-block-label">
                {t('journey.prep.scouted', { current: enemy.scouted_powers.length, total: enemy.grimoire_size })}
              </div>
              <div className="jos-pills" style={{ marginTop: 6 }}>
                {enemy.scouted_powers.map((pid) => (
                  <span key={pid} className="enemy-power-tag">
                    <PowerSigil powerId={pid} size={16} />
                    <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, enemy.grimoire_size - enemy.scouted_powers.length) }).map((_, i) => (
                  <span key={`unk-${i}`} className="enemy-power-unknown" title={t('journey.prep.unknown')}>?</span>
                ))}
              </div>
              {enemy.artifacts.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div className="j-block-label">{t('journey.prep.rivalArtifacts')}</div>
                  <div className="jos-pills" style={{ marginTop: 4 }}>
                    {enemy.artifacts.map((aid) => {
                      const art = artifactsMap[aid];
                      return (
                        <span key={aid} className="journey-relic-pill" title={art && artifactSummary(t, session, aid, art.summary)}>
                          <ArtifactSigil artifactId={aid} size={16} />
                          <span>{t(`content.artifact.${aid}.name`, {}, art?.name || aid)}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {prep.available_wagers.length > 0 && <div className="prep-inset-ledger prep-wagers-ledger">
              <div className="j-block-label">
                <WagerSealIcon />
                <span>{t('journey.prep.wagers')}</span>
              </div>
              <p className="jwb-desc">{t('journey.contract.terms')}</p>
              <div className="journey-wager-list">
                {prep.available_wagers.map((w) => {
                  const active = activeWager?.wager_id === w.wager_id;
                  return (
                    <button
                      key={w.wager_id}
                      type="button"
                      aria-pressed={active}
                      disabled={busy || (!active && !w.affordable)}
                      className={`journey-wager-btn wager-slip-v2 ${active ? 'selected' : ''}`}
                      onClick={() => {
                        arcaneAudio.play(active ? 'ui_cancel' : 'wager_seal', { volume: 0.80 });
                        setSelectedWagerId(active ? null : w.wager_id);
                      }}
                      data-testid={`btn-wager-${w.wager_id}`}
                    >
                      <div className="jwb-top">
                        <strong>{t(`content.wager.${w.wager_id}.name`, {}, w.name)}</strong>
                        <span className="wager-payout-pill tabular-nums">
                          {w.stake > 0 && <>{w.stake} &rarr; </>}
                          <FragmentShardIcon size={11} /> +{formatNumber(w.payout_fragments)}
                        </span>
                      </div>
                      <div className="jwb-desc">{w.stake > 0 ? w.description : t(`content.wager.${w.wager_id}.description`, {}, w.description)}</div>
                      {!w.affordable && !active && (
                        <div className="jwb-warn">{w.unavailable_reason
                          ? t(`journey.contract.${w.unavailable_reason}`)
                          : t('journey.prep.needFunds', { cost: t('journey.shards', { count: w.stake }) })}</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>}

            {(prep.is_optional_challenge || (prep.pending_rival_focus ?? 0) > 0 || prep.pending_bounty) && (
              <div className="prep-inset-ledger" style={{ display: 'grid', gap: 4 }}>
                {prep.is_optional_challenge && (
                  <div className="j-block-label">
                    {t('journey.prep.optional')}
                  </div>
                )}
                {(prep.pending_rival_focus ?? 0) > 0 && (
                  <div className="jwb-warn">
                    {t('journey.nextRivalFocus', { focus: prep.pending_rival_focus ?? 0 })}
                  </div>
                )}
                {prep.pending_bounty && (
                  <div className="mip-bounty-note">
                    {pendingBountyText(t, prep.pending_bounty)}
                  </div>
                )}
              </div>
            )}

            {prep.reserve_ready && (
              <div className="prep-inset-ledger">
                <div className="j-block-label">{t('journey.economy.reserve.title')}</div>
                <p className="jwb-desc">{t('journey.economy.reserve.detail')}</p>
              </div>
            )}
            {prep.service_used && (
              <div ref={serviceStatus} tabIndex={-1} className="prep-inset-ledger" data-testid="prep-service-used">
                <div className="j-block-label">{t('journey.service.used')}</div>
                <p className="jwb-desc">{prepServiceText(t, session, prep.service_used).name}</p>
              </div>
            )}
            {services.length > 0 && (
              <details className="prep-inset-ledger prep-wagers-ledger" data-testid="prep-services">
                <summary className="j-block-label">{t('journey.service.list')}</summary>
                <p className="jwb-desc">{t('journey.service.limit')}</p>
                <div className="journey-wager-list">
                  {services.map(service => {
                    const text = prepServiceText(t, session, service);
                    return (
                      <button key={service.id} type="button" className="journey-wager-btn wager-slip-v2"
                        disabled={busy || !service.affordable} onClick={() => {
                          requestedService.current = true;
                          onBuyService(service.id);
                        }}>
                        <span className="jwb-top">
                          <strong>{text.name}</strong>
                          <span className="wager-payout-pill">{t('journey.shards', { count: service.price })}</span>
                        </span>
                        <span className="jwb-desc">{text.detail}</span>
                        {!service.affordable && <span className="jwb-warn">{t('journey.service.insufficient')}</span>}
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
            <div className="prep-cta-stack">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={busy}
                onClick={() => onStartDuel(activeWager?.wager_id ?? null)}
                data-testid="btn-journey-start-duel"
              >
                <SwordCrossIcon size={16} />
                <span>{activeWager ? t('journey.prep.startContract') : t('journey.prep.startDuel')}</span>
              </button>

              {prep.is_optional_challenge && onDeclineChallenge && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={onDeclineChallenge}
                  data-testid="btn-decline-challenge"
                >
                  <span>{t('journey.prep.decline')}</span>
                </button>
              )}
            </div>
          </section>

          {/* Right: Architectural 3+1+2 Grimoire Altar + Vault + Relic Sockets */}
          <section className="prep-altar-col vh-brass-clasp anim-stagger-2">
            <img src={SCENE_SPRITES.tableSigil} alt="" aria-hidden="true" className="vh-felt-sigil-bg pixel-art" />
            <div className="prep-altar-head">
              <div>
                <div className="journey-eyebrow">
                  <SparkIcon size={13} />
                  <span>{t('journey.prep.setup')}</span>
                </div>
                <h2 className="jcc-title" style={{ margin: '2px 0 0', fontSize: '1.18rem' }}>{t('journey.grimoireFormation')}</h2>
              </div>
              <div className="prep-curve-pill tabular-nums" title={t('journey.prep.avgHelp')}>
                <CrystalIcon size={12} filled />
                <span>{t('journey.prep.avg', { cost: formatNumber(activeAvgCost, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</span>
              </div>
            </div>

            <div className={`prep-swap-guide ${selectedSlot !== null ? 'active' : ''}`}>
              {selectedSlot === null
                ? t('journey.slot.choose')
                : t('journey.slot.swap', { slot: slotLabel(selectedSlot) })}
            </div>

            {/* Illuminated Split Altar: Active Combat 4 vs Reserve 2 */}
            <div ref={arrangement.scope} className="grimoire-altar-split" data-testid="journey-grimoire-slots">
              <div className="grimoire-zone-active">
                <div className="grimoire-zone-label">
                  <span>{t('journey.slot.activeGroup')}</span>
                  <span className="grimoire-zone-hint">{t('journey.slot.activeHelp')}</span>
                </div>
                <div className="journey-grimoire-grid two-by-two-prep">
                  {grimoire.slice(0, 4).map((pid, idx) => renderSlotButton(pid, idx, false))}
                </div>
              </div>

              <div className="grimoire-zone-reserve">
                <div className="grimoire-zone-label">
                  <span>{t('journey.slot.reserveGroup')}</span>
                  <span className="grimoire-zone-hint">{t('journey.slot.reserveHelp')}</span>
                </div>
                <div className="journey-grimoire-grid two-cols">
                  {grimoire.slice(4, 6).map((pid, offset) => renderSlotButton(pid, offset + 4, true))}
                </div>
              </div>
            </div>

            {/* Compact Vault & Relics Sockets Strip */}
            <div className="prep-bottom-ledgers">
              <div className="prep-inset-ledger">
                <div className="j-col-head" style={{ marginBottom: 6 }}>
                  <span className="j-block-label">
                    {t('journey.prep.collection', { current: collection.length, total: build.collection_max_size, reserve: vault.length })}
                  </span>
                </div>
                {vault.length === 0 ? (
                  <div className="jwb-desc">{t('journey.prep.collectionEmpty')}</div>
                ) : (
                  <div className="journey-vault-list" data-testid="journey-vault-list">
                    {vault.map((pid) => {
                      const spec = powersMap[pid];
                      return (
                        <div key={pid} className="journey-vault-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => handleVaultSwap(pid)}
                            title={t('journey.prep.move', { slot: slotLabel(selectedSlot ?? 4) })}
                            data-testid={`btn-equip-vault-${pid}`}
                          >
                            <PowerSigil powerId={pid} size={16} />
                            <span>{t(`content.power.${pid}.name`, {}, spec?.name || pid)}</span>
                          </button>
                          {canSellPowers && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => onSellPower(pid)}
                              data-testid={`btn-sell-power-${pid}`}
                            >
                              {t('journey.sellRefund', { refund: build.power_upgrades[pid] ? 30 : 20 })}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="prep-inset-ledger">
                <div className="j-col-head" style={{ marginBottom: 6 }}>
                  <span className="j-block-label">
                    {t('journey.relicCount', { current: equippedArtifacts.length, total: build.max_equipped_artifacts })}
                  </span>
                </div>
                {ownedArtifacts.length === 0 ? (
                  <div className="relic-empty-sockets">
                    <div className="relic-sockets-row" aria-hidden="true">
                      {Array.from({ length: build.max_equipped_artifacts }).map((_, i) => (
                        <span key={i} className="relic-empty-socket" />
                      ))}
                    </div>
                    <span className="jwb-desc">{t('journey.prep.relicLocations')}</span>
                  </div>
                ) : (
                  <div className="journey-artifact-list" data-testid="journey-artifact-inventory">
                    {ownedArtifacts.map((aid) => {
                      const art = artifactsMap[aid];
                      const isEq = equippedArtifacts.includes(aid);
                      const sellRefund = art ? Math.floor(art.price / 2) : 25;
                      return (
                        <div key={aid} className={`journey-artifact-row ${isEq ? 'equipped' : ''}`} data-testid={`owned-artifact-${aid}`}>
                          <ArtifactSigil artifactId={aid} size={22} />
                          <div className="jar-info">
                            <strong>{t(`content.artifact.${aid}.name`, {}, art?.name || aid)}</strong>
                            <span>{art && artifactSummary(t, session, aid, art.summary)}</span>
                          </div>
                          <div className="jar-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${isEq ? 'btn-arcane' : 'btn-secondary'}`}
                              disabled={busy || (!isEq && equippedArtifacts.length >= build.max_equipped_artifacts)}
                              onClick={() => handleToggleArtifact(aid)}
                              data-testid={`btn-toggle-artifact-${aid}`}
                            >
                              {isEq ? t('journey.equipped') : t('journey.equip')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => onSellArtifact(aid)}
                              data-testid={`btn-sell-artifact-${aid}`}
                            >
                              +{sellRefund}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {build.build_upgrades.length > 0 && (
              <div className="journey-build-upgs-strip">
                <span className="j-block-label">{t('journey.prep.buildUpgrades')}</span>
                <div className="jos-pills">
                  {build.build_upgrades.map((bid) => (
                    <span key={bid} className="badge-pill gold">
                      <UpgradeStarIcon size={11} />
                      <span>{t(`content.upgrade.${bid}.name`, {}, session.catalogs?.build_upgrades.find((b) => b.upgrade_id === bid)?.name || bid)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
