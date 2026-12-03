import React, { useEffect, useState } from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import type { PowerCatalogItem, RunDTO } from '../types/game';
import { AlertIcon, ChevronsRightIcon, CrownIcon, CrystalIcon, RerollIcon } from './ArcaneIcons';
import { PowerCard } from './PowerCard';
import { PowerSigil } from './PowerSigil';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onReroll: () => void;
  onClaim: (powerId: string | null, replacePowerId?: string | null) => void;
}

const ROLE_META: Record<string, { label: string; cls: string }> = {
  synergy: { label: 'Sinergia', cls: 'synergy' },
  versatility: { label: 'Versatilidade', cls: 'versatility' },
  wildcard: { label: 'Imprevisível', cls: 'wildcard' },
};

const PHASE_LABELS: Record<string, string> = {
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

export const RewardScreen: React.FC<Props> = ({ run, powersMap, busy, onReroll, onClaim }) => {
  const [pendingReplaceNewPower, setPendingReplaceNewPower] = useState<string | null>(null);
  const grimoireFull = run.grimoire.length >= run.grimoire_max_size;

  useEffect(() => {
    if (!pendingReplaceNewPower) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingReplaceNewPower(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingReplaceNewPower]);

  const handleSelect = (powerId: string) => {
    if (busy) return;
    if (grimoireFull) {
      setPendingReplaceNewPower(powerId);
    } else {
      onClaim(powerId, null);
    }
  };

  return (
    <div className="stage-container anim-stage-enter" data-testid="reward-screen">
      <div className="stage-header">
        {run.last_match_summary && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            {run.last_match_summary.player_won && (
              <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />
            )}
            <span className={`badge-pill ${run.last_match_summary.player_won ? 'amber' : 'crimson'}`}>
              {run.last_match_summary.player_won ? <CrownIcon size={16} /> : <AlertIcon size={14} />}
              <span className="tabular-nums">
                {run.last_match_summary.player_won
                  ? `Vitória contra ${run.last_match_summary.enemy_name} (${run.last_match_summary.scores[0]}–${run.last_match_summary.scores[1]})`
                  : `Derrota contra ${run.last_match_summary.enemy_name} (-1 Vida · Restam ${run.lives})`}
              </span>
            </span>
            {run.last_match_summary.player_won && (
              <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />
            )}
          </div>
        )}
        <h1>Espólio do Grimório</h1>
        <p>
          Reivindique 1 relíquia arcana para fortalecer seu grimório ({run.grimoire.length}/{run.grimoire_max_size})
          {grimoireFull ? ' — grimório cheio: selecionar abrirá troca segura.' : '.'}
        </p>
      </div>

      <div className="reward-pedestal-grid">
        {run.current_offer.map((opt) => {
          const spec = powersMap[opt.power_id];
          if (!spec) return null;
          const rm = ROLE_META[opt.slot_role] || { label: opt.slot_role, cls: 'synergy' };
          return (
            <div key={opt.power_id} className="reward-relic-wrap">
              <div className="reward-role-banner">
                <span className={`role-badge ${rm.cls}`}>{rm.label}</span>
              </div>
              <button
                type="button"
                className={`power-card interactive draft-tome-card cat-${spec.category}`}
                style={{ flex: 1 }}
                disabled={busy}
                onClick={() => handleSelect(opt.power_id)}
                data-testid={`reward-option-${opt.power_id}`}
              >
                <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end' }}>
                  <span className="cost-crystal" title="Custo de Arcana">
                    <CrystalIcon size={14} filled />
                    <span className="tabular-nums">{spec.base_cost}</span>
                  </span>
                </div>

                <div className="tome-medallion-halo" aria-hidden="true">
                  <PowerSigil powerId={spec.id} size={48} className="draft-tome-medallion" />
                </div>

                <div className="power-name" style={{ fontSize: '1.16rem' }}>
                  {spec.name}
                </div>

                <div className="power-meta-row" style={{ justifyContent: 'center' }}>
                  {spec.valid_phases.map((ph) => (
                    <span key={ph} className="phase-chip">
                      {PHASE_LABELS[ph] || ph}
                    </span>
                  ))}
                  {spec.grants_focus && <span className="focus-chip">+1 Foco</span>}
                  {spec.is_reactive && <span className="focus-chip reactive">Reação</span>}
                </div>

                <p className="power-summary" style={{ fontSize: '0.82rem', textAlign: 'center' }}>
                  {spec.summary}
                </p>

                <div className="power-extra-note" style={{ width: '100%', textAlign: 'center', marginTop: 'auto' }}>
                  {opt.reason}
                </div>

                <div
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    color: 'var(--gold-spec)',
                    marginTop: 4,
                  }}
                >
                  {grimoireFull ? 'Substituir no Grimório →' : 'Reivindicar Poder →'}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginTop: 24, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-arcane"
          disabled={busy || run.rerolls_remaining <= 0}
          onClick={onReroll}
          data-testid="btn-reroll-reward"
        >
          <RerollIcon size={16} />
          <span className="tabular-nums">Rerolar Oferta ({run.rerolls_remaining} restantes)</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => onClaim(null, null)}
          data-testid="btn-skip-reward"
        >
          <span>Recusar Recompensa e Avançar</span>
          <ChevronsRightIcon size={16} />
        </button>
      </div>

      {pendingReplaceNewPower && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingReplaceNewPower(null)}
          data-testid="modal-replace-grimoire"
        >
          <div className="modal-card anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <h2>Grimório Cheio ({run.grimoire_max_size}/{run.grimoire_max_size})</h2>
            <p style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.9rem' }}>
              Escolha qual poder existente será substituído por{' '}
              <strong style={{ color: 'var(--gold-bright)' }}>
                {powersMap[pendingReplaceNewPower]?.name}
              </strong>
              , ou cancele para preservar seu grimório atual.
            </p>
            <div className="cards-grid-3" style={{ marginBottom: 16 }}>
              {run.grimoire.map((existingId) => {
                const spec = powersMap[existingId];
                if (!spec) return null;
                return (
                  <PowerCard
                    key={existingId}
                    power={spec}
                    interactive={!busy}
                    extraNote="Clique para substituir este poder"
                    onClick={() => {
                      if (busy) return;
                      const nextPid = pendingReplaceNewPower;
                      setPendingReplaceNewPower(null);
                      onClaim(nextPid, existingId);
                    }}
                    testId={`replace-existing-${existingId}`}
                  />
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setPendingReplaceNewPower(null)}
            >
              Cancelar Substituição
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
