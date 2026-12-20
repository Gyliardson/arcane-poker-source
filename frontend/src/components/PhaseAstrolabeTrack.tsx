import { phaseName } from '../i18n/gameText';
import { useI18n } from '../i18n';
import React from 'react';
import type { Phase, PhaseOrderItemDTO } from '../types/game';
import { CheckIcon, SparkIcon } from './ArcaneIcons';

interface Props {
  phaseOrder: PhaseOrderItemDTO[];
  displayPhase: Phase;
  isPhaseIntro: boolean;
  isShowdownIntro: boolean;
  sealedOpened: boolean;
  firstName: string;
  secondName: string;
  firstDone: boolean;
  secondDone: boolean;
  modifierName?: string;
  modifierDesc?: string;
  isPlayingBack: boolean;
  activeBeatIdx: number | null;
  isPlaybackPaused: boolean;
  sceneIndex: number;
  sceneCount: number;
  onTogglePause: () => void;
  onStepPlayback: () => void;
  onSkipPlayback: () => void;
}

/**
 * Crisp geometric micro-emblems giving each phase its own arcane heraldic identity
 * (zero emojis, pure geometric SVG harmonized with Pixel Arcano Clean brass lines).
 */
export const PhaseEmblemIcon: React.FC<{
  phaseId: string;
  revealsSealed?: boolean;
  sealedOpened?: boolean;
  size?: number;
}> = ({ phaseId, revealsSealed = false, sealedOpened = false, size = 13 }) => {
  if (revealsSealed || phaseId === 'convergencia') {
    // Arcane Seal Crest: closed diamond-lock before unseal, open radiant diamond once opened
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <polygon
          points="8,1.5 14.5,8 8,14.5 1.5,8"
          stroke="currentColor"
          strokeWidth="1.5"
          fill={sealedOpened ? 'currentColor' : 'none'}
          fillOpacity={sealedOpened ? 0.25 : 0}
        />
        {sealedOpened ? (
          <polygon points="8,4.6 11.4,8 8,11.4 4.6,8" fill="currentColor" />
        ) : (
          <circle cx="8" cy="8" r="2.2" fill="currentColor" />
        )}
      </svg>
    );
  }
  if (phaseId === 'despertar') {
    // Awakening dawn spark
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <path d="M3 11.5h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
        <path d="M5 11.5a3 3 0 0 1 6 0" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.4" />
        <line x1="8" y1="2.5" x2="8" y2="5.4" stroke="currentColor" strokeWidth="1.4" />
        <line x1="4.1" y1="5.2" x2="5.7" y2="6.8" stroke="currentColor" strokeWidth="1.3" />
        <line x1="11.9" y1="5.2" x2="10.3" y2="6.8" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  if (phaseId === 'revelacao') {
    // Unveiling eye
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <path d="M1.8 8s2.5-4 6.2-4 6.2 4 6.2 4-2.5 4-6.2 4-6.2-4-6.2-4Z" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="8" cy="8" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (phaseId === 'ascensao') {
    // Ascending twin spire chevrons
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <polyline points="3.5,12 8,7.2 12.5,12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
        <polyline points="4.5,7.4 8,3.6 11.5,7.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      </svg>
    );
  }
  if (phaseId === 'destino') {
    // Radiant destiny eight-point compass star
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <polygon points="8,1.5 9.6,6.4 14.5,8 9.6,9.6 8,14.5 6.4,9.6 1.5,8 6.4,6.4" fill="currentColor" />
      </svg>
    );
  }
  if (phaseId === 'showdown') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
        <polygon points="2.5,12 4,5 8,8 12,5 13.5,12" stroke="currentColor" strokeWidth="1.4" fill="currentColor" fillOpacity="0.25" />
      </svg>
    );
  }
  // Classic Flop / Turn / River etched diamond pip
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="phase-emblem-svg">
      <polygon points="8,3 13,8 8,13 3,8" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.24" />
    </svg>
  );
};

/**
 * Illuminated Arcane Astrolabe Progression Track (P01.2).
 * Sole textual/visual indicator of phase progression, paired with the quiet phase-order
 * inlay (`Ordem: 1º ... -> 2º ...`) and XAG-116 playback pacing controls.
 */
