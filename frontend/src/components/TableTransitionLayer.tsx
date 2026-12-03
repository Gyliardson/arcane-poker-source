import React from 'react';
import type { TransitionDirectionProfile } from '../config/pacingConfig';
import type { Phase } from '../types/game';
import { AlertIcon, ShieldIcon, SparkIcon } from './ArcaneIcons';

export type LightingFocusMode = 'neutral' | 'opp' | 'me' | 'board' | 'reaction';

export interface PhaseCeremonyState {
  phase: Phase;
  title: string;
  subtitle?: string;
  key: number;
  exiting?: boolean;
}

export interface PriorityBannerState {
  kind: 'opp' | 'me' | 'opp_chain' | 'reaction';
  title: string;
  subtitle?: string;
  key: number;
  exiting?: boolean;
}

interface Props {
  direction: TransitionDirectionProfile;
  lightingMode: LightingFocusMode;
  tablePhase: Phase;
  isExhaling: boolean;
  phaseCeremony: PhaseCeremonyState | null;
  priorityBanner: PriorityBannerState | null;
  enemyName: string;
  reducedMotion: boolean;
}

interface HorizonProps {
  direction: TransitionDirectionProfile;
  lightingMode: LightingFocusMode;
  tablePhase: Phase;
  isExhaling: boolean;
  priorityBanner: PriorityBannerState | null;
  enemyName: string;
  reducedMotion: boolean;
  /** Non-verbal pulse key when the same opponent chains a consecutive action cleanly. */
  oppChainPulseKey?: number;
  /** Stable fallback priority owner so the rail never flashes internal jargon like "Mesa". */
  fallbackOwner?: 'me' | 'opp' | 'reaction' | 'board';
}

/**
 * Canonical Single Source of Truth for Current Turn Priority (v0.5.3).
 *
 * Anchored directly on the horizontal brass divider seam between the community felt
 * and the player's zone. Renders consistently across Normal, Fast, and Reduced Motion
 * (statically without CSS motion when reducedMotion is active) so no secondary competing
 * priority badges ("AGINDO", "Ação atual", duplicate "Sua Vez") are ever required.
 */
