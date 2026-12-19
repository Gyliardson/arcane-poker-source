import React from 'react';
import { useI18n } from '../../i18n';
import { domainName, domainText } from './journeyContent';
import type { ActMapDTO, JourneyMode, JourneyNodeDTO } from '../../types/game';
import {
  BrandCrestIcon,
  CodexIcon,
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
  onOpenCodex?: () => void;
  onOpenPractice?: () => void;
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
  onOpenCodex,
  onOpenPractice,
  onAbandon,
  onBackToMenu,
}) => {
  const { t, formatNumber } = useI18n();
  const isChronicle = mode === 'chronicle';
  const localizedDomain = actMap ? domainName(t, actMap) : '';
  const layerLabel = actMap
    ? t('journey.layer', { current: Math.max(1, (actMap.current_layer ?? -1) + 1), total: actMap.total_layers })
    : '';

  return (
    <header className="run-topbar journey-topbar" data-testid="journey-topbar">
      <div className="topbar-left">
        <div className="topbar-logo">
          <BrandCrestIcon size={32} className="topbar-crest-img" />
          <div className="topbar-title-stack">
            <span>ARCANE</span>
            <span>{t(isChronicle ? 'journey.mode.chronicle' : 'journey.mode.expedition')}</span>
          </div>
        </div>

        {actMap && (
          <span
            className={`journey-domain-plaque theme-${actMap.domain_theme}`}
            title={t('journey.domainTooltip', { domain: localizedDomain, subtitle: domainText(t, actMap, 'subtitle') })}
            data-testid="journey-domain-plaque"
          >
            {isChronicle ? localizedDomain : t('journey.domainAct', { act: actMap.act_roman, domain: localizedDomain })}
          </span>
        )}

        <div className="journey-lives-pill tabular-nums" role="img" aria-label={t('journey.vitalityTooltip', { current: lives, total: maxLives })} title={t('journey.vitalityTooltip', { current: lives, total: maxLives })} data-testid="journey-lives">
          {Array.from({ length: maxLives }).map((_, i) => (
            <HeartIcon key={i} size={14} filled={i < lives} />
          ))}
          <span>{lives}/{maxLives}</span>
        </div>

        <div
          className="journey-fragments-pill tabular-nums"
          title={t('journey.fragmentHelp')}
          data-testid="journey-fragments"
        >
          <FragmentShardIcon size={14} />
          <strong>{formatNumber(fragments)}</strong>
          <span>{t('journey.shardsShort')}</span>
        </div>

        {freeRerolls > 0 && (
          <div className="topbar-meta-chip tabular-nums" title={t('journey.freeRollsHelp')} data-testid="journey-free-rerolls">
            <RerollIcon size={13} />
            <span>{t('journey.freeRolls', { count: freeRerolls })}</span>
          </div>
        )}

        <div className="topbar-meta-chip tabular-nums" title={t('journey.relicHelp')}>
          <span>{t('journey.relicCount', { current: equippedArtifactsCount, total: maxEquippedArtifacts })}</span>
        </div>

        {layerLabel && (
          <div className="topbar-meta-chip tabular-nums" data-testid="journey-layer-chip">
            <span>{layerLabel}</span>
          </div>
        )}
      </div>

      <div className="topbar-right">
        {onOpenPractice && <button type="button" className="topbar-btn" disabled={busy} onClick={onOpenPractice}>
          {t('onboarding.title')}
        </button>}
        {onOpenCodex && <button type="button" className="topbar-btn topbar-btn-icon" onClick={onOpenCodex}
          aria-label={t('onboarding.openCodex')} aria-haspopup="dialog">
          <CodexIcon size={15} />
        </button>}
        <button
          type="button"
          className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
          onClick={onToggleMute}
          aria-label={t(muted ? 'journey.audioOn' : 'journey.audioOff')}
          aria-pressed={muted}
        >
          {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
        </button>

        <button type="button" className="topbar-btn" onClick={onOpenSettings}>
          <SettingsIcon size={15} />
          <span>{t('journey.options')}</span>
        </button>

        <button
          type="button"
          className="topbar-btn"
          disabled={busy}
          onClick={onAbandon}
          title={t('journey.restartTooltip')}
          data-testid="btn-journey-abandon"
        >
          <span>{t('journey.restart')}</span>
        </button>

        <button
          type="button"
          className="topbar-btn topbar-btn-icon"
          onClick={onBackToMenu}
          title={t('journey.returnToMenu')}
          aria-label={t('journey.menu')}
          data-testid="btn-journey-menu"
        >
          <MenuIcon size={15} />
        </button>
      </div>
    </header>
  );
};