export const PhaseAstrolabeTrack: React.FC<Props> = ({
  phaseOrder,
  displayPhase,
  isPhaseIntro,
  isShowdownIntro,
  sealedOpened,
  firstName,
  secondName,
  firstDone,
  secondDone,
  modifierName,
  modifierDesc,
  isPlayingBack,
  activeBeatIdx,
  isPlaybackPaused,
  sceneIndex,
  sceneCount,
  onTogglePause,
  onStepPlayback,
  onSkipPlayback,
}) => {
  const { t } = useI18n();
  const activeIdx =
    displayPhase === 'showdown'
      ? phaseOrder.length
      : phaseOrder.findIndex((p) => p.id === displayPhase);

  return (
    <>
      <div
        className={`phase-stepper-row astrolabe-track ${phaseOrder.length >= 5 ? 'five-phase' : ''}`}
        data-testid="phase-indicator"
      >
        <span className="phase-flourish" aria-hidden="true" />
        {phaseOrder.map((phObj, idx) => {
          const isActive = displayPhase === phObj.id;
          const isCompleted = activeIdx > idx;
          const isSealMilestone = Boolean(phObj.reveals_sealed);
          const phase = phaseName(t, phObj.id, phObj.label);
          const tooltip = isSealMilestone
            ? t('board.phaseSealed', { phase, count: phObj.target_community_count })
            : t('board.phaseCards', { phase, count: phObj.target_community_count });

          return (
            <React.Fragment key={phObj.id}>
              {idx > 0 && (
                <span
                  className={`phase-conduit ${isCompleted || isActive ? 'lit' : ''}`}
                  aria-hidden="true"
                />
              )}
              <span
                className={[
                  'phase-pill',
                  phaseOrder.length >= 5 ? 'compact-phase' : '',
                  isActive ? 'active anim-phase-pop' : '',
                  isCompleted ? 'completed' : '',
                  !isActive && !isCompleted ? 'upcoming' : '',
                  isSealMilestone ? 'seal-milestone' : '',
                  isSealMilestone && sealedOpened ? 'seal-broken' : '',
                  isActive && isPhaseIntro ? 'phase-intro-halo' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={tooltip}
                aria-current={isActive ? 'step' : undefined}
              >
                <PhaseEmblemIcon
                  phaseId={phObj.id}
                  revealsSealed={isSealMilestone}
                  sealedOpened={sealedOpened}
                  size={12}
                />
                <span>{phase}</span>
              </span>
            </React.Fragment>
          );
        })}

        {displayPhase === 'showdown' && (
          <>
            <span className="phase-conduit lit" aria-hidden="true" />
            <span
              className={`phase-pill active showdown-pill anim-phase-pop ${
                isShowdownIntro ? 'phase-intro-halo' : ''
              }`}
              aria-current="step"
            >
              <PhaseEmblemIcon phaseId="showdown" size={12} />
              <span>{phaseName(t, 'showdown')}</span>
            </span>
          </>
        )}
        <span className="phase-flourish right" aria-hidden="true" />
      </div>

      <div className="phase-status-strip astrolabe-bridge">
        <span
          className="phase-turn-tracker"
          data-testid="priority-status-chip"
          title={t('board.orderHint', { first: firstName, second: secondName })}
        >
          <span className="sr-only-inline">{t('board.phaseOpener', { first: firstName })}</span>
          <span className="tracker-prefix">{t('board.order')}</span>
          <span className={`turn-pip-slot ${firstDone ? 'done' : 'active'}`}>
            <span className="pip-dot" aria-hidden="true" />
            <span>{t('board.first', { name: firstName })}</span>
            {firstDone && <CheckIcon size={10} />}
          </span>
          <span className="tracker-sep" aria-hidden="true">&rarr;</span>
          <span className={`turn-pip-slot ${secondDone ? 'done' : firstDone ? 'active' : ''}`}>
            <span className="pip-dot" aria-hidden="true" />
            <span>{t('board.second', { name: secondName })}</span>
            {secondDone && <CheckIcon size={10} />}
          </span>
        </span>

        {modifierName && (
          <span className="badge-pill amber" title={modifierDesc}>
            <SparkIcon size={11} />
            <span>{modifierName}</span>
          </span>
        )}

        {isPlayingBack && (
          <div className="playback-controls-group astrolabe-transport" role="group" aria-label={t('board.playback')}>
            {sceneIndex >= 0 && (
              <>
                <span className={`scene-state${isPlaybackPaused ? ' is-paused' : ''}`}>
                  {t(isPlaybackPaused ? 'board.scenePaused' : 'board.scenePlaying')}
                </span>
                <span className="scene-diamonds" aria-hidden="true">
                  {Array.from({ length: sceneCount }, (_, index) => (
                    <span key={index} className={index === sceneIndex ? 'is-current' : index < sceneIndex ? 'is-done' : undefined} />
                  ))}
                </span>
                <span className="scene-counter" data-testid="playback-scene-counter"
                  aria-label={t('board.sceneCounter', { current: sceneIndex + 1, total: sceneCount })}>
                  {sceneIndex + 1}/{sceneCount}
                </span>
              </>
            )}
            {activeBeatIdx !== null && (
              <button
                type="button"
                className={`skip-playback-btn pause-btn ${isPlaybackPaused ? 'is-paused' : ''}`}
                onClick={onTogglePause}
                title={isPlaybackPaused ? t('board.resumeHint') : t('board.pauseHint')}
                aria-pressed={isPlaybackPaused}
                data-testid="btn-pause-playback"
              >
                {isPlaybackPaused ? t('board.resume') : t('board.pause')}
              </button>
            )}
            {activeBeatIdx !== null && isPlaybackPaused && (
              <button
                type="button"
                className="skip-playback-btn step-btn"
                onClick={onStepPlayback}
                title={t('board.stepHint')}
                data-testid="btn-step-playback"
              >
                {t('board.nextScene')}
              </button>
            )}
            <button
              type="button"
              className="skip-playback-btn"
              onClick={onSkipPlayback}
              title={t('board.skipHint')}
              data-testid="btn-skip-playback"
            >
              {t('board.skip')}
            </button>
          </div>
        )}
      </div>
    </>
  );
};
