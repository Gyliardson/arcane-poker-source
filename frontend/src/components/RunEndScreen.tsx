import React from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import { useI18n } from '../i18n';
import { powerName } from '../i18n/gameText';
import type { BootstrapDTO, PowerCatalogItem, RunDTO } from '../types/game';
import { AlertIcon, CrownIcon, SparkIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

interface Props {
  run: RunDTO;
  bootstrap: BootstrapDTO;
  powersMap: Record<string, PowerCatalogItem>;
  onNewRun: () => void;
  onMainMenu: () => void;
}

export const RunEndScreen: React.FC<Props> = ({
  run,
  bootstrap,
  powersMap,
  onNewRun,
  onMainMenu,
}) => {
  const { t, formatNumber } = useI18n();
  const victory = run.stage === 'victory';
  const unlockMap = Object.fromEntries(bootstrap.unlocks.map((u) => [u.id, u]));
  const duration = Math.round(run.telemetry.total_duration_sec);
  const decisionTime = formatNumber(run.telemetry.avg_decision_sec, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="stage-container anim-stage-enter" data-testid="run-end-screen">
      <div className="pixel-panel" style={{ maxWidth: 800, margin: '0 auto', textAlign: 'center', padding: '18px 24px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>
          {victory && <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 58,
              height: 58,
              background: 'rgba(10, 14, 26, 0.9)',
              border: `2px solid ${victory ? 'var(--gold-bright)' : '#fb7185'}`,
              borderRadius: 4,
              color: victory ? 'var(--gold-spec)' : '#fda4af',
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
            }}
          >
            {victory ? <CrownIcon size={24} /> : <AlertIcon size={24} />}
          </div>
          {victory && <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="scoreboard-laurel" />}
        </div>

        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.73rem',
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: victory ? 'var(--gold-primary)' : '#fb7185',
            marginBottom: 4,
          }}
        >
          {t('classic.finalSeed', { seed: String(run.run_seed) })}
        </div>

        <h1
          style={{
            fontFamily: 'var(--font-display)',
            color: victory ? 'var(--gold-spec)' : '#fecdd3',
            margin: '0 0 8px',
            fontSize: 'clamp(1.5rem, 2.8vw, 2.05rem)',
          }}
          data-testid="run-end-title"
        >
          {t(victory ? 'classic.victoryTitle' : 'classic.defeatTitle')}
        </h1>
        <p style={{ fontFamily: 'var(--font-serif)', color: 'var(--text-soft)', marginTop: 0, fontSize: '1.05rem' }}>
          {victory
            ? t('classic.victoryDescription')
            : t('classic.defeatDescription', { act: run.current_act, encounter: run.encounter_number })}
        </p>

        <div className="menu-stats-strip tabular-nums" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 128px), 1fr))', marginBottom: 20 }}>
          <div className="stat-tile">
            <div className="val">{formatNumber(run.encounters_won)}</div>
            <div className="lbl">{t('classic.duelsWon')}</div>
          </div>
          <div className="stat-tile">
            <div className="val">{formatNumber(run.encounters_lost)}</div>
            <div className="lbl">{t('classic.duelsLost')}</div>
          </div>
          <div className="stat-tile">
            <div className="val">{t('classic.duration', { minutes: Math.floor(duration / 60), seconds: duration % 60 })}</div>
            <div className="lbl">{t('classic.elapsedTime')}</div>
          </div>
          <div className="stat-tile">
            <div className="val">{t('classic.decisionTime', { seconds: decisionTime })}</div>
            <div className="lbl">{t('classic.averageDecision')}</div>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: '0.73rem', color: 'var(--gold-primary)', fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 10 }}>
            {t('classic.finalGrimoire', { count: run.grimoire.length })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 9, flexWrap: 'wrap' }}>
            {run.grimoire.map((pid) => (
              <span key={pid} className="enemy-power-tag" style={{ padding: '4px 10px', fontSize: '0.8rem' }}>
                <PowerSigil powerId={pid} size={16} />
                <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, color: 'var(--text-main)' }}>
                  {powersMap[pid] ? powerName(t, powersMap[pid]) : t(`content.power.${pid}.name`, {}, t('game.unknownPower'))}
                </span>
              </span>
            ))}
          </div>
        </div>

        {run.newly_unlocked_ids.length > 0 && (
          <div
            className="pixel-panel-inset"
            style={{
              background: 'rgba(14, 58, 43, 0.42)',
              borderColor: 'var(--cat-protection)',
              padding: '12px 16px',
              marginBottom: 20,
              textAlign: 'left',
            }}
          >
            <strong style={{ color: '#9af4cc', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-display)', fontSize: '0.84rem' }}>
              <SparkIcon size={14} />
              <span>{t('classic.newUnlocks')}</span>
            </strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
              {run.newly_unlocked_ids.map((uid) => (
                <li key={uid} style={{ marginBottom: 4, fontSize: '0.86rem', color: 'var(--text-soft)' }}>
                  <strong style={{ color: 'var(--gold-spec)' }}>{t(`content.unlock.${uid}.name`, {}, unlockMap[uid]?.name ?? t('classic.unknownUnlock'))}</strong>
                  <div>{t(`content.unlock.${uid}.description`, {}, unlockMap[uid]?.description ?? '')}</div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-lg" onClick={onNewRun} data-testid="btn-play-again">
            <SparkIcon size={15} />
            <span>{t('classic.playAgain')}</span>
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onMainMenu} data-testid="btn-return-menu">
            {t('app.backToMenu')}
          </button>
        </div>
      </div>
    </div>
  );
};
