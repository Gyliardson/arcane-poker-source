import '../styles/journeyHarmony.css';
import '../styles/journeyScenography.css';
import '../styles/chroniclesOnboarding.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiConnectionError, syncJourneyRevision } from '../api/client';
import { mark, qaRetry } from '../api/qaTelemetry';
import { arcaneAudio, type AudioSceneId } from '../audio/AudioEngine';
import { useI18n } from '../i18n';
import { snapshotIssueKey, translateConnectionError, translatePlayerError } from '../i18n/playerError';
import type {
  ActionDTO,
  BootstrapDTO,
  JourneyArtifactSpec,
  JourneyMode,
  JourneySessionPayloadDTO,
  PowerCatalogItem,
  RunDTO,
} from '../types/game';
import {
  dismissChamberLesson,
  lessonFor,
  onboardingEnabled,
  readOnboarding,
  writeOnboarding,
  type OnboardingProgress,
} from '../onboarding/progress';
import { ChroniclePractice } from './journey/ChroniclePractice';
import { ChamberGuideOverlay } from './journey/ChamberGuideOverlay';
import { CloseIcon, PlayIcon } from './ArcaneIcons';
import { ThresholdCandle } from './candles/ThresholdCandle';
import { ConnectionThreshold } from './ConnectionErrorPanel';
import { GameTable } from './GameTable';
import { JourneyActCompleteScreen } from './journey/JourneyActCompleteScreen';
import { JourneyEndScreen } from './journey/JourneyEndScreen';
import { JourneyEventScreen } from './journey/JourneyEventScreen';
import { JourneyMapScreen } from './journey/JourneyMapScreen';
import { JourneyMerchantScreen } from './journey/JourneyMerchantScreen';
import { JourneyPrepScreen } from './journey/JourneyPrepScreen';
import { JourneyRestartDialog } from './journey/JourneyRestartDialog';
import { JourneyRewardScreen } from './journey/JourneyRewardScreen';
import { JourneyStarterDraft } from './journey/JourneyStarterDraft';
import { JourneyTopBar } from './journey/JourneyTopBar';

interface Props {
  mode?: JourneyMode;
  initialSeed?: number;
  forceNew?: boolean;
  bootstrap: BootstrapDTO;
  onboardingSuggested: boolean;
  onboardingScope?: string;
  onOpenCodex: () => void;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onSwitchToExpedition?: () => void;
  onBackToMenu: () => void;
}

function resolveDomainScene(domainId?: string | null, actNumber?: number | null): AudioSceneId {
  if (domainId) {
    if (domainId.includes('ambar')) return 'amber';
    if (domainId.includes('ametista')) return 'amethyst';
    if (domainId.includes('esmeralda')) return 'emerald';
  }
  if (actNumber === 2) return 'amber';
  if (actNumber === 3) return 'amethyst';
  return 'emerald';
}

