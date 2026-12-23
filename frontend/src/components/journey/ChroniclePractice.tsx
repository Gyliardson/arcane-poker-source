import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { api } from '../../api/client';
import { forgetQaAttempt, mark, qaAttempt } from '../../api/qaTelemetry';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import { translatePlayerError } from '../../i18n/playerError';
import { confirmedStep, guidedStep, guidedSteps, matchesAction, type GuideAnchor } from '../../onboarding/duelGuide';
import {
  completeIntroDuel,
  disableAllOnboarding,
  skipIntroDuel,
  startOrRestartIntro,
  type OnboardingProgress,
  type PracticeCommand,
} from '../../onboarding/progress';
import type { BootstrapDTO, PracticeDTO } from '../../types/game';
import {
  BrandCrestIcon,
  CardMiniIcon,
  ChevronLeftIcon,
  ChevronsRightIcon,
  CodexIcon,
  FragmentShardIcon,
  HeartIcon,
  MenuIcon,
  PlayIcon,
  RerollIcon,
  SettingsIcon,
  ShieldIcon,
  SparkIcon,
} from '../ArcaneIcons';
import { GameTable } from '../GameTable';
import { ModalOverlay } from '../ModalOverlay';
import { PortalGateArt } from '../menu/PortalGateArt';
import { DuelInstruction } from './DuelInstruction';

interface Props {
  bootstrap: BootstrapDTO;
  progress: OnboardingProgress;
  onChange: (progress: OnboardingProgress) => void;
  onContinue: () => void;
  onBack: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  resumeExistingJourney: boolean;
}

