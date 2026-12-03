import React, { useState } from 'react';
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
  onDeclineChallenge,
}) => {
  const build = session.build!;
  const prep = session.prep!;
  const enemy = prep.enemy;
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [selectedWagerId, setSelectedWagerId] = useState<string | null>(null);

  const grimoire = build.grimoire_formation;
  const collection = build.power_collection;
  const vault = build.vault_powers;
  const ownedArtifacts = build.owned_artifacts;
  const equippedArtifacts = build.equipped_artifacts;
  const canSellPowers = collection.length > 6;

  const slotLabel = (idx: number) => {
    if (idx < 3) return `Fixo ${idx + 1}`;
    if (idx === 3) return 'Adaptável';
    return `Reserva ${idx - 3}`;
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
    const next = [...grimoire];
    const tmp = next[selectedSlot];
    next[selectedSlot] = next[idx];
    next[idx] = tmp;
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
  };

  const handleVaultSwap = (vaultPowerId: string) => {
    if (busy) return;
    const targetIdx = selectedSlot !== null ? selectedSlot : 4;
    const next = [...grimoire];
    next[targetIdx] = vaultPowerId;
    setSelectedSlot(null);
    onUpdateLoadout(next, undefined);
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
    if (!activeSpecs.length) return '0.0';
    return (activeSpecs.reduce((acc, s) => acc + (s?.base_cost ?? 0), 0) / activeSpecs.length).toFixed(1);
  })();

  const renderSlotButton = (pid: string, idx: number, showSummary = false) => {
    const spec = powersMap[pid];
    const isSel = selectedSlot === idx;
    const isSwapCandidate = selectedSlot !== null && selectedSlot !== idx;
    const upgName = spec?.upgrade_name;
    return (
      <button
        key={`${pid}-${idx}`}
        type="button"
        disabled={busy}
        className={`journey-slot-card cat-${spec?.category ?? 'manipulation'} ${isSel ? 'selected' : ''} ${
          isSwapCandidate ? 'swap-candidate' : ''
        } ${idx === 3 ? 'slot-adapt' : idx >= 4 ? 'slot-reserve' : 'slot-fixed'}`}
        onClick={() => handleGrimoireClick(idx)}
        title={spec?.rules_detail}
        data-testid={`grimoire-slot-${idx}`}
      >
        <div className="jsc-top">
          <span className="jsc-role">{slotLabel(idx)}</span>
          <span className="jsc-cost-chip tabular-nums" title="Custo de Arcana">
            <CrystalIcon size={11} filled />
            <span>{spec?.base_cost ?? 0}</span>
          </span>
        </div>
        <div className="jsc-main">
          <PowerSigil powerId={pid} size={32} />
          <div className="jsc-meta">
            <strong>
              {spec?.name || pid}
              {upgName && (
                <span className="power-upgrade-seal" title={`${upgName}: ${spec?.upgrade_summary}`}>
                  <UpgradeStarIcon size={10} />
                </span>
              )}
            </strong>
            <span className="jsc-sub">
              {showSummary && spec?.summary ? spec.summary : idx === 3 ? 'Troca entre mãos' : 'Fixo no duelo'}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="journey-stage-screen" data-testid="journey-prep-screen">
      <div className="sanctuary-chamber-shell prep-wartable-shell anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <div className="journey-prep-grid prep-v2-grid">
          {/* Left: Rival Bounty Dossier + Wax-Sealed Risk Contracts + Battle CTA */}
          <section className="prep-dossier-col anim-stagger-1">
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
                  <span className={`badge-pill ${enemy.is_boss ? 'purple' : 'gold'}`}>{prep.title}</span>
                  <h1 className="journey-title" style={{ fontSize: '1.32rem', marginTop: 4 }}>{enemy.name}</h1>
                  <div className="journey-subtitle" style={{ margin: 0 }}>{enemy.title}</div>
                </div>
              </div>

              <p className="jcc-desc">{enemy.flavor}</p>
              {prep.briefing && <p className="jcc-desc">{prep.briefing}</p>}
              <JourneyRivalSpecialty enemy={enemy} />
              {prep.encounter_condition && (
                <div className="journey-rival-specialty">
                  <p><strong>{prep.encounter_condition.name}</strong> · {prep.encounter_condition.summary}</p>
                </div>
              )}
            </div>

            <div className="prep-inset-ledger">
              <div className="j-block-label">
                Reconhecimento do Rival ({enemy.scouted_powers.length}/{enemy.grimoire_size} poderes visíveis)
              </div>
              <div className="jos-pills" style={{ marginTop: 6 }}>
                {enemy.scouted_powers.map((pid) => (
                  <span key={pid} className="enemy-power-tag">
                    <PowerSigil powerId={pid} size={16} />
                    <span>{powersMap[pid]?.name || pid}</span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, enemy.grimoire_size - enemy.scouted_powers.length) }).map((_, i) => (
                  <span key={`unk-${i}`} className="enemy-power-unknown" title="Poder desconhecido">?</span>
                ))}
              </div>
              {enemy.artifacts.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div className="j-block-label">Artefatos do Rival</div>
                  <div className="jos-pills" style={{ marginTop: 4 }}>
                    {enemy.artifacts.map((aid) => {
                      const art = artifactsMap[aid];
                      return (
                        <span key={aid} className="journey-relic-pill" title={art?.summary}>
                          <ArtifactSigil artifactId={aid} size={16} />
                          <span>{art?.name || aid}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="prep-inset-ledger prep-wagers-ledger">
              <div className="j-block-label">
                <WagerSealIcon size={14} />
                <span>Contratos de Risco Opcionais</span>
              </div>
              <div className="journey-wager-list">
                {prep.available_wagers.map((w) => {
                  const active = selectedWagerId === w.wager_id;
                  return (
                    <button
                      key={w.wager_id}
                      type="button"
                      disabled={busy || (!active && !w.affordable)}
                      className={`journey-wager-btn wager-slip-v2 ${active ? 'selected' : ''}`}
                      onClick={() => {
                        arcaneAudio.play(active ? 'ui_cancel' : 'wager_seal', { volume: 0.80 });
                        setSelectedWagerId(active ? null : w.wager_id);
                      }}
                      data-testid={`btn-wager-${w.wager_id}`}
                    >
                      <div className="jwb-top">
                        <strong>{w.name}</strong>
                        <span className="wager-payout-pill tabular-nums">
                          {w.stake} <FragmentShardIcon size={11} /> &rarr; +{w.payout_fragments}
                        </span>
                      </div>
                      <div className="jwb-desc">{w.description}</div>
                      {!w.affordable && !active && (
                        <div className="jwb-warn">Saldo insuficiente (precisa de {w.stake} Fragmentos)</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {(prep.is_optional_challenge || (prep.pending_rival_focus ?? 0) > 0 || prep.pending_bounty) && (
              <div className="prep-inset-ledger" style={{ display: 'grid', gap: 4 }}>
                {prep.is_optional_challenge && (
                  <div className="j-block-label">
                    Desafio Opcional: vencer concede +20 Fragmentos bônus; você pode contornar sem perder vida.
                  </div>
                )}
                {(prep.pending_rival_focus ?? 0) > 0 && (
                  <div className="jwb-warn">
                    Pressão ativa: rival inicia a Mão 1 com +{prep.pending_rival_focus} Foco Arcano.
                  </div>
                )}
                {prep.pending_bounty && (
                  <div className="mip-bounty-note">
                    Contrato de Evento ({prep.pending_bounty.source_event}): vitória rende +{prep.pending_bounty.win_fragments} Frag.
                    {prep.pending_bounty.loss_penalty > 0 ? ` · Derrota custa ${prep.pending_bounty.loss_penalty} Frag.` : ''}
                  </div>
                )}
              </div>
            )}

            <div className="prep-cta-stack">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={busy}
                onClick={() => onStartDuel(selectedWagerId)}
                data-testid="btn-journey-start-duel"
              >
                <SwordCrossIcon size={16} />
                <span>{selectedWagerId ? 'Firmar Contrato e Iniciar Duelo' : 'Iniciar Duelo (MD5)'}</span>
              </button>

              {prep.is_optional_challenge && onDeclineChallenge && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={onDeclineChallenge}
                  data-testid="btn-decline-challenge"
                >
                  <span>Contornar com Cautela (+1 Reconhecimento)</span>
                </button>
              )}
            </div>
          </section>

          {/* Right: Architectural 3+1+2 Grimoire Altar + Vault + Relic Sockets */}
          <section className="prep-altar-col anim-stagger-2">
            <div className="prep-altar-head">
              <div>
                <div className="journey-eyebrow">
                  <SparkIcon size={13} />
                  <span>Altar de Formação</span>
                </div>
                <h2 className="jcc-title" style={{ margin: '2px 0 0', fontSize: '1.18rem' }}>Grimório de Duelo (3+1+2)</h2>
              </div>
              <div className="prep-curve-pill tabular-nums" title="Custo médio de Arcana dos 4 poderes ativos na mesa">
                <CrystalIcon size={12} filled />
                <span>Custo médio ativo: <strong>{activeAvgCost}</strong></span>
              </div>
            </div>

            <div className={`prep-swap-guide ${selectedSlot !== null ? 'active' : ''}`}>
              {selectedSlot === null
                ? 'Clique em qualquer placa para trocar posições entre Fixos, Adaptável e Reservas.'
                : `Placa "${slotLabel(selectedSlot)}" selecionada — clique no destino para concluir a troca.`}
            </div>

            {/* Illuminated Split Altar: Active Combat 4 vs Reserve 2 */}
            <div className="grimoire-altar-split" data-testid="journey-grimoire-slots">
              <div className="grimoire-zone-active">
                <div className="grimoire-zone-label">
                  <span>Na Mesa de Combate (3 Fixos + 1 Adaptável)</span>
                  <span className="grimoire-zone-hint">4 placas equipadas no início da mão</span>
                </div>
                <div className="journey-grimoire-grid two-by-two-prep">
                  {grimoire.slice(0, 4).map((pid, idx) => renderSlotButton(pid, idx, false))}
                </div>
              </div>

              <div className="grimoire-zone-reserve">
                <div className="grimoire-zone-label">
                  <span>Banco de Reservas (2)</span>
                  <span className="grimoire-zone-hint">Troca gratuita com o espaço Adaptável entre mãos</span>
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
                    Coleção ({collection.length}/{build.collection_max_size} · {vault.length} em reserva)
                  </span>
                </div>
                {vault.length === 0 ? (
                  <div className="jwb-desc">Todos os 6 poderes da coleção estão alocados no altar acima.</div>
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
                            title={`Colocar no espaço ${selectedSlot !== null ? slotLabel(selectedSlot) : 'Reserva 1'}`}
                            data-testid={`btn-equip-vault-${pid}`}
                          >
                            <PowerSigil powerId={pid} size={16} />
                            <span>{spec?.name || pid}</span>
                          </button>
                          {canSellPowers && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => onSellPower(pid)}
                              data-testid={`btn-sell-power-${pid}`}
                            >
                              Vender (+{build.power_upgrades[pid] ? 30 : 20})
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
                    Relíquias Passivas ({equippedArtifacts.length}/{build.max_equipped_artifacts})
                  </span>
                </div>
                {ownedArtifacts.length === 0 ? (
                  <div className="relic-empty-sockets">
                    <div className="relic-sockets-row" aria-hidden="true">
                      {Array.from({ length: build.max_equipped_artifacts }).map((_, i) => (
                        <span key={i} className="relic-empty-socket" />
                      ))}
                    </div>
                    <span className="jwb-desc">Conquiste relíquias em Relicários, Eventos ou no Empório.</span>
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
                            <strong>{art?.name || aid}</strong>
                            <span>{art?.summary}</span>
                          </div>
                          <div className="jar-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${isEq ? 'btn-arcane' : 'btn-secondary'}`}
                              disabled={busy || (!isEq && equippedArtifacts.length >= build.max_equipped_artifacts)}
                              onClick={() => handleToggleArtifact(aid)}
                              data-testid={`btn-toggle-artifact-${aid}`}
                            >
                              {isEq ? 'Equipado' : 'Equipar'}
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
                <span className="j-block-label">Capacidades Permanentes:</span>
                <div className="jos-pills">
                  {build.build_upgrades.map((bid) => (
                    <span key={bid} className="badge-pill gold">
                      <UpgradeStarIcon size={11} />
                      <span>{session.catalogs?.build_upgrades.find((b) => b.upgrade_id === bid)?.name || bid}</span>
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
