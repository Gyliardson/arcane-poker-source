import React, { useEffect, useState } from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import { useI18n } from '../i18n';
import { classicEnemyName } from '../i18n/classicText';
import { phaseName, powerCopy, powerName } from '../i18n/gameText';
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

const rewardRoles = ['synergy', 'versatility', 'wildcard'];

export const RewardScreen: React.FC<Props> = ({ run, powersMap, busy, onReroll, onClaim }) => {
  const { t, formatNumber } = useI18n();
  const [pendingReplaceNewPower, setPendingReplaceNewPower] = useState<string | null>(null);
  const grimoireFull = run.grimoire.length >= run.grimoire_max_size;
  const summary = run.last_match_summary;
  const rival = summary ? classicEnemyName(t, summary.enemy_id, summary.enemy_name) : '';
  const replacement = pendingReplaceNewPower ? powersMap[pendingReplaceNewPower] : undefined;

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
        {summary && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            {summary.player_won && (
              <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />
            )}
            <span className={`badge-pill ${summary.player_won ? 'amber' : 'crimson'}`}>
              {summary.player_won ? <CrownIcon size={16} /> : <AlertIcon size={14} />}
              <span className="tabular-nums">
                {summary.player_won
                  ? t('classic.rewardWin', { rival, player: summary.scores[0], opponent: summary.scores[1] })
                  : t('classic.rewardLoss', { rival, count: run.lives })}
              </span>
            </span>
            {summary.player_won && (
              <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />
            )}
          </div>
        )}
        <h1>{t('classic.duelReward')}</h1>
        <p>
          {grimoireFull ? t('classic.rewardFull') : t('classic.rewardHelp', { count: run.grimoire.length, capacity: run.grimoire_max_size })}
        </p>
      </div>

      <div className="reward-pedestal-grid">
        {run.current_offer.map((opt) => {
          const spec = powersMap[opt.power_id];
          if (!spec) return null;
          const role = rewardRoles.includes(opt.slot_role) ? opt.slot_role : 'synergy';
          return (
            <div key={opt.power_id} className="reward-relic-wrap">
              <div className="reward-role-banner">
                <span className={`role-badge ${role}`}>{t(`classic.reward.role.${role}`)}</span>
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
                  <span className="cost-crystal" title={t('game.arcanaCost')}>
                    <CrystalIcon size={14} filled />
                    <span className="tabular-nums">{formatNumber(spec.base_cost)}</span>
                  </span>
                </div>

                <div className="tome-medallion-halo" aria-hidden="true">
                  <PowerSigil powerId={spec.id} size={48} className="draft-tome-medallion" />
                </div>

                <div className="power-name" style={{ fontSize: '1.16rem' }}>
                  {powerName(t, spec)}
                </div>

                <div className="power-meta-row" style={{ justifyContent: 'center' }}>
                  {spec.valid_phases.map((ph) => (
                    <span key={ph} className="phase-chip">
                      {phaseName(t, ph)}
                    </span>
                  ))}
                  {spec.grants_focus && <span className="focus-chip">{t('classic.focusGain')}</span>}
                  {spec.is_reactive && <span className="focus-chip reactive">{t('game.reaction')}</span>}
                </div>

                <p className="power-summary" style={{ fontSize: '0.82rem', textAlign: 'center' }}>
                  {powerCopy(t, spec, 'summary')}
                </p>

                <div className="power-extra-note" style={{ width: '100%', textAlign: 'center', marginTop: 'auto' }}>
                  {t(opt.reason_key ?? `classic.reward.reason.${role}`, { school: t(`game.school.${spec.category}`) }, opt.reason)}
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
                  {grimoireFull ? t('classic.replacePower') : t('classic.choosePower')} <span aria-hidden="true">&rarr;</span>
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
          <span className="tabular-nums">{t('classic.refreshReward', { count: run.rerolls_remaining })}</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => onClaim(null, null)}
          data-testid="btn-skip-reward"
        >
          <span>{t('classic.skipReward')}</span>
          <ChevronsRightIcon size={16} />
        </button>
      </div>

      {pendingReplaceNewPower && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingReplaceNewPower(null)}
          data-testid="modal-replace-grimoire"
        >
          <div className="modal-card anim-modal-enter" role="dialog" aria-labelledby="classic-reward-replace-title" aria-describedby="classic-reward-replace-help" onClick={(e) => e.stopPropagation()}>
            <h2 id="classic-reward-replace-title">{t('classic.replaceHeading')}</h2>
            <p id="classic-reward-replace-help" style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.9rem' }}>
              {t('classic.replaceHelp', { spell: replacement ? powerName(t, replacement) : t('game.unknownPower') })}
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
                    extraNote={t('classic.replacePower')}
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
              {t('classic.cancelReplace')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
