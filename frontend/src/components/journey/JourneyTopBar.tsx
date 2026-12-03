import React from 'react';
import type { ActMapDTO, JourneyMode, JourneyNodeDTO } from '../../types/game';
import {
  BrandCrestIcon,
  FragmentShardIcon,
  HeartIcon,
  MenuIcon,
  RerollIcon,
  SettingsIcon,
  VolumeMuteIcon,
  VolumeOnIcon,
} from '../ArcaneIcons';

interface Props {
  mode: JourneyMode;
  stage: string | null;
  lives: number;
  maxLives: number;
  fragments: number;
  freeRerolls: number;
  equippedArtifactsCount: number;
  maxEquippedArtifacts: number;
  actMap?: ActMapDTO | null;
  nodes: JourneyNodeDTO[];
  muted: boolean;
  busy: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onAbandon: () => void;
  onBackToMenu: () => void;
}

export const JourneyTopBar: React.FC<Props> = ({
  mode,
  lives,
  maxLives,
  fragments,
  freeRerolls,
  equippedArtifactsCount,
  maxEquippedArtifacts,
  actMap,
  muted,
  busy,
  onToggleMute,
  onOpenSettings,
  onAbandon,
  onBackToMenu,
}) => {
  const isChronicle = mode === 'chronicle';
  const layerLabel = actMap
    ? `Camada ${Math.max(1, (actMap.current_layer ?? -1) + 1)}/${actMap.total_layers}`
    : '';

  return (
    <header className="run-topbar journey-topbar" data-testid="journey-topbar">
      <div className="topbar-left">
        <div className="topbar-logo">
          <BrandCrestIcon size={32} className="topbar-crest-img" />
          <div className="topbar-title-stack">
            <span>ARCANE</span>
            <span>{isChronicle ? 'CRÔNICA' : 'EXPEDIÇÃO'}</span>
          </div>
        </div>

        {actMap && (
          <span
            className={`journey-domain-plaque theme-${actMap.domain_theme}`}
            title={`${actMap.domain_name} — ${actMap.domain_subtitle}`}
            data-testid="journey-domain-plaque"
          >
            {isChronicle || actMap.domain_name.startsWith('Crônica')
              ? actMap.domain_name
              : `Ato ${actMap.act_roman} · ${actMap.domain_name}`}
          </span>
        )}

        <div className="journey-lives-pill tabular-nums" title={`Vitalidade: ${lives}/${maxLives}`} data-testid="journey-lives">
          {Array.from({ length: maxLives }).map((_, i) => (
            <HeartIcon key={i} size={14} filled={i < lives} />
          ))}
          <span>{lives}/{maxLives}</span>
        </div>

        <div
          className="journey-fragments-pill tabular-nums"
          title="Fragmentos Arcanos: moeda exclusiva da jornada (distinta da Arcana dos duelos)"
          data-testid="journey-fragments"
        >
          <FragmentShardIcon size={14} />
          <strong>{fragments}</strong>
          <span>Frag.</span>
        </div>

        {freeRerolls > 0 && (
          <div className="topbar-meta-chip tabular-nums" title="Rerolls gratuitos disponíveis" data-testid="journey-free-rerolls">
            <RerollIcon size={13} />
            <span>{freeRerolls} grátis</span>
          </div>
        )}

        <div className="topbar-meta-chip tabular-nums" title="Artefatos Passivos equipados">
          <span>Relíquias {equippedArtifactsCount}/{maxEquippedArtifacts}</span>
        </div>

        {layerLabel && (
          <div className="topbar-meta-chip tabular-nums" data-testid="journey-layer-chip">
            <span>{layerLabel}</span>
          </div>
        )}
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
          onClick={onToggleMute}
          aria-label={muted ? 'Reativar áudio' : 'Silenciar áudio'}
          aria-pressed={muted}
        >
          {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenSettings}>
          <SettingsIcon size={15} />
          <span>Opções</span>
        </button>

        <button
          type="button"
          className="topbar-btn"
          disabled={busy}
          onClick={onAbandon}
          title="Reiniciar esta jornada com nova formação"
          data-testid="btn-journey-abandon"
        >
          <span>Reiniciar</span>
        </button>

        <button
          type="button"
          className="topbar-btn topbar-btn-icon"
          onClick={onBackToMenu}
          title="Voltar ao Menu Principal"
          aria-label="Menu Principal"
          data-testid="btn-journey-menu"
        >
          <MenuIcon size={15} />
        </button>
      </div>
    </header>
  );
};
