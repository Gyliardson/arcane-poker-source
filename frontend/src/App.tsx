import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiConnectionError } from './api/client';
import { consumeOAuthError, currentWebOwner, startVisitor, turnstileSiteKey, webBuild } from './api/webAuth';
import { readWebReducedMotion, rememberWebReducedMotion } from './config/webMotion';
import { arcaneAudio } from './audio/AudioEngine';
import { useI18n } from './i18n';
import { translateConnectionError, translatePlayerError } from './i18n/playerError';
import { CloseIcon } from './components/ArcaneIcons';
import { isNewToJourneys, onboardingEnabled, readOnboarding } from './onboarding/progress';
import { CodexModal } from './components/CodexModal';
import { JourneyRestartDialog } from './components/journey/JourneyRestartDialog';
import { ConnectionThreshold } from './components/ConnectionErrorPanel';
import type { ThresholdState } from './components/candles/thresholdCandlePaint';
import { DraftScreen } from './components/DraftScreen';
import { EquipScreen } from './components/EquipScreen';
import { EventScreen } from './components/EventScreen';
import { MainMenu } from './components/MainMenu';
import type { PortalKind } from './components/menu/PortalGateArt';
import { RewardScreen } from './components/RewardScreen';
import { RunEndScreen } from './components/RunEndScreen';
import { RunTopBar } from './components/RunTopBar';
import { SettingsModal } from './components/SettingsModal';
import type {
  ActionDTO,
  BootstrapDTO,
  JourneyMode,
  JourneyOverviewDTO,
  PowerCatalogItem,
  SessionPayloadDTO,
  UserSettingsDTO,
} from './types/game';

const AiLabScreen = import.meta.env.MODE === 'web' ? null : lazy(() => import('./components/AiLabScreen').then(m => ({ default: m.AiLabScreen })));
const AudioLabScreen = import.meta.env.MODE === 'web' ? null : lazy(() => import('./components/AudioLabScreen').then(m => ({ default: m.AudioLabScreen })));
const DevArchiveModal = import.meta.env.MODE === 'web' ? null : lazy(() => import('./components/DevArchiveModal').then(m => ({ default: m.DevArchiveModal })));
const GameTable = lazy(() => import('./components/GameTable').then(m => ({ default: m.GameTable })));
const JourneyScreen = lazy(() => import('./components/JourneyScreen').then(m => ({ default: m.JourneyScreen })));
const MenuLabScreen = import.meta.env.MODE === 'web' ? null : lazy(() => import('./menulab/MenuLabScreen'));
const StrategicLabScreen = lazy(() => import('./components/StrategicLabScreen').then(m => ({ default: m.StrategicLabScreen })));
const WebAccountModal = lazy(() => import('./components/WebAccountModal').then(m => ({ default: m.WebAccountModal })));

type ViewMode =
  | 'menu'
  | 'menulab'
  | 'duel'
  | 'run'
  | 'ailab'
  | 'audiolab'
  | 'strategylab'
  | 'powers'
  | 'grimoire'
  | 'grimoire-lab'
  | 'expedition'
  | 'chronicle';

function applyAudioSettings(settings: UserSettingsDTO) {
  arcaneAudio.applyConfig({
    masterVolume: settings.master_volume ?? 0.85,
    sfxVolume: settings.sfx_volume ?? 0.90,
    ambientVolume: settings.ambient_volume ?? 0.35,
    musicVolume: settings.music_volume ?? 0.28,
    muted: Boolean(settings.muted),
  });
}

function resolveInitialViewMode(): { view: ViewMode; openDev: boolean } {
  try {
    const view = new URLSearchParams(window.location.search).get('view');
    if (view === 'lab' || view === 'strategylab') return { view: 'strategylab', openDev: false };
    if (view === 'audiolab' || view === 'audio-lab') return { view: 'audiolab', openDev: false };
    if (view === 'ailab') return { view: 'ailab', openDev: false };
    if (view === 'powers') return { view: 'powers', openDev: false };
    if (view === 'grimoire') return { view: 'grimoire', openDev: false };
    if (view === 'grimoire-lab') return { view: 'grimoire-lab', openDev: false };
    if (view === 'expedition' || view === 'journey') return { view: 'expedition', openDev: false };
    if (view === 'chronicle') return { view: 'chronicle', openDev: false };
    if (view === 'duel' || view === 'play') return { view: 'duel', openDev: false };
    if (view === 'menulab' || view === 'menu-lab') return { view: 'menulab', openDev: false };
    if (view === 'dev') return { view: 'menu', openDev: true };
  } catch {
    // ignore URL errors
  }
  return { view: 'menu', openDev: false };
}