export const JourneyScreen: React.FC<Props> = ({
  mode = 'expedition',
  initialSeed,
  forceNew = false,
  bootstrap,
  onboardingSuggested,
  onboardingScope,
  onOpenCodex,
  animationSpeed,
  muted,
  onToggleMute,
  onOpenSettings,
  onSwitchToExpedition,
  onBackToMenu,
}) => {
  const { t } = useI18n();
  const [progress, setProgress] = useState(() => readOnboarding(onboardingScope));
  const [practiceOpen, setPracticeOpen] = useState(false);
  const offerAtEntry = useRef(progress.status === 'playing' || (progress.status === 'ready' && onboardingSuggested));
  const practiceAvailable = onboardingEnabled && bootstrap.chronicles_onboarding === true && mode === 'chronicle';
  function updateProgress(next: OnboardingProgress) {
    setProgress(next);
    writeOnboarding(next, onboardingScope);
  }
  const [session, setSession] = useState<JourneySessionPayloadDTO | null>(null);
  const [sessionSeq, setSessionSeq] = useState(0);
  const [busy, setBusy] = useState(false);
  const qaOverlay = import.meta.env.MODE === 'qa' && window.parent !== window
    ? new URLSearchParams(location.search).get('qaOverlay') : null;
  const [restartOpen, setRestartOpen] = useState(qaOverlay === 'restart');
  const [error, setError] = useState<{ cause: unknown; key: string } | null>(null);
  const [connectionError, setConnectionError] = useState<ApiConnectionError | null>(null);
  const [actionUnconfirmed, setActionUnconfirmed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const retryObservation = useRef<string | undefined>(undefined);

  function finishRetry(success: boolean) {
    if (import.meta.env.ARCANE_ANALYTICS && retryObservation.current) {
      mark('reconnect', 'journey', success ? 'ok' : 'failed', undefined, retryObservation.current);
      retryObservation.current = undefined;
    }
  }
  const inFlight = useRef(false);
  const qaConnectionFailure = qaOverlay === 'connection';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setBusy(true);
        if (import.meta.env.MODE === 'qa' && qaConnectionFailure && loadAttempt === 0) {
          throw new ApiConnectionError('app.connectionError');
        }
        const current = await api.getJourneySession(mode);
        if (cancelled) return;
        if (practiceAvailable && offerAtEntry.current && !current.active && !current.snapshot_issue) {
          setSession(current);
          setPracticeOpen(true);
          finishRetry(true);
          return;
        }
        const shouldStart = !current.snapshot_issue && (!current.active || (forceNew && loadAttempt === 0));
        const next = shouldStart ? await api.startNewJourney(initialSeed, mode) : current;
        if (cancelled) return;
        setSession(next);
        setSessionSeq((s) => s + 1);
        setConnectionError(null);
        setActionUnconfirmed(false);
        finishRetry(true);
      } catch (e) {
        if (!cancelled) {
          finishRetry(false);
          if (e instanceof ApiConnectionError) {
            setConnectionError(e);
          } else {
            setError({ cause: e, key: 'journey.errorStart' });
          }
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, initialSeed, forceNew, loadAttempt, qaConnectionFailure, practiceAvailable]);

  useEffect(() => {
    if (import.meta.env.MODE !== 'qa' || window.parent === window || !session) return;
    const applySnapshot = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== window.parent || inFlight.current) return;
      const update = event.data as { type?: string; mode?: JourneyMode; snapshot?: JourneySessionPayloadDTO } | null;
      if (update?.type !== 'arcane-qa-v1' || update.mode !== mode || !update.snapshot?.revision_token) return;
      syncJourneyRevision(mode, update.snapshot);
      setSession(update.snapshot);
      setSessionSeq((seq) => seq + 1);
      setError(null);
      setConnectionError(null);
    };
    window.addEventListener('message', applySnapshot);
    return () => window.removeEventListener('message', applySnapshot);
  }, [mode, session]);

  const journeyStage = session?.active ? session.stage : null;
  const journeyDomainId = session?.act_map?.domain_id ?? null;
  const journeyAct = session?.act_map?.act_number ?? null;
  const journeyLives = session?.lives ?? null;
  const journeyFragments = session?.build?.fragments ?? null;

  useEffect(() => {
    if (practiceOpen || !session?.active || !journeyStage) {
      return;
    }
    const domainScene = resolveDomainScene(journeyDomainId, journeyAct);
    const contextMode =
      journeyStage === 'match'
        ? 'duel'
        : journeyStage === 'victory' || journeyStage === 'defeat' || journeyStage === 'voluntary_end'
        ? 'none'
        : 'exploration';
    void arcaneAudio.setScene(domainScene, contextMode);
  }, [session?.active, journeyStage, journeyDomainId, journeyAct, practiceOpen]);

  useEffect(
    () => () => {
      arcaneAudio.cancelPendingSfx();
    },
    [],
  );

  const prevJourneyStageRef = useRef<string | null>(null);
  const prevJourneyActRef = useRef<number | null>(null);
  const prevJourneyLivesRef = useRef<number | null>(null);
  const prevJourneyFragmentsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!journeyStage) return;
    const prevStage = prevJourneyStageRef.current;
    if (prevStage !== null && journeyStage !== prevStage) {
      if (journeyStage === 'merchant') {
        arcaneAudio.play('merchant_enter', { volume: 0.78 });
      } else if (journeyStage === 'event') {
        arcaneAudio.play('event_enter', { volume: 0.78 });
      } else if (journeyStage === 'victory') {
        arcaneAudio.duckAmbient(1500);
        arcaneAudio.play('journey_victory', { volume: 0.94 });
      } else if (journeyStage === 'defeat') {
        arcaneAudio.duckAmbient(1300);
        arcaneAudio.play('journey_defeat', { volume: 0.9 });
      } else if (journeyStage === 'voluntary_end') {
        arcaneAudio.duckAmbient(1200);
        arcaneAudio.play('journey_voluntary_end', { volume: 0.88 });
      }
    }
    prevJourneyStageRef.current = journeyStage;

    if (journeyAct !== null && prevJourneyActRef.current !== null && journeyAct > prevJourneyActRef.current) {
      arcaneAudio.play('act_transition', { volume: 0.9 });
    }
    if (journeyAct !== null) prevJourneyActRef.current = journeyAct;

    if (journeyLives !== null && prevJourneyLivesRef.current !== null && journeyLives > prevJourneyLivesRef.current) {
      arcaneAudio.play('sanctuary_heal', { volume: 0.86 });
    }
    if (journeyLives !== null) prevJourneyLivesRef.current = journeyLives;

    if (
      journeyFragments !== null &&
      prevJourneyFragmentsRef.current !== null &&
      journeyFragments > prevJourneyFragmentsRef.current &&
      prevStage !== 'merchant'
    ) {
      arcaneAudio.play('fragments_gain', { volume: 0.76, delayMs: 90 });
    }
    if (journeyFragments !== null) prevJourneyFragmentsRef.current = journeyFragments;
  }, [journeyStage, journeyAct, journeyLives, journeyFragments]);

  const runCall = useCallback(async (fn: () => Promise<JourneySessionPayloadDTO>, confirmsTableAction = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setConnectionError(null);
    try {
      const next = await fn();
      setSession(next);
      setSessionSeq((s) => s + 1);
    } catch (e) {
      if (e instanceof ApiConnectionError) {
        setActionUnconfirmed(confirmsTableAction);
        setConnectionError(e);
      } else {
        setError({ cause: e, key: 'journey.errorAction' });
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  const powersMap = useMemo(() => {
    const m: Record<string, PowerCatalogItem> = {};
    for (const p of session?.powers_catalog || []) {
      m[p.id] = p;
    }
    if (session?.catalogs?.powers) {
      for (const p of session.catalogs.powers) {
        if (!m[p.id]) {
          m[p.id] = {
            id: p.id,
            text_id: p.text_id,
            name: p.name,
            category: p.category,
            base_cost: p.base_cost,
            valid_phases: [],
            grants_focus: p.grants_focus,
            is_reactive: p.is_reactive,
            summary: p.summary,
            rules_detail: p.rules_detail,
            unlocked: true,
          };
        }
      }
    }
    return m;
  }, [session?.powers_catalog, session?.catalogs?.powers]);

  const artifactsMap = useMemo(() => {
    const m: Record<string, JourneyArtifactSpec> = {};
    for (const a of session?.catalogs?.artifacts || []) {
      m[a.artifact_id] = a;
    }
    return m;
  }, [session?.catalogs?.artifacts]);

  const syntheticRun: RunDTO | null = useMemo(() => {
    if (!session || !session.active || !session.build || !session.encounter_meta || !session.variant) {
      return null;
    }
    const em = session.encounter_meta;
    const act = session.act_number || session.current_node?.act || 1;
    return {
      run_id: `journey_${session.journey_id}`,
      run_seed: session.seed ?? 0,
      rules_version: session.match?.rules_version ?? '1.1.0',
      stage: 'match',
      lives: session.lives,
      max_lives: session.max_lives,
      rerolls_remaining: session.build.free_rerolls,
      encounter_index: session.current_node_index ?? 0,
      encounter_number: (session.act_map?.visited_path.length ?? 1),
      total_encounters: session.act_map?.total_layers ?? 5,
      current_act: act,
      current_encounter: {
        enemy_id: em.enemy_id,
        name: em.name,
        title: em.title,
        act,
        encounter_index: session.current_node_index ?? 0,
        is_boss: Boolean(session.current_node?.enemy?.is_boss),
        archetype: em.archetype,
        scouted_powers: session.match?.opponent.known_powers || [],
        total_equipped_count: em.total_equipped_count,
        modifier: em.modifier,
        guardian_ability: session.current_node?.enemy?.guardian_ability,
        flavor: session.variant.description,
      },
      encounters_overview: [],
      grimoire: session.build.grimoire_formation,
      grimoire_max_size: 6,
      equipped_powers: session.match?.me.equipped_powers ?? session.build.grimoire_formation.slice(0, 4),
      equipped_slots: 4,
      draft_stage: 3,
      current_offer: [],
      current_event: null,
      boss_attempts: 0,
      encounters_won: session.duels_won ?? 0,
      encounters_lost: Math.max(0, (session.duels_played ?? 0) - (session.duels_won ?? 0)),
      newly_unlocked_ids: [],
      last_match_summary: null,
      telemetry: {
        total_duration_sec: 0,
        avg_decision_sec: 0,
        avg_hand_sec: 0,
        avg_match_sec: 0,
        hand_durations_sec: [],
        match_durations_sec: [],
        reward_durations_sec: [],
      },
    };
  }, [session]);

  if (!connectionError && session?.snapshot_issue) {
    return (
      <div className="journey-root vh-threshold-only">
        <div className="menu-screen vh-threshold-screen">
          <div className="pixel-panel vh-threshold-panel vh-brass-clasp">
            <h2 className="vh-threshold-title">{t('recovery.title')}</h2>
            <p className="vh-threshold-msg" role="status" id="journey-save-issue">
              {t(snapshotIssueKey(session.snapshot_issue))} {t('recovery.replacement')}
            </p>
            {error && <p role="alert" className="vh-threshold-msg">{translatePlayerError(t, error.cause, error.key)}</p>}
            <div className="vh-threshold-actions">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={onBackToMenu}>
                {t('app.backToMenu')}
              </button>
              <button type="button" className="btn vh-btn-crimson" disabled={busy} aria-describedby="journey-save-issue"
                onClick={() => void runCall(() => api.startNewJourney(undefined, mode, true))}>
                {t('recovery.replaceJourney')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!connectionError && practiceOpen) {
    return (
      <ChroniclePractice
        bootstrap={bootstrap} progress={progress} onChange={updateProgress}
        animationSpeed={animationSpeed} onOpenCodex={onOpenCodex} onOpenSettings={onOpenSettings}
        onBack={onBackToMenu} resumeExistingJourney={Boolean(session?.active)}
        onContinue={() => {
          offerAtEntry.current = false;
          setPracticeOpen(false);
          if (!session?.active) void runCall(() => api.startNewJourney(initialSeed, mode));
        }}
      />
    );
  }

  if (connectionError || (actionUnconfirmed && busy && !session)) {
    return (
      <div className="journey-root vh-threshold-only">
        <ConnectionThreshold
          state={connectionError ? 'error' : 'reconnecting'}
          motion={animationSpeed}
          message={connectionError
            ? translateConnectionError(t, connectionError, actionUnconfirmed ? 'app.tableActionUnconfirmed' : 'journey.errorConnection')
            : t('app.tableReconnecting')}
          onRetry={connectionError ? () => {
            if (import.meta.env.ARCANE_ANALYTICS) {
              retryObservation.current = qaRetry();
              mark('reconnect', 'journey', 'started', undefined, retryObservation.current);
            }
            setSession(null);
            setBusy(true);
            setConnectionError(null);
            setLoadAttempt((a) => a + 1);
          } : undefined}
          onBack={onBackToMenu}
        />
      </div>
    );
  }

  if (!session || !session.active || !session.build) {
    return (
      <div className="journey-root vh-threshold-only" data-testid="journey-loading">
        <div className="menu-screen vh-threshold-screen">
          <div className="pixel-panel vh-threshold-panel vh-brass-clasp" role={error ? undefined : 'status'}>
            <ThresholdCandle state={error ? 'error' : loadAttempt > 0 ? 'reconnecting' : 'loading'} motion={animationSpeed} />
            <h2 className="vh-threshold-title">
              {t(error ? 'journey.errorTitle' : mode === 'chronicle' ? 'journey.loadingChronicle' : 'journey.loadingExpedition')}
            </h2>
            {error && <p role="alert" className="vh-threshold-msg">{translatePlayerError(t, error.cause, error.key)}</p>}
            <div className="vh-threshold-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void runCall(() => api.startNewJourney(initialSeed, mode))}
              >
                <PlayIcon size={14} />
                <span>{t(error ? 'app.retry' : 'journey.start')}</span>
              </button>
              {error && (
                <button type="button" className="btn btn-secondary" onClick={onBackToMenu}>
                  {t('app.backToMenu')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const stage = session.stage;
  const lesson = practiceAvailable && progress.status !== 'ready'
    ? lessonFor({ type: 'journey_stage', stage }, progress) : undefined;
  const domainTheme = session.act_map?.domain_theme || 'emerald';

  return (
    <div
      className={`journey-root domain-${domainTheme} stage-${stage || 'idle'}`}
      data-testid="journey-screen"
      data-journey-mode={mode}
      data-domain-theme={domainTheme}
      {...(import.meta.env.MODE === 'qa' && { 'data-qa-revision': session.revision_token })}
    >
      <JourneyTopBar
        mode={mode}
        stage={stage}
        lives={session.lives}
        maxLives={session.max_lives}
        fragments={session.build.fragments}
        freeRerolls={session.build.free_rerolls}
        equippedArtifactsCount={session.build.equipped_artifacts.length}
        maxEquippedArtifacts={session.build.max_equipped_artifacts}
        actMap={session.act_map}
        nodes={session.nodes}
        muted={muted}
        busy={busy}
        onToggleMute={onToggleMute}
        onOpenSettings={onOpenSettings}
        onOpenCodex={mode === 'chronicle' ? onOpenCodex : undefined}
        onOpenPractice={practiceAvailable && stage !== 'match' ? () => setPracticeOpen(true) : undefined}
        onAbandon={() => setRestartOpen(true)}
        onBackToMenu={onBackToMenu}
      />

      {lesson && (
        <ChamberGuideOverlay
          key={lesson}
          lesson={lesson}
          layoutKey={`${stage ?? 'idle'}-${sessionSeq}`}
          reducedMotion={animationSpeed === 'reduced'}
          onDismiss={() => updateProgress(dismissChamberLesson(progress, lesson))}
        />
      )}

      {restartOpen && (
        <JourneyRestartDialog busy={busy} onCancel={() => setRestartOpen(false)} onConfirm={() => {
          arcaneAudio.play('card_shuffle', { volume: 0.78 });
          void runCall(() => api.startNewJourney(undefined, mode)).finally(() => setRestartOpen(false));
        }} />
      )}

      {(stage === 'initial_core' || stage === 'initial_draft') && (
        <JourneyStarterDraft
          session={session}
          powersMap={powersMap}
          busy={busy}
          onPickCore={(coreId) => {
            arcaneAudio.play('ui_select', { volume: 0.85 });
            void runCall(() => api.pickJourneyCore(coreId, mode));
          }}
          onPickDraft={(powerId) => {
            arcaneAudio.play('ui_select', { volume: 0.85 });
            void runCall(() => api.pickJourneyStarterDraft(powerId, mode));
          }}
        />
      )}

      {stage === 'map' && session.act_map && (
        <JourneyMapScreen
          session={session}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          animationSpeed={animationSpeed}
          busy={busy}
          actionError={error ? translatePlayerError(t, error.cause, error.key) : null}
          onTravel={(nodeId) => {
            arcaneAudio.play('map_travel', { volume: 0.84 });
            void runCall(() => api.travelJourneyMap(nodeId, mode));
          }}
          onUpdateLoadout={(grimoireFormation, equippedArtifacts) => {
            arcaneAudio.play(equippedArtifacts ? 'artifact_equip' : 'grimoire_swap', { volume: 0.80 });
            void runCall(() => api.updateJourneyLoadout(grimoireFormation, equippedArtifacts, mode));
          }}
          onSellPower={(powerId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellJourneyPower(powerId, mode));
          }}
          onSellArtifact={(artifactId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellJourneyArtifact(artifactId, mode));
          }}
        />
      )}

      {stage === 'prep' && session.prep && (
        <JourneyPrepScreen
          session={session}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          busy={busy}
          onUpdateLoadout={(grimoireFormation, equippedArtifacts) => {
            arcaneAudio.play(equippedArtifacts ? 'artifact_equip' : 'grimoire_swap', { volume: 0.80 });
            void runCall(() => api.updateJourneyLoadout(grimoireFormation, equippedArtifacts, mode));
          }}
          onSellPower={(powerId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellJourneyPower(powerId, mode));
          }}
          onSellArtifact={(artifactId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellJourneyArtifact(artifactId, mode));
          }}
          onBuyService={(serviceId) => void runCall(() => api.buyJourneyPrepService(serviceId, mode))}
          onStartDuel={(wagerId) => {
            arcaneAudio.play('ui_select', { volume: 0.88 });
            void runCall(() => api.startJourneyDuel(wagerId, mode));
          }}
          onDeclineChallenge={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            void runCall(() => api.declineJourneyChallenge(mode));
          }}
        />
      )}

      {stage === 'match' && syntheticRun && session.match && (
        <GameTable
          run={syntheticRun}
          match={session.match}
          stepEvents={session.step_events || []}
          sessionSeq={sessionSeq}
          animationSpeed={animationSpeed}
          opponentAi={null}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          busy={busy}
          presentationMode="main"
          actionError={error ? translatePlayerError(t, error.cause, error.key) : null}
          onAction={(action: ActionDTO) =>
            void runCall(() => api.submitJourneyAction(action, session.decision_token, mode), true)
          }
          onNextHand={(reservePower?: string) =>
            void runCall(() =>
              api.continueJourneyNextHand(
                session.match!.hand_number,
                session.grimoire_token,
                reservePower,
                mode,
              ),
              true,
            )
          }
          onContinueAfterMatch={() => void runCall(() => api.finishJourneyMatch(mode), true)}
          continueMatchLabel={t('journey.finishDuel')}
        />
      )}

      {stage === 'reward' && session.reward && (
        <JourneyRewardScreen
          session={session}
          powersMap={powersMap}
          busy={busy}
          onClaim={(offerId, branchUpgradeId) => {
            arcaneAudio.play('reward_claim', { volume: 0.88 });
            if (branchUpgradeId) {
              arcaneAudio.play('upgrade_forge', { volume: 0.80, delayMs: 110 });
            }
            void runCall(() => api.claimJourneyReward(offerId, branchUpgradeId, mode));
          }}
          onReroll={() => {
            arcaneAudio.play('card_shuffle', { volume: 0.78 });
            void runCall(() => api.rerollJourneyReward(mode));
          }}
          onSkip={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            void runCall(() => api.skipJourneyReward(mode));
          }}
        />
      )}

      {stage === 'merchant' && session.merchant && (
        <JourneyMerchantScreen
          session={session}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          busy={busy}
          onBuy={(offerId) => {
            arcaneAudio.play('merchant_buy', { volume: 0.86 });
            void runCall(() => api.buyJourneyMerchant(offerId, mode));
          }}
          onReroll={() => {
            arcaneAudio.play('card_shuffle', { volume: 0.78 });
            void runCall(() => api.rerollJourneyMerchant(mode));
          }}
          onSellPower={(powerId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellMerchantPower(powerId, mode));
          }}
          onSellArtifact={(artifactId) => {
            arcaneAudio.play('merchant_sell', { volume: 0.82 });
            void runCall(() => api.sellMerchantArtifact(artifactId, mode));
          }}
          onLeave={() => {
            arcaneAudio.play('ui_cancel', { volume: 0.74 });
            void runCall(() => api.leaveJourneyMerchant(mode));
          }}
        />
      )}

      {stage === 'event' && session.event && (
        <JourneyEventScreen
          session={session}
          busy={busy}
          onChoose={(choiceId) => {
            arcaneAudio.play('event_choose', { volume: 0.84 });
            void runCall(() => api.chooseJourneyEvent(choiceId, mode));
          }}
        />
      )}

      {stage === 'act_complete' && (
        <JourneyActCompleteScreen
          session={session}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          busy={busy}
          onAdvanceAct={() => {
            arcaneAudio.play('ui_select', { volume: 0.85 });
            void runCall(() => api.advanceJourneyAct(mode));
          }}
          onConcludeVoluntarily={() => {
            arcaneAudio.play('ui_select', { volume: 0.85 });
            void runCall(() => api.concludeJourneyExpedition(mode));
          }}
        />
      )}

      {(stage === 'victory' || stage === 'defeat' || stage === 'voluntary_end') && (
        <JourneyEndScreen
          session={session}
          powersMap={powersMap}
          artifactsMap={artifactsMap}
          busy={busy}
          onNewJourney={() => {
            arcaneAudio.play('ui_select', { volume: 0.88 });
            void runCall(() => api.startNewJourney(undefined, mode));
          }}
          onStartExpeditionFromChronicle={onSwitchToExpedition}
          onBackToMenu={onBackToMenu}
        />
      )}

      {error && (
        <div className="toast-error" role="alert" data-testid="journey-error-toast">
          <span>{translatePlayerError(t, error.cause, error.key)}</span>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={t('journey.close')} onClick={() => setError(null)}>
            <CloseIcon size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