export function ChroniclePractice({
  bootstrap, progress, onChange, onContinue, onBack, onOpenCodex, onOpenSettings,
  animationSpeed, resumeExistingJourney,
}: Props) {
  const { t } = useI18n();
  const gateId = useId();
  const [payload, setPayload] = useState<PracticeDTO | null>(null);
  const [sessionSeq, setSessionSeq] = useState(0);
  const [tableEpoch, setTableEpoch] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [codexVisited, setCodexVisited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const inFlight = useRef(false);
  const attempt = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const powersMap = useMemo(() => Object.fromEntries(
    (payload?.powers_catalog ?? []).map(power => [power.id, power]),
  ), [payload?.powers_catalog]);
  const match = payload?.match;
  const step = match ? guidedStep(progress.guideIndex, match) : undefined;
  const visible = Boolean(match);
  const completed = progress.status === 'completed';
  const resumable = progress.status === 'playing';

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    void arcaneAudio.setScene('emerald', visible ? 'duel' : 'exploration');
    return () => { arcaneAudio.cancelPendingSfx(); };
  }, [visible]);

  async function play(history: PracticeCommand[], command?: PracticeCommand, reset = false) {
    if (inFlight.current) return;
    if (command && step && (step.kind !== 'action'
      || command.kind !== 'action' || !matchesAction(command, step.action))) return;

    inFlight.current = true;
    setError(null);
    setBusy(true);
    try {
      const next = await api.practiceChronicles(history, command);
      if (!mounted.current) return;
      if (import.meta.env.ARCANE_ANALYTICS) {
        if (reset || !history.length && !command && !attempt.current && progress.status !== 'playing') {
          attempt.current = qaAttempt(true);
          mark('guide_start', 'practice', 'ok', undefined, attempt.current);
        } else {
          attempt.current ??= qaAttempt();
        }
      }
      let guideIndex = reset ? 0 : progress.guideIndex;
      if (command && step?.kind === 'action' && guideIndex !== undefined) {
        guideIndex = confirmedStep(step, next.match, next.step_events) ? guideIndex + 1 : undefined;
      }
      const nextHistory = command ? [...history, command] : history;
      onChange(startOrRestartIntro(progress, nextHistory, guideIndex, reset));
      if (reset) {
        setCodexVisited(false);
        setTableEpoch(epoch => epoch + 1);
      }
      setPayload(next);
      setSessionSeq(seq => seq + 1);
      setOptionsOpen(false);
    } catch (failure) {
      if (mounted.current) setError(failure);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function leave(status: 'skipped' | 'disabled') {
    if (import.meta.env.ARCANE_ANALYTICS) {
      mark('guide_skip', 'practice', 'ok', undefined, attempt.current ?? qaAttempt());
      attempt.current = undefined;
      forgetQaAttempt();
    }
    if (status === 'disabled') {
      onChange(disableAllOnboarding(progress));
    } else if (progress.status !== 'disabled') {
      onChange(skipIntroDuel(progress));
    }
    onContinue();
  }

  const leaveLabel = t(resumeExistingJourney ? 'onboarding.returnJourney' : 'onboarding.beginJourney');
  const skipLabel = t(resumeExistingJourney ? 'onboarding.returnJourney' : 'onboarding.skip');
  const actionError = error ? translatePlayerError(t, error, 'journey.errorAction') : null;

  const options = (
    <ModalOverlay
      className="sanctuary-modal-backdrop"
      aria-labelledby="introduction-options-title"
      onDismiss={() => setOptionsOpen(false)}
      data-testid="introduction-options"
    >
      <div className="modal-card sanctuary-modal vh-alert-dialog vh-mat-wood vh-brass-clasp introduction-options">
        <header className="intro-options-head">
          <h2 id="introduction-options-title" tabIndex={-1} data-dialog-focus className="vh-alert-dialog-title">
            {t('onboarding.leaveTable')}
          </h2>
          <p className="intro-options-sub">{t('onboarding.optionsSubtitle')}</p>
        </header>
        {optionsOpen && actionError && <p role="alert" className="vh-alert-dialog-desc intro-options-alert">{actionError}</p>}
        <div className="intro-options-stack">
          <button
            type="button"
            className="btn btn-primary intro-options-btn"
            onClick={() => {
              arcaneAudio.play('ui_click', { volume: 0.6 });
              setOptionsOpen(false);
            }}
          >
            {visible && <PlayIcon size={14} />}
            <span>{t(visible ? 'onboarding.resume' : 'table.cancel')}</span>
          </button>

          {(completed || resumable) && (
            <button
              type="button"
              className="btn btn-secondary intro-options-btn"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('ui_select', { volume: 0.7 });
                void play([], undefined, true);
              }}
            >
              <RerollIcon size={14} />
              <span>{t('onboarding.restart')}</span>
            </button>
          )}

          {visible && (
            <button
              type="button"
              className="btn btn-secondary intro-options-btn"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.65 });
                leave('skipped');
              }}
            >
              <ChevronsRightIcon size={14} />
              <span>{skipLabel}</span>
            </button>
          )}

          {visible && (
            <button
              type="button"
              className="btn btn-secondary intro-options-btn"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.6 });
                onBack();
              }}
            >
              <ChevronLeftIcon size={14} />
              <span>{t(resumable ? 'onboarding.saveAndLeave' : 'app.backToMenu')}</span>
            </button>
          )}

          <div className="intro-options-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn btn-ghost intro-options-btn intro-options-disable"
            disabled={busy}
            onClick={() => {
              arcaneAudio.play('ui_cancel', { volume: 0.6 });
              leave('disabled');
            }}
          >
            <span>{t('onboarding.disable')}</span>
          </button>
        </div>
      </div>
    </ModalOverlay>
  );

  const topbarOptionsButton = (
    <button
      type="button"
      className="topbar-btn"
      onClick={() => {
        arcaneAudio.play('ui_click', { volume: 0.6 });
        setOptionsOpen(true);
      }}
      aria-haspopup="dialog"
    >
      <MenuIcon size={15} />
      <span>{t('onboarding.leaveTable')}</span>
    </button>
  );

  const modalOptionsButton = (
    <button
      type="button"
      className="btn btn-secondary showdown-guide-options"
      onClick={() => {
        arcaneAudio.play('ui_click', { volume: 0.6 });
        setOptionsOpen(true);
      }}
      aria-haspopup="dialog"
    >
      <MenuIcon size={14} />
      <span>{t('onboarding.leaveTable')}</span>
    </button>
  );

  if (payload && match) {
    const run = {
      encounter_index: 0,
      current_encounter: {
        enemy_id: 'chronicles-practice', name: t('onboarding.rival'), title: '', act: 1,
        encounter_index: 0, is_boss: false, flavor: '',
        archetype: bootstrap.archetypes.find(item => item.id === 'sentinela') ?? bootstrap.archetypes[0],
        modifier: bootstrap.modifiers.find(item => item.id === 'none') ?? bootstrap.modifiers[0],
        scouted_powers: [], total_equipped_count: match.opponent.known_powers.length,
      },
    };
    const stage = step?.id ?? (match.phase === 'convergencia' ? 'sealed'
      : match.phase === 'destino' ? 'resolve' : 'free');
    const anchor: GuideAnchor = step?.anchor ?? (stage === 'sealed' ? 'sealed' : stage === 'resolve' ? 'pass' : 'powers');
    const advance = () => {
      if (progress.guideIndex !== undefined) onChange({ ...progress, guideIndex: progress.guideIndex + 1 });
    };
    const duelMessage = match.awaiting_next_hand ? 'tie'
      : match.winner_is_me === true ? 'win' : match.winner_is_me === false ? 'loss' : 'draw';
    const currentIdx = progress.guideIndex !== undefined ? progress.guideIndex : guidedSteps.length;
    const activeStepNum = step ? currentIdx + 1 : undefined;

    const handleOpenCodex = () => {
      arcaneAudio.play('ui_click', { volume: 0.6 });
      setCodexVisited(true);
      if (import.meta.env.ARCANE_ANALYTICS) mark('rules_open', 'rules', 'ok', undefined, attempt.current);
      onOpenCodex();
    };

    return (
      <div className="journey-root stage-match domain-emerald guided-duel" data-testid="chronicles-practice">
        <header className="run-topbar journey-topbar guided-duel-topbar">
          <div className="topbar-left">
            <div className="topbar-logo">
              <BrandCrestIcon size={28} />
              <span className="topbar-act-plaque">
                <span className="topbar-act-main">{t('onboarding.title')}</span>
              </span>
            </div>
          </div>

          <div className="guided-progress-track" role="status" aria-label={t('onboarding.progressAria')}>
            <div className="run-track guided-diamond-track" aria-hidden="true">
              {guidedSteps.map((s, idx) => {
                const isDone = idx < currentIdx;
                const isCurrent = Boolean(step && idx === currentIdx);
                return (
                  <span key={s.id} className="track-step">
                    {idx > 0 && <span className={`track-line${isDone ? ' done' : ''}`} />}
                    <span
                      className={`track-node${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}`}
                      title={t(`onboarding.stepLabel.${s.id}`)}
                    >
                      <span className="track-diamond" />
                    </span>
                  </span>
                );
              })}
            </div>
            <span className="guided-progress-caption">
              {activeStepNum
                ? t('onboarding.stepCounter', { current: activeStepNum, total: guidedSteps.length })
                : t('onboarding.freePracticeTag')}
            </span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-btn"
              data-testid="btn-practice-codex"
              data-instruction-highlight={step?.id === 'codex' ? 'true' : undefined}
              onClick={handleOpenCodex}
              aria-haspopup="dialog"
            >
              <CodexIcon size={15} />
              <span>{t('onboarding.openCodex')}</span>
            </button>
            <button
              type="button"
              className="topbar-btn"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.6 });
                onOpenSettings();
              }}
              aria-haspopup="dialog"
            >
              <SettingsIcon size={15} />
              <span>{t('journey.options')}</span>
            </button>
            {topbarOptionsButton}
          </div>
        </header>
        <GameTable
          key={tableEpoch}
          run={run} match={match} stepEvents={payload.step_events} sessionSeq={sessionSeq}
          animationSpeed={animationSpeed} presentationMode="main" opponentAi={null}
          powersMap={powersMap} busy={busy} actionError={actionError}
          guide={{
            stepId: stage,
            anchor,
            allowedAction: step?.kind === 'action' ? step.action : step ? null : undefined,
            renderInstruction: (playing, selectingTarget, onCancelTarget) => (
              <DuelInstruction
                id={stage}
                instructingAction={step?.kind === 'action'}
                selectingTarget={selectingTarget}
                codexVisited={codexVisited}
                playing={playing || match.is_finished || match.awaiting_next_hand}
                heading={t(`onboarding.guide.${stage}.title`)}
                explanation={t(`onboarding.guide.${stage === 'transmute' && selectingTarget ? 'target' : stage}.body`)}
                onNext={step?.kind === 'read' ? advance : undefined}
                onQuizAnswer={step?.kind === 'quiz' ? advance : undefined}
                onCancelTarget={selectingTarget ? onCancelTarget : undefined}
                error={!optionsOpen && (match.decision_type === 'normal' || match.decision_type === 'reaction') ? actionError : null}
              />
            ),
            options: modalOptionsButton,
            verdictExplanation: t(`onboarding.guide.${duelMessage}`),
          }}
          onAction={action => void play(progress.history, { kind: 'action', ...action })}
          onNextHand={reservePower => void play(progress.history, {
            kind: 'next_hand', hand_number: match.hand_number, reserve_power: reservePower,
          })}
          onContinueAfterMatch={() => {
            if (import.meta.env.ARCANE_ANALYTICS) {
              mark('guide_complete', 'practice', 'ok', undefined, attempt.current);
              attempt.current = undefined;
              forgetQaAttempt();
            }
            onChange(completeIntroDuel(progress));
            setPayload(null);
          }}
          continueMatchLabel={t('onboarding.finish')}
        />
        {optionsOpen && options}
      </div>
    );
  }

  const featureHighlights = completed
    ? [
        { icon: <HeartIcon size={15} filled />, title: t('onboarding.journey.lives'), desc: t('onboarding.journey.livesDesc') },
        { icon: <FragmentShardIcon size={15} className="vh-shard-icon" />, title: t('onboarding.journey.fragments'), desc: t('onboarding.journey.fragmentsDesc') },
        { icon: <SparkIcon size={15} />, title: t('onboarding.journey.core'), desc: t('onboarding.journey.coreDesc') },
      ]
    : [
        { icon: <CardMiniIcon size={15} />, title: t('onboarding.feature.cards'), desc: t('onboarding.feature.cardsDesc') },
        { icon: <SparkIcon size={15} />, title: t('onboarding.feature.powers'), desc: t('onboarding.feature.powersDesc') },
        { icon: <ShieldIcon size={15} />, title: t('onboarding.feature.safe'), desc: t('onboarding.feature.safeDesc') },
      ];

  return (
    <div className="journey-root domain-emerald chronicles-threshold-root" data-testid="chronicles-intro">
      <header className="run-topbar journey-topbar chronicles-intro-topbar">
        <div className="topbar-left">
          <div className="topbar-logo">
            <BrandCrestIcon size={28} />
          </div>
        </div>
        <div />
        <div className="topbar-right">
          <button
            type="button"
            className="topbar-btn"
            onClick={() => {
              arcaneAudio.play('ui_click', { volume: 0.6 });
              onOpenCodex();
            }}
            aria-haspopup="dialog"
          >
            <CodexIcon size={15} />
            <span>{t('onboarding.openCodex')}</span>
          </button>
          <button
            type="button"
            className="topbar-btn"
            onClick={() => {
              arcaneAudio.play('ui_click', { volume: 0.6 });
              onOpenSettings();
            }}
            aria-haspopup="dialog"
          >
            <SettingsIcon size={15} />
            <span>{t('journey.options')}</span>
          </button>
          <button
            type="button"
            className="topbar-btn"
            disabled={busy}
            onClick={() => {
              arcaneAudio.play('ui_click', { volume: 0.6 });
              onBack();
            }}
          >
            <ChevronLeftIcon size={15} />
            <span>{t(resumable ? 'onboarding.saveAndLeave' : 'app.backToMenu')}</span>
          </button>
        </div>
      </header>

      <div className="chronicles-threshold-stage">
        <svg
          className="chronicles-threshold-vault"
          viewBox="0 0 1440 820"
          preserveAspectRatio="xMidYMin slice"
          aria-hidden="true"
          focusable="false"
        >
          <g fill="none" stroke="rgba(240, 207, 123, 0.12)" strokeWidth="1.3">
            <circle cx="720" cy="340" r="240" />
            <circle cx="720" cy="340" r="335" strokeDasharray="4 10" />
            <path d="M160 820 V330 C160 120 420 20 720 -30 C1020 20 1280 120 1280 330 V820" />
            <path d="M290 820 V360 C290 185 490 92 720 44 C950 92 1150 185 1150 360 V820" strokeOpacity="0.65" />
          </g>
        </svg>

        <section
          className={`chronicles-invitation vh-mat-wood vh-brass-clasp${completed ? ' is-completed' : ''}`}
          aria-labelledby="chronicles-practice-title"
        >
          <div className="chronicles-invitation-alcove" aria-hidden="true">
            <div className="chronicles-alcove-spill" />
            <div className="chronicles-invitation-gate">
              <PortalGateArt kind="chronicle" uid={gateId} />
            </div>
          </div>

          <div className="chronicles-invitation-copy">
            <header className="chronicles-invitation-head">
              <span className="chronicles-invitation-eyebrow">
                {t(completed ? 'onboarding.completedEyebrow' : 'onboarding.prologueTag')}
              </span>
              <h2 id="chronicles-practice-title" className="chronicles-invitation-title">
                {t(completed ? 'onboarding.completed' : 'onboarding.title')}
              </h2>
              <span className="chronicles-invitation-rule" aria-hidden="true" />
            </header>

            <p className="chronicles-invitation-lead">
              {t(completed ? 'onboarding.rewardNote' : 'onboarding.invitation')}
            </p>

            <ul className="chronicles-pillars" aria-hidden="true">
              {featureHighlights.map((item) => (
                <li key={item.title} className="chronicles-pillar-card">
                  <span className="chronicles-pillar-icon">{item.icon}</span>
                  <span className="chronicles-pillar-text">
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </span>
                </li>
              ))}
            </ul>

            {!optionsOpen && actionError && (
              <p role="alert" className="chronicles-invitation-error">{actionError}</p>
            )}

            <div className="chronicles-invitation-actions">
              {completed ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => {
                      arcaneAudio.play('ui_select', { volume: 0.78 });
                      onContinue();
                    }}
                  >
                    <span>{leaveLabel}</span>
                    <ChevronsRightIcon size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      arcaneAudio.play('ui_click', { volume: 0.65 });
                      void play([], undefined, true);
                    }}
                  >
                    <RerollIcon size={14} />
                    <span>{t('onboarding.restart')}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    disabled={busy}
                    onClick={() => {
                      arcaneAudio.play('ui_select', { volume: 0.78 });
                      void play(resumable ? progress.history : [], undefined, !resumable);
                    }}
                  >
                    <PlayIcon size={14} />
                    <span>{t(resumable ? 'onboarding.resume' : 'onboarding.play')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      arcaneAudio.play('ui_click', { volume: 0.65 });
                      leave('skipped');
                    }}
                  >
                    <span>{skipLabel}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
      {optionsOpen && options}
    </div>
  );
}