export function App() {
  const { t } = useI18n();
  const initialRoute = useMemo(() => resolveInitialViewMode(), []);
  const qaOverlay = import.meta.env.MODE === 'qa' && window.parent !== window
    ? new URLSearchParams(window.location.search).get('qaOverlay') : null;
  const [bootstrap, setBootstrap] = useState<BootstrapDTO | null>(null);
  const [opening, setOpening] = useState<Exclude<ThresholdState, 'error'>>('loading');
  const settingsSync = useRef({
    confirmed: null as UserSettingsDTO | null,
    displayed: null as UserSettingsDTO | null,
    revision: 0,
    saving: false,
    queue: Promise.resolve(),
  });
  const [journeyOverview, setJourneyOverview] = useState<JourneyOverviewDTO | null>(null);
  const [session, setSession] = useState<SessionPayloadDTO | null>(null);
  const [sessionSeq, setSessionSeq] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>(initialRoute.view);
  const [forceNewExpedition, setForceNewExpedition] = useState(false);
  const [expeditionRestartOpen, setExpeditionRestartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<{ failure: unknown } | null>(null);
  const [classicConnectionError, setClassicConnectionError] = useState<ApiConnectionError | null>(null);
  const [codexOpen, setCodexOpen] = useState<boolean | 'rules'>(qaOverlay === 'codex');
  const [settingsOpen, setSettingsOpen] = useState(qaOverlay === 'settings');
  const [devHubOpen, setDevHubOpen] = useState(initialRoute.openDev);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const [oauthNotice, setOAuthNotice] = useState<string | null>(null);
  const [visitorEntry, setVisitorEntry] = useState<{ enter: () => void; portal?: PortalKind } | null>(null);
  const guestSettings = useRef<Partial<UserSettingsDTO>>({});
  /** Goal 07.2A: remembers whether a mode was opened from the art-direction lab so Back returns there. */
  const labOriginRef = useRef(false);

  const refreshBootstrap = useCallback(async (reportProgress?: Parameters<typeof api.bootstrap>[0]) => {
    const sync = settingsSync.current;
    const revision = sync.revision;
    const wasSaving = sync.saving;
    const b = await api.bootstrap(reportProgress);
    const ov = b.account === 'none' ? null : await api.getJourneyOverview().catch(() => null);
    if (b.local_tools === false) {
      setViewMode((view) => {
        if (b.account === 'none') return 'menu';
        if (view === 'duel') return 'grimoire';
        return view === 'expedition' || view === 'chronicle' || view === 'grimoire' ? view : 'menu';
      });
      setDevHubOpen(false);
    }
    if (!wasSaving && sync.revision === revision) {
      const settings = b.account === 'none' ? { ...b.profile.settings, ...guestSettings.current } : b.profile.settings;
      sync.confirmed = settings;
      sync.displayed = settings;
      applyAudioSettings(settings);
    }
    setBootstrap({ ...b, profile: { ...b.profile, settings: sync.displayed ?? b.profile.settings } });
    if (ov) setJourneyOverview(ov);
    if (webBuild) {
      const notice = consumeOAuthError();
      if (notice) {
        setOAuthNotice(notice);
        setAccountOpen(true);
      }
    }
    return b;
  }, []);

  const loadBootstrap = useCallback(() => {
    setError(null);
    refreshBootstrap(setOpening).catch((failure) => setError({ failure }));
  }, [refreshBootstrap]);

  useEffect(loadBootstrap, [loadBootstrap]);

  const runStage = session?.run?.stage ?? null;
  useEffect(() => {
    if (viewMode === 'expedition' || viewMode === 'chronicle') {
      return;
    }
    arcaneAudio.cancelPendingSfx();
    if (viewMode === 'ailab' || viewMode === 'audiolab') {
      void arcaneAudio.setScene('silent', 'none');
    } else if (viewMode === 'duel' || (viewMode === 'run' && runStage === 'match')) {
      void arcaneAudio.setScene('emerald', 'duel');
    } else {
      void arcaneAudio.setScene('menu', 'none');
    }
  }, [viewMode, runStage]);

  const prevStageRef = useRef<string | null>(null);
  useEffect(() => {
    if (runStage && prevStageRef.current !== null && runStage !== prevStageRef.current) {
      if (runStage === 'victory') {
        arcaneAudio.duckAmbient(1500);
        arcaneAudio.play('journey_victory', { volume: 0.96 });
      } else if (runStage === 'defeat') {
        arcaneAudio.duckAmbient(1300);
        arcaneAudio.play('journey_defeat', { volume: 0.88 });
      }
    }
    prevStageRef.current = runStage;
  }, [runStage]);

  const powersMap = useMemo(() => {
    const m: Record<string, PowerCatalogItem> = {};
    if (bootstrap) {
      for (const p of bootstrap.powers) m[p.id] = p;
    }
    return m;
  }, [bootstrap]);

  const runAction = async (fn: () => Promise<SessionPayloadDTO>, refreshBootAfter = false, confirmsTableAction = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    let received = false;
    try {
      const next = await fn();
      received = true;
      setClassicConnectionError(null);
      setSession(next);
      setSessionSeq((s) => s + 1);
      setViewMode('run');
      if (refreshBootAfter) {
        await refreshBootstrap();
      }
    } catch (failure) {
      if (confirmsTableAction && !received && failure instanceof ApiConnectionError) setClassicConnectionError(failure);
      else setError({ failure });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleNewRun = (seed?: number) => {
    arcaneAudio.unlock();
    arcaneAudio.play('ui_select', { volume: 0.82 });
    void runAction(() => api.startNewRun(seed), true);
  };
  const handleContinueRun = () => {
    arcaneAudio.unlock();
    arcaneAudio.play('ui_select', { volume: 0.82 });
    void runAction(() => api.getCurrentRun());
  };
  const handleMigrateLegacyRun = () => {
    arcaneAudio.unlock();
    arcaneAudio.play('ui_select', { volume: 0.82 });
    void runAction(() => api.migrateLegacyRun(), true);
  };
  const handlePickDraft = (powerId: string) => {
    arcaneAudio.play('reward_claim', { volume: 0.86 });
    void runAction(() => api.pickDraft(powerId));
  };
  const handleEquipStart = (powerIds: string[]) => {
    arcaneAudio.play('ui_select', { volume: 0.86 });
    void runAction(() => api.equipPowers(powerIds));
  };
  const handleMatchAction = (action: ActionDTO) => runAction(() => api.submitAction(action), false, true);
  const handleNextHand = () => {
    arcaneAudio.play('card_shuffle', { volume: 0.78 });
    void runAction(() => api.nextHand(), false, true);
  };
  const handleContinueAfterMatch = () => {
    arcaneAudio.play('ui_click', { volume: 0.8 });
    void runAction(() => api.continueAfterMatch(), true, true);
  };
  const handleReroll = () => {
    arcaneAudio.play('card_shuffle', { volume: 0.86 });
    void runAction(() => api.rerollReward());
  };
  const handleClaimReward = (powerId: string | null, replacePowerId?: string | null) => {
    arcaneAudio.play(powerId ? 'reward_claim' : 'ui_click', { volume: 0.86 });
    void runAction(() => api.claimReward(powerId, replacePowerId), true);
  };
  const handleChooseEvent = (choiceId: string, replacePowerId?: string | null) => {
    arcaneAudio.play('reward_claim', { volume: 0.86 });
    void runAction(() => api.chooseEvent(choiceId, replacePowerId));
  };

  const handleUpdateSettings = async (patch: Partial<UserSettingsDTO>) => {
    const sync = settingsSync.current;
    if (!sync.displayed) return false;

    const display = (settings: UserSettingsDTO) => {
      sync.displayed = settings;
      applyAudioSettings(settings);
      setBootstrap((prev) => prev && { ...prev, profile: { ...prev.profile, settings } });
    };

    if (bootstrap?.account === 'none') {
      guestSettings.current = { ...guestSettings.current, ...patch };
      sync.revision += 1;
      display({ ...sync.displayed, ...patch });
      return true;
    }

    const revision = ++sync.revision;
    sync.saving = true;
    display({ ...sync.displayed, ...patch });

    // The local profile is shared by all screens. Write patches in the order the player made them.
    const result = sync.queue.then(async () => {
      try {
        const updated = await api.updateSettings(patch);
        sync.confirmed = updated;
        if (revision === sync.revision) display(updated);
        return true;
      } catch (error) {
        setError({ failure: error });
        if (revision === sync.revision && sync.confirmed) display(sync.confirmed);
        return false;
      } finally {
        if (revision === sync.revision) sync.saving = false;
      }
    });
    sync.queue = result.then(() => undefined);
    return result;
  };

  const handleToggleMute = () => {
    const nextMuted = !settingsSync.current.displayed?.muted;
    void handleUpdateSettings({ muted: nextMuted });
    if (!nextMuted) {
      arcaneAudio.unlock();
      arcaneAudio.play('ui_select', { volume: 0.75 });
    }
  };

  const handleBackToMenu = async () => {
    arcaneAudio.play('ui_click', { volume: 0.75 });
    const url = new URL(window.location.href);
    if (['powers', 'grimoire', 'grimoire-lab', 'expedition', 'chronicle', 'journey', 'dev', 'audiolab', 'audio-lab', 'ailab'].includes(url.searchParams.get('view') ?? '')) {
      url.searchParams.delete('view');
      window.history.replaceState(null, '', url);
    }
    setForceNewExpedition(false);
    setClassicConnectionError(null);
    setViewMode(labOriginRef.current ? 'menulab' : 'menu');
    loadBootstrap();
  };

  const handleSwitchDuelMode = (next: 'main' | 'lab' | 'powers' | 'grimoire' | 'grimoire-lab') => {
    arcaneAudio.play('ui_click', { volume: 0.75 });
    if (['powers', 'grimoire', 'grimoire-lab'].includes(viewMode) || ['powers', 'grimoire', 'grimoire-lab'].includes(next)) {
      const url = new URL(window.location.href);
      url.searchParams.set('view', next === 'main' ? 'duel' : next);
      window.history.replaceState(null, '', url);
    }
    setViewMode(next === 'main' ? 'duel' : next === 'lab' ? 'strategylab' : next);
  };

  const openJourneyMode = (mode: JourneyMode, forceNew = false) => {
    arcaneAudio.unlock();
    arcaneAudio.play('ui_select', { volume: 0.85 });
    setForceNewExpedition(forceNew);
    if (webBuild) {
      const url = new URL(location.href);
      url.searchParams.set('view', mode);
      history.replaceState(null, '', url);
    }
    setViewMode(mode);
  };

  const enterAsVisitor = async (enter: () => void, captchaToken?: string) => {
    await startVisitor(captchaToken);
    if (Object.keys(guestSettings.current).length) {
      await api.updateSettings(guestSettings.current);
      guestSettings.current = {};
    }
    await refreshBootstrap();
    setVisitorEntry(null);
    enter();
  };

  const openPortal = (enter: () => void, portal?: PortalKind) => {
    if (bootstrap?.account !== 'none') {
      enter();
      return;
    }
    arcaneAudio.unlock();
    if (turnstileSiteKey) {
      setVisitorEntry({ enter, portal });
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    void enterAsVisitor(enter).catch((failure) => setError({ failure })).finally(() => {
      busyRef.current = false;
      setBusy(false);
    });
  };

  const animationSpeed: 'normal' | 'fast' | 'reduced' = bootstrap
    ? bootstrap.profile.settings.reduced_motion || bootstrap.profile.settings.animation_speed === 'reduced'
      ? 'reduced'
      : bootstrap.profile.settings.animation_speed === 'fast'
      ? 'fast'
      : 'normal'
    : 'normal';

  const onboardingScope = currentWebOwner();
  const onboardingSuggested = onboardingEnabled && bootstrap?.chronicles_onboarding === true
    && isNewToJourneys(journeyOverview, bootstrap?.account === 'none');
  const recommendChronicles = onboardingSuggested
    && ['ready', 'playing'].includes(readOnboarding(onboardingScope).status);

  const speedClass =
    animationSpeed === 'reduced' ? 'speed-reduced' : animationSpeed === 'fast' ? 'speed-fast' : '';
  const motionReady = bootstrap !== null;
  useEffect(() => {
    if (webBuild && motionReady) rememberWebReducedMotion(animationSpeed === 'reduced');
  }, [animationSpeed, motionReady]);

  /** Same callbacks for the official menu and the Goal 07.2A lab; `fromLab` decides where Back returns. */
  const buildMenuProps = (fromLab: boolean) => ({
    bootstrap: bootstrap as BootstrapDTO,
    journeyOverview,
    recommendChronicles,
    busy,
    onPlayExpedition: (forceNew = false) => {
      labOriginRef.current = fromLab;
      if (forceNew) {
        setExpeditionRestartOpen(true);
      } else {
        openPortal(() => openJourneyMode('expedition'), 'expedition');
      }
    },
    onPlayChronicle: () => {
      labOriginRef.current = fromLab;
      openPortal(() => openJourneyMode('chronicle', false), 'chronicle');
    },
    onPlayGrimoire: () => {
      labOriginRef.current = fromLab;
      openPortal(() => {
        arcaneAudio.unlock();
        handleSwitchDuelMode('grimoire');
      }, 'duel');
    },
    onOpenCodex: () => {
      arcaneAudio.play('ui_click', { volume: 0.75 });
      setCodexOpen(true);
    },
    onOpenSettings: () => {
      arcaneAudio.play('ui_click', { volume: 0.75 });
      setSettingsOpen(true);
    },
    onOpenDevHub: () => {
      arcaneAudio.play('ui_click', { volume: 0.75 });
      setDevHubOpen(true);
    },
    onOpenAccount: webBuild ? (trigger: HTMLButtonElement) => {
      accountTrigger.current = trigger;
      setAccountOpen(true);
    } : undefined,
  });

  if (!bootstrap) {
    return <ConnectionThreshold
      state={error ? 'error' : opening}
        motion={readWebReducedMotion() ? 'reduced' : 'normal'}
      message={error ? translatePlayerError(t, error.failure, 'app.connectionError') : t('app.connecting')}
      title={error ? undefined : 'Arcane Poker'}
      onRetry={error ? () => {
        setOpening('reconnecting');
        loadBootstrap();
      } : undefined}
    />;
  }

  const run = session?.run || null;
  const match = session?.match || null;
  const muted = Boolean(bootstrap.profile.settings.muted);
  const localTools = bootstrap.local_tools !== false;

  return (
    <div className={speedClass}>
      <Suspense fallback={<ConnectionThreshold state="loading" message={t('app.loading')} motion={animationSpeed} />}>
      {viewMode === 'menu' && <MainMenu {...buildMenuProps(false)} animationSpeed={animationSpeed} />}
      {expeditionRestartOpen && (
        <JourneyRestartDialog onCancel={() => setExpeditionRestartOpen(false)} onConfirm={() => {
          setExpeditionRestartOpen(false);
          openPortal(() => openJourneyMode('expedition', true), 'expedition');
        }} />
      )}
      {webBuild && (accountOpen || visitorEntry) && <WebAccountModal
        account={bootstrap.account}
        notice={oauthNotice}
        restoreFocus={visitorEntry ? undefined : accountTrigger}
        destinationPortal={visitorEntry?.portal}
        onPlay={visitorEntry ? (token) => enterAsVisitor(visitorEntry.enter, token) : undefined}
        onClose={() => { setAccountOpen(false); setVisitorEntry(null); setOAuthNotice(null); }}
      />}

      {MenuLabScreen && viewMode === 'menulab' && (
        <MenuLabScreen
          {...buildMenuProps(true)}
          animationSpeed={animationSpeed}
          onExitLab={() => {
            labOriginRef.current = false;
            const url = new URL(window.location.href);
            url.searchParams.delete('view');
            url.searchParams.delete('p');
            window.history.replaceState(null, '', url);
            setViewMode('menu');
          }}
        />
      )}

      {AiLabScreen && viewMode === 'ailab' && (
        <AiLabScreen
          onBack={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setViewMode('menu');
          }}
        />
      )}

      {AudioLabScreen && viewMode === 'audiolab' && <AudioLabScreen onBack={handleBackToMenu} />}

      {(viewMode === 'duel' || viewMode === 'grimoire' || viewMode === 'grimoire-lab') && (
        <StrategicLabScreen
          key={viewMode}
          mode={viewMode === 'grimoire-lab' ? 'grimoire-lab' : viewMode === 'grimoire' ? 'grimoire' : 'main'}
          animationSpeed={animationSpeed}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenCodex={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setCodexOpen(true);
          }}
          onOpenSettings={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setSettingsOpen(true);
          }}
          onSwitchMode={localTools ? handleSwitchDuelMode : undefined}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {(viewMode === 'strategylab' || viewMode === 'powers') && (
        <StrategicLabScreen
          key={viewMode}
          mode={viewMode === 'powers' ? 'powers' : 'lab'}
          animationSpeed={animationSpeed}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenCodex={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setCodexOpen(true);
          }}
          onOpenSettings={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setSettingsOpen(true);
          }}
          onSwitchMode={handleSwitchDuelMode}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {(viewMode === 'expedition' || viewMode === 'chronicle') && (
        <JourneyScreen
          key={`${viewMode}-${forceNewExpedition ? 'new' : 'res'}`}
          mode={viewMode}
          forceNew={forceNewExpedition}
          bootstrap={bootstrap}
          onboardingSuggested={onboardingSuggested}
          onboardingScope={onboardingScope}
          onOpenCodex={() => setCodexOpen('rules')}
          animationSpeed={animationSpeed}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setSettingsOpen(true);
          }}
          onSwitchToExpedition={() => openJourneyMode('expedition', false)}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {viewMode === 'run' && classicConnectionError && (
        <ConnectionThreshold
          state={busy ? 'reconnecting' : 'error'}
          motion={animationSpeed}
          message={busy ? t('app.tableReconnecting') : translateConnectionError(t, classicConnectionError, 'app.tableActionUnconfirmed')}
          onRetry={busy ? undefined : () => void runAction(() => api.getCurrentRun(), false, true)}
          onBack={handleBackToMenu}
        />
      )}

      {viewMode === 'run' && run && !classicConnectionError && (
        <>
          <RunTopBar
            run={run}
            muted={muted}
            onToggleMute={handleToggleMute}
            onOpenCodex={() => {
              arcaneAudio.play('ui_click', { volume: 0.75 });
              setCodexOpen(true);
            }}
            onOpenSettings={() => {
              arcaneAudio.play('ui_click', { volume: 0.75 });
              setSettingsOpen(true);
            }}
            onBackToMenu={handleBackToMenu}
          />

          {run.stage === 'draft' && (
            <DraftScreen run={run} powersMap={powersMap} busy={busy} onPick={handlePickDraft} />
          )}

          {run.stage === 'equip' && (
            <EquipScreen run={run} powersMap={powersMap} busy={busy} onStartMatch={handleEquipStart} />
          )}

          {run.stage === 'match' && match && (
            <GameTable
              run={run}
              match={match}
              stepEvents={session?.step_events || []}
              sessionSeq={sessionSeq}
              animationSpeed={animationSpeed}
              opponentAi={session?.opponent_ai || null}
              powersMap={powersMap}
              busy={busy}
              actionError={error ? translatePlayerError(t, error.failure) : null}
              onAction={handleMatchAction}
              onNextHand={handleNextHand}
              onContinueAfterMatch={handleContinueAfterMatch}
            />
          )}

          {run.stage === 'reward' && (
            <RewardScreen
              run={run}
              powersMap={powersMap}
              busy={busy}
              onReroll={handleReroll}
              onClaim={handleClaimReward}
            />
          )}

          {run.stage === 'event' && (
            <EventScreen run={run} powersMap={powersMap} busy={busy} onChoose={handleChooseEvent} />
          )}

          {(run.stage === 'victory' || run.stage === 'defeat') && (
            <RunEndScreen
              run={run}
              bootstrap={bootstrap}
              powersMap={powersMap}
              onNewRun={() => handleNewRun(undefined)}
              onMainMenu={handleBackToMenu}
            />
          )}
        </>
      )}

      {DevArchiveModal && localTools && devHubOpen && (
        <DevArchiveModal
          bootstrap={bootstrap}
          busy={busy}
          onClose={() => setDevHubOpen(false)}
          onNewClassicRun={handleNewRun}
          onContinueClassicRun={handleContinueRun}
          onMigrateLegacyRun={handleMigrateLegacyRun}
          onPlayMainDuel={() => {
            arcaneAudio.unlock();
            arcaneAudio.play('ui_select', { volume: 0.85 });
            setViewMode('duel');
          }}
          onOpenAiLab={() => {
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setViewMode('ailab');
          }}
          onOpenStrategicLab={() => {
            arcaneAudio.unlock();
            arcaneAudio.play('ui_select', { volume: 0.82 });
            setViewMode('strategylab');
          }}
          onOpenAudioLab={() => {
            arcaneAudio.unlock();
            arcaneAudio.play('ui_click', { volume: 0.75 });
            setViewMode('audiolab');
          }}
        />
      )}
      </Suspense>

      {codexOpen && <CodexModal bootstrap={bootstrap} initialTab={codexOpen === 'rules' ? 'rules' : 'powers'} onClose={() => setCodexOpen(false)} />}

      {settingsOpen && (
        <SettingsModal
          settings={bootstrap.profile.settings}
          profileIssue={Boolean(bootstrap.profile_issue)}
          incompatibleModels={bootstrap.incompatible_ai_models}
          localTools={localTools}
          onUpdate={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {error && (
        <div className="toast-error" role="alert" data-testid="error-toast">
          <span>{translatePlayerError(t, error.failure)}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setError(null)}
            aria-label={t('app.closeNotice')}
          >
            <CloseIcon size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