export const PriorityHorizonRail: React.FC<HorizonProps> = ({
  direction,
  lightingMode,
  tablePhase,
  isExhaling,
  priorityBanner,
  enemyName,
  reducedMotion,
  oppChainPulseKey = 0,
  fallbackOwner = 'me',
}) => {
  if (!direction.useTransitionPipeline || !direction.useSpotlightStaging) {
    return null;
  }

  const effectiveOwner =
    priorityBanner?.kind === 'reaction' || lightingMode === 'reaction'
      ? 'reaction'
      : priorityBanner?.kind === 'opp' || priorityBanner?.kind === 'opp_chain' || lightingMode === 'opp'
      ? 'opp'
      : priorityBanner?.kind === 'me' || lightingMode === 'me'
      ? 'me'
      : lightingMode === 'board'
      ? 'board'
      : fallbackOwner;

  const compassPosClass =
    effectiveOwner === 'reaction'
      ? 'point-reaction'
      : effectiveOwner === 'opp'
      ? 'point-opp'
      : effectiveOwner === 'me'
      ? 'point-me'
      : 'point-board';

  const isChainPulse = priorityBanner?.kind === 'opp_chain' && !priorityBanner.exiting;
  const isHorizonBlooming = Boolean(
    !reducedMotion && priorityBanner && !priorityBanner.exiting && priorityBanner.kind !== 'opp_chain',
  );

  const phaseLabels: Record<string, string> = {
    flop: 'Flop',
    turn: 'Turn',
    river: 'River',
    despertar: 'Despertar',
    revelacao: 'Revelação',
    convergencia: 'Convergência',
    ascensao: 'Ascensão',
    destino: 'Destino',
    showdown: 'Showdown',
  };
  const compassTitle =
    effectiveOwner === 'reaction'
      ? 'Reação Defensiva'
      : effectiveOwner === 'opp'
      ? `Vez de ${enemyName}`
      : effectiveOwner === 'me'
      ? 'Sua Vez'
      : phaseLabels[tablePhase] || tablePhase;

  const compassSub = isHorizonBlooming ? priorityBanner?.subtitle : undefined;

  return (
    <div
      className={[
        'priority-horizon-rail',
        compassPosClass,
        !reducedMotion && isExhaling ? 'exhaling' : '',
        isHorizonBlooming ? 'is-blooming' : '',
        !reducedMotion && isChainPulse ? 'is-chain-pulse' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="priority-horizon-rail"
      data-priority-owner={effectiveOwner}
      data-chain-pulse={isChainPulse ? 'true' : 'false'}
      role="status"
      aria-live="polite"
    >
      <span className="horizon-line left" aria-hidden="true" />
      <span
        key={
          isHorizonBlooming && priorityBanner
            ? `bloom-${priorityBanner.key}`
            : isChainPulse
            ? `chain-${oppChainPulseKey}`
            : 'steady'
        }
        className={[
          'horizon-compass-badge',
          isHorizonBlooming ? 'anim-horizon-bloom' : '',
          !reducedMotion && isChainPulse ? 'anim-horizon-chain' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid={isHorizonBlooming ? 'turn-transition-banner' : undefined}
      >
        <span className="horizon-chevron" aria-hidden="true" />
        <span className="horizon-label">{compassTitle}</span>
        {compassSub && <span className="horizon-sub">&middot; {compassSub}</span>}
      </span>
      <span className="horizon-line right" aria-hidden="true" />
    </div>
  );
};

export const TableTransitionLayer: React.FC<Props> = ({
  direction,
  lightingMode,
  tablePhase,
  isExhaling,
  phaseCeremony,
  priorityBanner,
  reducedMotion,
}) => {
  if (reducedMotion || !direction.useTransitionPipeline) {
    return null;
  }

  const showSpotlight = direction.useSpotlightStaging;
  const activeLighting = isExhaling && direction.useExhaleInhaleLighting ? 'neutral' : lightingMode;

  return (
    <>
      {/* BACKGROUND LAYER (z-index: 1 — always behind cards & controls): GPU Lighting Rig + Receding Focus Veils */}
      <div className="table-atmosphere-layer" aria-hidden="true">
        {direction.useSmoothLightingLayers && (
          <div className={`arena-lighting-rig phase-atmo-${tablePhase}`}>
            <div className={`arena-light-wash wash-opp ${activeLighting === 'opp' ? 'on' : ''}`} />
            <div className={`arena-light-wash wash-me ${activeLighting === 'me' ? 'on' : ''}`} />
            <div className={`arena-light-wash wash-board ${activeLighting === 'board' ? 'on' : ''}`} />
            <div className={`arena-light-wash wash-reaction ${activeLighting === 'reaction' ? 'on' : ''}`} />
            <div className={`arena-phase-vignette atmo-${tablePhase}`} />
          </div>
        )}

        {showSpotlight && (
          <>
            <div className={`stage-focus-veil veil-top ${activeLighting === 'me' ? 'recede' : ''}`} />
            <div className={`stage-focus-veil veil-bottom ${activeLighting === 'opp' ? 'recede' : ''}`} />
          </>
        )}
      </div>

      {/* FOREGROUND CEREMONY LAYER (z-index: 12 — always crisp above felt/empty slots, pointer-events: none) */}
      <div className="table-ceremony-layer" aria-hidden="true">
        {phaseCeremony && direction.phaseCeremonyStyle !== 'stepper' && (
          <div
            key={`phase-ceremony-${phaseCeremony.key}`}
            className={[
              'phase-ceremony-host',
              direction.phaseCeremonyStyle === 'ribbon' ? 'style-ribbon' : 'style-engraved',
              `phase-${phaseCeremony.phase}`,
              phaseCeremony.exiting ? 'is-exiting' : 'is-entering',
            ].join(' ')}
            data-testid="phase-transition-banner"
          >
            <div className="phase-ceremony-rule left" />
            <div className="phase-ceremony-core">
              <span className="phase-ceremony-kicker">
                <SparkIcon size={12} />
                <span>
                  {phaseCeremony.phase === 'showdown'
                    ? 'Revelação Final'
                    : phaseCeremony.phase === 'convergencia'
                    ? 'Convergência Arcana'
                    : phaseCeremony.phase === 'destino'
                    ? 'Fase Decisiva'
                    : 'Nova Fase'}
                </span>
              </span>
              <strong className="phase-ceremony-title">{phaseCeremony.title}</strong>
              {phaseCeremony.subtitle && (
                <span className="phase-ceremony-sub">{phaseCeremony.subtitle}</span>
              )}
            </div>
            <div className="phase-ceremony-rule right" />
          </div>
        )}

        {priorityBanner && direction.priorityCueStyle === 'heraldic' && (
          <div
            key={`prio-banner-${priorityBanner.key}`}
            className={[
              'priority-transition-banner',
              'style-heraldic',
              `kind-${priorityBanner.kind}`,
              priorityBanner.exiting ? 'is-exiting' : 'is-entering',
            ].join(' ')}
            data-testid="turn-transition-banner"
          >
            <span className="prio-rule left" />
            <span className="prio-pill-core">
              {priorityBanner.kind === 'reaction' ? (
                <AlertIcon size={13} />
              ) : priorityBanner.kind === 'me' ? (
                <SparkIcon size={13} />
              ) : priorityBanner.kind === 'opp_chain' ? (
                <SparkIcon size={12} />
              ) : (
                <ShieldIcon size={12} />
              )}
              <strong className="prio-title">{priorityBanner.title}</strong>
              {priorityBanner.subtitle && (
                <span className="prio-sub">&middot; {priorityBanner.subtitle}</span>
              )}
            </span>
            <span className="prio-rule right" />
          </div>
        )}
      </div>
    </>
  );
};
