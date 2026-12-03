import React from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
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
  const victory = run.stage === 'victory';
  const unlockMap = Object.fromEntries(bootstrap.unlocks.map((u) => [u.id, u]));

  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.round(s % 60);
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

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
          Crônica Encerrada &middot; Seed #{run.run_seed}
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
          {victory ? 'Run Concluída — Soberano da Mesa' : 'Fim da Run — Vidas Esgotadas'}
        </h1>
        <p style={{ fontFamily: 'var(--font-serif)', color: 'var(--text-soft)', marginTop: 0, fontSize: '1.05rem' }}>
          {victory
            ? 'Você derrotou o Chefe Final e inscreveu seu nome nos arquivos do Arcane Poker.'
            : `Você chegou ao Ato ${run.current_act} (Encontro ${run.encounter_number}). Cada run revela novas sinergias arcanas.`}
        </p>

        <div className="menu-stats-strip tabular-nums" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginBottom: 20 }}>
          <div className="stat-tile">
            <div className="val">{run.encounters_won}</div>
            <div className="lbl">Duelos Vencidos</div>
          </div>
          <div className="stat-tile">
            <div className="val">{run.encounters_lost}</div>
            <div className="lbl">Derrotas</div>
          </div>
          <div className="stat-tile">
            <div className="val">{formatSec(run.telemetry.total_duration_sec)}</div>
            <div className="lbl">Duração Real</div>
          </div>
          <div className="stat-tile">
            <div className="val">{run.telemetry.avg_decision_sec.toFixed(1)}s</div>
            <div className="lbl">Média/Decisão</div>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: '0.73rem', color: 'var(--gold-primary)', fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 10 }}>
            Grimório Final ({run.grimoire.length})
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 9, flexWrap: 'wrap' }}>
            {run.grimoire.map((pid) => (
              <span key={pid} className="enemy-power-tag" style={{ padding: '4px 10px', fontSize: '0.8rem' }}>
                <PowerSigil powerId={pid} size={16} />
                <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, color: 'var(--text-main)' }}>
                  {powersMap[pid]?.name || pid}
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
              <span>Novos Desbloqueios Permanentes</span>
            </strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
              {run.newly_unlocked_ids.map((uid) => (
                <li key={uid} style={{ marginBottom: 4, fontSize: '0.86rem', color: 'var(--text-soft)' }}>
                  <strong style={{ color: 'var(--gold-spec)' }}>{unlockMap[uid]?.name || uid}</strong> &mdash;{' '}
                  {unlockMap[uid]?.description}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-lg" onClick={onNewRun} data-testid="btn-play-again">
            <SparkIcon size={15} />
            <span>Iniciar Nova Run</span>
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onMainMenu} data-testid="btn-return-menu">
            Menu Principal
          </button>
        </div>
      </div>
    </div>
  );
};
