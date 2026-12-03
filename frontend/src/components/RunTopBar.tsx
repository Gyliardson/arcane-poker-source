import React from 'react';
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
  const actRoman = ROMAN_ACTS[run.current_act] || String(run.current_act);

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

        <div className="topbar-act-plaque tabular-nums" title={`Ato ${actRoman} de 3`}>
          <span className="topbar-act-main">Ato {actRoman}</span>
          <span className="topbar-act-sub">({run.current_act}/3)</span>
        </div>

        <span className="topbar-meta-chip seed tabular-nums">Seed #{run.run_seed}</span>
      </div>

      <nav className="run-track" aria-label="Progressão da Run">
        {run.encounters_overview.map((enc, idx) => (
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
              title={`Encontro ${enc.encounter_number} (Ato ${ROMAN_ACTS[enc.act] || enc.act}): ${enc.name}`}
              aria-current={enc.current ? 'step' : undefined}
            >
              {enc.is_boss ? <BossSkullIcon size={22} /> : <span className="track-diamond" />}
            </div>
          </div>
        ))}
      </nav>

      <div className="topbar-right">
        <div
          className="lives-capsule"
          title={`Vidas restantes: ${run.lives}/${run.max_lives}`}
          aria-label={`Vidas restantes: ${run.lives} de ${run.max_lives}`}
          data-testid="run-lives"
        >
          {Array.from({ length: run.max_lives }).map((_, i) => (
            <HeartIcon key={i} filled={i < run.lives} />
          ))}
        </div>

        <span className="topbar-meta-chip tabular-nums" title="Rerolls disponíveis na run">
          <RerollIcon size={16} />
          <span>Rerolls {run.rerolls_remaining}</span>
        </span>

        <button
          type="button"
          className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
          onClick={onToggleMute}
          title={muted ? 'Reativar áudio do jogo' : 'Silenciar áudio do jogo'}
          aria-label={muted ? 'Reativar áudio' : 'Silenciar áudio'}
          aria-pressed={muted}
          data-testid="btn-toggle-mute"
        >
          {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenCodex}>
          <CodexIcon size={16} />
          <span>Códice</span>
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenSettings}>
          <SettingsIcon size={16} />
          <span>Opções</span>
        </button>

        <button
          type="button"
          className="topbar-btn topbar-btn-icon"
          onClick={onBackToMenu}
          title="Voltar ao Menu Principal"
          aria-label="Menu Principal"
        >
          <MenuIcon size={15} />
        </button>
      </div>
    </header>
  );
};
