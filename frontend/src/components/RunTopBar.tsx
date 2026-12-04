import React from 'react';
import { useI18n } from '../i18n';
import { classicEnemyName } from '../i18n/classicText';
import type { RunDTO } from '../types/game';
import {
  BossSkullIcon,
  BrandCrestIcon,
  CodexIcon,
  HeartIcon,
  MenuIcon,
  RerollIcon,
  SettingsIcon,
  VolumeMuteIcon,
  VolumeOnIcon,
} from './ArcaneIcons';

interface Props {
  run: RunDTO;
  muted: boolean;
  onToggleMute: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onBackToMenu: () => void;
}

const ROMAN_ACTS = ['', 'I', 'II', 'III'];

export const RunTopBar: React.FC<Props> = ({
  run,
  muted,
  onToggleMute,
  onOpenCodex,
  onOpenSettings,
  onBackToMenu,
}) => {
  const { t } = useI18n();
  const actRoman = ROMAN_ACTS[run.current_act] || String(run.current_act);
  const audioAction = t(muted ? 'duel.unmute' : 'duel.mute');

  return (
    <header className="run-topbar" data-testid="run-topbar">
      <div className="topbar-left">
        <div className="topbar-logo">
          <BrandCrestIcon size={32} className="topbar-crest-img" />
          <div className="topbar-title-stack">
            <span>ARCANE</span>
            <span>POKER</span>
          </div>
        </div>

        <div className="topbar-act-plaque tabular-nums" title={t('classic.actProgress', { act: run.current_act })}>
          <span className="topbar-act-main">{t('classic.act', { act: actRoman })}</span>
          <span className="topbar-act-sub">{t('classic.actFraction', { act: run.current_act })}</span>
        </div>

        <span className="topbar-meta-chip seed tabular-nums">{t('classic.seed', { seed: String(run.run_seed) })}</span>
      </div>

      <nav className="run-track" aria-label={t('classic.campaignProgress')}>
        {run.encounters_overview.map((enc, idx) => {
          const label = t('classic.encounterLabel', {
            encounter: enc.encounter_number,
            act: ROMAN_ACTS[enc.act] || String(enc.act),
            rival: classicEnemyName(t, enc.enemy_id, enc.name),
          });
          return (
            <div key={enc.index} className="track-step">
              {idx > 0 && <span className={`track-line ${enc.completed || enc.current ? 'done' : ''}`} />}
              <div
                className={[
                  'track-node',
                  enc.completed ? 'done' : '',
                  enc.current ? 'current' : '',
                  enc.is_boss ? 'boss' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={label}
                role="img"
                aria-label={label}
                aria-current={enc.current ? 'step' : undefined}
              >
                {enc.is_boss ? <BossSkullIcon size={22} /> : <span className="track-diamond" />}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="topbar-right">
        <div
          className="lives-capsule"
          role="img"
          title={t('classic.livesRemaining', { lives: run.lives, max: run.max_lives })}
          aria-label={t('classic.livesRemaining', { lives: run.lives, max: run.max_lives })}
          data-testid="run-lives"
        >
          {Array.from({ length: run.max_lives }).map((_, i) => (
            <HeartIcon key={i} filled={i < run.lives} />
          ))}
        </div>

        <span className="topbar-meta-chip tabular-nums">
          <RerollIcon size={16} />
          <span>{t('classic.rerollsRemaining', { count: run.rerolls_remaining })}</span>
        </span>

        <button
          type="button"
          className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
          onClick={onToggleMute}
          title={audioAction}
          aria-label={audioAction}
          aria-pressed={muted}
          data-testid="btn-toggle-mute"
        >
          {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenCodex}>
          <CodexIcon size={16} />
          <span>{t('classic.codex')}</span>
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenSettings}>
          <SettingsIcon size={16} />
          <span>{t('duel.options')}</span>
        </button>

        <button
          type="button"
          className="topbar-btn topbar-btn-icon"
          onClick={onBackToMenu}
          title={t('app.backToMenu')}
          aria-label={t('app.backToMenu')}
        >
          <MenuIcon size={15} />
        </button>
      </div>
    </header>
  );
};
