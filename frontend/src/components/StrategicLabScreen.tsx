import { ModalOverlay } from './ModalOverlay';
import { useI18n } from '../i18n';
import { PlayerMessageError, translateConnectionError, translatePlayerError } from '../i18n/playerError';
import { phaseName, powerName, powerCopy } from '../i18n/gameText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiConnectionError } from '../api/client';
import { mark, qaRetry } from '../api/qaTelemetry';
import { arcaneAudio } from '../audio/AudioEngine';
import type {
  ActionDTO,
  ConcentrateMode,
  GrimoireCatalog,
  LabCatalogDTO,
  LabSessionPayloadDTO,
  LabTelemetrySummaryDTO,
  PowerCatalogItem,
  PowerLabConditionDTO,
  PowerLabStart,
  RunDTO,
} from '../types/game';
import {
  BrandCrestIcon,
  ChevronsRightIcon,
  CloseIcon,
  CodexIcon,
  LabChartIcon,
  MenuIcon,
  PlayIcon,
  RerollIcon,
  SettingsIcon,
  SparkIcon,
  SwordCrossIcon,
  VolumeMuteIcon,
  VolumeOnIcon,
} from './ArcaneIcons';
import { ConnectionErrorPanel, ConnectionThreshold } from './ConnectionErrorPanel';
import { GameTable } from './GameTable';
import { CodexPhaseRail } from './codex/CodexRulesFolio';
import { GrimoireSetup } from './GrimoireSetup';
import { PowerLabSetup } from './PowerLabSetup';
import { PowerSigil } from './PowerSigil';

interface Props {
  /** 'main' = clean approved 5-phase experience; 'lab' = separated comparative/diagnostic lab. */
  mode?: 'main' | 'lab' | 'powers' | 'grimoire' | 'grimoire-lab';
  animationSpeed: 'normal' | 'fast' | 'reduced';
  muted: boolean;
  onToggleMute: () => void;
  onOpenCodex?: () => void;
  onOpenSettings: () => void;
  onSwitchMode?: (next: 'main' | 'lab' | 'powers' | 'grimoire' | 'grimoire-lab') => void;
  onBackToMenu: () => void;
}

const CANONICAL_MAIN_VARIANT_ID = 'hybrid_5p_6c';
const concentrateModes = ['once', 'capacity', 'spend_focus'] as const;

export const StrategicLabScreen: React.FC<Props> = ({
  mode = 'lab',
  animationSpeed,
  muted,
  onToggleMute,
  onOpenCodex,
  onOpenSettings,
  onSwitchMode,
  onBackToMenu,
}) => {
  const { t, locale, formatNumber } = useI18n();
  const rate = (value: number, digits: number) => formatNumber(value, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits });
  const isGrimoireLab = mode === 'grimoire-lab';
  const isGrimoireMode = mode === 'grimoire' || isGrimoireLab;
  const isMainMode = mode === 'main' || isGrimoireMode;
  const isPowerMode = mode === 'powers';
  const surface = isGrimoireMode ? 'grimoire' : isPowerMode ? 'powers' : isMainMode ? 'duel' : 'lab';
  const usesOwnCatalog = isPowerMode || isGrimoireMode;
  const [grimoireCatalog, setGrimoireCatalog] = useState<GrimoireCatalog | null>(null);
  const [powerConditions, setPowerConditions] = useState<PowerLabConditionDTO[] | null>(null);
  const [catalog, setCatalog] = useState<LabCatalogDTO | null>(null);
  const [session, setSession] = useState<LabSessionPayloadDTO | null>(null);
  const [sessionSeq, setSessionSeq] = useState(0);
  const [telemetry, setTelemetry] = useState<LabTelemetrySummaryDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
  const error = failure ? translatePlayerError(t, failure.cause) : null;
  const [connectionFailure, setConnectionFailure] = useState<{ cause: unknown } | null>(null);
  const [actionUnconfirmed, setActionUnconfirmed] = useState(false);
  const connectionError = connectionFailure
    ? translateConnectionError(t, connectionFailure.cause, actionUnconfirmed ? 'app.tableActionUnconfirmed' : 'duel.sessionUnavailable')
    : null;
  const inFlight = useRef(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [setupOpen, setSetupOpen] = useState(() => import.meta.env.MODE === 'qa'
    && window.parent !== window && isGrimoireMode
    && new URLSearchParams(location.search).get('qaOverlay') === 'grimoire-setup');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [showAdvancedVariants, setShowAdvancedVariants] = useState(false);

  // Draft setup form state (used cleanly in both Main Duel Grimoire Prep and Lab Setup)
  const [formVariantId, setFormVariantId] = useState(CANONICAL_MAIN_VARIANT_ID);
  const [formScenarioId, setFormScenarioId] = useState('random_free');
  const [formSeed, setFormSeed] = useState('6247496');
  const [formPowers, setFormPowers] = useState<string[]>(['pressagio', 'transmutacao', 'escudo_arcano']);
  const [formOppArch, setFormOppArch] = useState('calculista');
  const [formOppPolicy, setFormOppPolicy] = useState('heuristic');
  const [formMatchFormat, setFormMatchFormat] = useState<number>(2);
  const [formRecovery, setFormRecovery] = useState<number | null>(null);
  const [formArcanaCapacity, setFormArcanaCapacity] = useState(5);
  const [formConcentrate, setFormConcentrate] = useState<ConcentrateMode>('once');
  const [formRevealIdx, setFormRevealIdx] = useState<string>('default');
  const [formCapMode, setFormCapMode] = useState<string>('default');
  const [formSingleUse, setFormSingleUse] = useState(false);
  const [formSealedExc, setFormSealedExc] = useState<boolean>(false);

  const syncFormFromSession = useCallback((payload: LabSessionPayloadDTO) => {
    if (!payload.config) return;
    setFormVariantId(payload.config.variant_id);
    setFormScenarioId(payload.config.scenario_id);
    setFormSeed(String(payload.config.seed ?? 6247496));
    setFormPowers(payload.config.p0_powers);
    setFormOppArch(payload.config.opponent_archetype);
    setFormOppPolicy(payload.config.opponent_policy_id);
    setFormMatchFormat(payload.config.hands_to_win_match);
    setFormRecovery(payload.variant?.arcana_recovery ?? null);
    setFormArcanaCapacity(payload.variant?.max_arcana ?? 5);
    setFormConcentrate(payload.variant?.concentrate_mode ?? 'once');
    if (payload.config.sealed_reveal_phase_index === -999) {
      setFormRevealIdx('default');
    } else if (payload.config.sealed_reveal_phase_index === null) {
      setFormRevealIdx('none');
    } else {
      setFormRevealIdx(String(payload.config.sealed_reveal_phase_index));
    }
    if (payload.config.max_powers_per_hand === -999) {
      setFormCapMode('default');
    } else if (payload.config.max_powers_per_hand === null) {
      setFormCapMode('none');
    } else {
      setFormCapMode(String(payload.config.max_powers_per_hand));
    }
    setFormSealedExc(Boolean(payload.config.allow_sealed_power_exception));
    setFormSingleUse(Boolean(payload.config.single_use_powers_per_hand));
  }, []);

  const retryObservation = useRef<string | undefined>(undefined);

  function finishRetry(success: boolean) {
    if (import.meta.env.ARCANE_ANALYTICS && retryObservation.current) {
      mark('reconnect', 'combat', success ? 'ok' : 'failed', undefined, retryObservation.current);
      retryObservation.current = undefined;
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cat, cur, powers, grimoire] = await Promise.all([
          usesOwnCatalog ? Promise.resolve(null) : api.getLabCatalog(),
          api.getDuelSession(surface),
          isPowerMode ? api.getPowerLabCatalog() : Promise.resolve(null),
          isGrimoireMode ? api.getGrimoireCatalog() : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if ((!usesOwnCatalog && !Array.isArray(cat?.variants)) || (isPowerMode && !powers?.conditions.length) ||
            (isGrimoireMode && !grimoire?.rivals.length) || typeof cur.active !== 'boolean') {
          throw new ApiConnectionError('duel.sessionUnavailable');
        }
        setCatalog(cat);
        setPowerConditions(powers?.conditions ?? null);
        setGrimoireCatalog(grimoire);
        setActionUnconfirmed(false);

        if (cur.active && cur.match) {
          setSession(cur);
          setSessionSeq((s) => s + 1);
          syncFormFromSession(cur);
        } else if (usesOwnCatalog) {
          setSession(cur);
          setSetupOpen(true);
        } else {
          const started = isMainMode
            ? await api.startDuel({ seed: Math.floor(100000 + Math.random() * 8999999) })
            : await api.startLabSession({ variant_id: CANONICAL_MAIN_VARIANT_ID });
          if (cancelled) return;
          if (!started.active || !started.match || !started.variant) {
            throw new ApiConnectionError('duel.startFailed');
          }
          setSession(started);
          setSessionSeq((s) => s + 1);
          syncFormFromSession(started);
        }
        finishRetry(true);
      } catch (e: any) {
        if (!cancelled) {
          finishRetry(false);
          setConnectionFailure({ cause: e });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAttempt, isMainMode, isPowerMode, isGrimoireMode, surface, syncFormFromSession, usesOwnCatalog]);

  const retryConnection = () => {
    if (import.meta.env.ARCANE_ANALYTICS && isGrimoireMode) {
      retryObservation.current = qaRetry();
      mark('reconnect', 'combat', 'started', undefined, retryObservation.current);
    }
    setConnectionFailure(null);
    setSession(null);
    setLoadAttempt((attempt) => attempt + 1);
  };

  const runLabCall = async (fn: () => Promise<LabSessionPayloadDTO>, confirmsTableAction = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const next = await fn();
      setSession(next);
      setSessionSeq((s) => s + 1);
      syncFormFromSession(next);
    } catch (e: any) {
      if (e instanceof ApiConnectionError) {
        setActionUnconfirmed(confirmsTableAction);
        setConnectionFailure({ cause: e });
      } else setFailure({ cause: e });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const handleOpenTelemetry = async () => {
    arcaneAudio.play('ui_click', { volume: 0.72 });
    try {
      const sum = await api.getLabTelemetry();
      setTelemetry(sum);
      setTelemetryOpen(true);
    } catch (e: any) {
      setFailure({ cause: e });
    }
  };

  const handleApplyScenarioDefaults = (scenarioId: string) => {
    setFormScenarioId(scenarioId);
    const sc = catalog?.scenarios.find((s) => s.scenario_id === scenarioId);
    if (sc) {
      setFormSeed(String(sc.default_seed));
      setFormPowers(sc.recommended_p0_powers);
      setFormOppArch(sc.recommended_opponent_archetype);
    }
  };

  const handleTogglePower = (pid: string) => {
    setFormPowers((prev) => {
      if (prev.includes(pid)) {
        return prev.filter((x) => x !== pid);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), pid];
      }
      return [...prev, pid];
    });
  };

  const handleStartConfigured = () => {
    if (formPowers.length !== 3) {
      setFailure({ cause: new PlayerMessageError('duel.chooseThree') });
      return;
    }
    const parsedSeed = /^\d+$/.test(formSeed.trim()) ? parseInt(formSeed.trim(), 10) : undefined;
    setSetupOpen(false);
    arcaneAudio.play('ui_select', { volume: 0.85 });

    if (isMainMode) {
      void runLabCall(() =>
        api.startDuel({
          seed: parsedSeed,
          p0_powers: formPowers,
          opponent_archetype: formOppArch,
        }),
      );
      return;
    }

    const revealOverride =
      formRevealIdx === 'default'
        ? -999
        : formRevealIdx === 'none'
        ? null
        : parseInt(formRevealIdx, 10);
    const capOverride =
      formCapMode === 'default'
        ? -999
        : formCapMode === 'none'
        ? null
        : parseInt(formCapMode, 10);

    void runLabCall(() =>
      api.startLabSession({
        variant_id: formVariantId,
        scenario_id: formScenarioId,
        seed: parsedSeed,
        p0_powers: formPowers,
        opponent_archetype: formOppArch,
        opponent_policy_id: formOppPolicy,
        sealed_reveal_phase_index: revealOverride,
        max_powers_per_hand: capOverride,
        single_use_powers_per_hand: formSingleUse,
        allow_sealed_power_exception: formSealedExc,
        hands_to_win_match: formMatchFormat,
        ...(selectedFormVariant?.composition_mode === 'exact_2_plus_3' && {
          arcana_recovery: formRecovery,
          max_arcana: formArcanaCapacity,
          concentrate_mode: formConcentrate,
        }),
      }),
    );
  };

  const handleQuickNewDuel = () => {
    arcaneAudio.play('card_shuffle', { volume: 0.82 });
    const nextSeed = Math.floor(100000 + Math.random() * 8999999);
    void runLabCall(() =>
      api.startDuel({
        seed: nextSeed,
        p0_powers: session?.config?.p0_powers,
        opponent_archetype: session?.config?.opponent_archetype,
      }),
    );
  };

  const powersMap = useMemo(() => {
    const m: Record<string, PowerCatalogItem> = {};
    const list = session?.powers_catalog?.length ? session.powers_catalog : catalog?.powers || [];
    for (const p of list) m[p.id] = p;
    return m;
  }, [session?.powers_catalog, catalog?.powers]);

  const syntheticRun: RunDTO | null = useMemo(() => {
    if (!session?.encounter_meta || !session.config || !session.variant) return null;
    const em = session.encounter_meta;
    return {
      run_id: `${isMainMode ? 'duel' : 'lab'}-${session.config.variant_id}`,
      run_seed: session.config.seed ?? 0,
      rules_version: session.match?.rules_version ?? '',
      stage: 'match',
      lives: 3,
      max_lives: 3,
      rerolls_remaining: 0,
      encounter_index: 0,
      encounter_number: 1,
      total_encounters: 1,
      current_act: 1,
      current_encounter: {
        enemy_id: em.enemy_id,
        name: t('lab.rivalName', { archetype: t('content.archetype.' + em.archetype.id + '.name', {}, em.archetype.name) }),
        title: em.title,
        act: 1,
        encounter_index: 0,
        is_boss: false,
        archetype: em.archetype,
        scouted_powers: session.match?.opponent.known_powers || [],
        total_equipped_count: em.total_equipped_count,
        modifier: em.modifier,
        flavor: session.variant.description,
      },
      encounters_overview: [],
      grimoire: session.config.p0_powers,
      grimoire_max_size: isGrimoireMode ? 6 : 3,
      equipped_powers: session.match?.me.equipped_powers ?? session.config.p0_powers,
      equipped_slots: isGrimoireMode ? 4 : 3,
      draft_stage: 3,
      current_offer: [],
      current_event: null,
      boss_attempts: 0,
      encounters_won: 0,
      encounters_lost: 0,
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
  }, [session, isMainMode, isGrimoireMode, t]);

  const primaryVariants = useMemo(
    () => (catalog?.variants || []).filter((v) => v.category !== 'controlled_comparison'),
    [catalog],
  );
  const advancedVariants = useMemo(
    () => (catalog?.variants || []).filter((v) => v.category === 'controlled_comparison'),
    [catalog],
  );
  const selectedFormVariant = useMemo(
    () => catalog?.variants.find((v) => v.variant_id === formVariantId) || null,
    [catalog, formVariantId],
  );

  if (connectionError) {
    return <ConnectionErrorPanel message={connectionError} onRetry={retryConnection} onBack={onBackToMenu} motion={animationSpeed} />;
  }
  if (actionUnconfirmed && !session) {
    return <ConnectionThreshold state="reconnecting" message={t('app.tableReconnecting')} motion={animationSpeed} />;
  }

  const powerSetup = (close: () => void) => powerConditions && (
    <PowerLabSetup
      conditions={powerConditions}
      config={session?.config}
      busy={busy}
      error={error}
      onClose={close}
      onControl={() => onSwitchMode?.('main')}
      onStart={(options: PowerLabStart) => void runLabCall(async () => {
        const started = await api.startPowerLab(options);
        setSetupOpen(false);
        return started;
      })}
    />
  );
  const grimoireSetup = (close: () => void) => grimoireCatalog && (
    <GrimoireSetup catalog={grimoireCatalog} config={session?.config} busy={busy} error={error}
      snapshotIssue={session?.snapshot_issue} labMode={isGrimoireLab}
      onClose={close} onControl={() => onSwitchMode?.('powers')}
      onStart={(options) => void runLabCall(async () => {
        const started = await api.startGrimoire(options, Boolean(session?.snapshot_issue));
        setSetupOpen(false);
        return started;
      })} />
  );

  if (usesOwnCatalog && session && !session.active) {
    return <div className={`menu-screen speed-${animationSpeed}`}>
      {isGrimoireMode ? grimoireSetup(onBackToMenu) : powerSetup(onBackToMenu)}
    </div>;
  }

  if ((!usesOwnCatalog && !catalog) || !session || !session.match || !syntheticRun || !session.variant) {
    return (
      <div className="menu-screen" data-testid={isMainMode ? 'main-duel-loading' : 'strategic-lab-loading'}>
        <div className="pixel-panel" role="status">
          {isMainMode ? t('duel.loading') : t('duel.labLoading')}
        </div>
      </div>
    );
  }

  const currentMatch = session.match;
  const activeRules = session.variant;
  const legacyRules = currentMatch.rules_version.startsWith('lab-p01:');
  const grimoireProfile = grimoireCatalog?.profiles.find(({ id }) => id === session.config?.power_condition);

  return (
    <div
      className={isMainMode ? `main-duel-root${isGrimoireMode ? ' power-lab-root grimoire-root' : ''}` : `strategic-lab-root${isPowerMode ? ' power-lab-root' : ''}`}
      data-testid={isPowerMode ? 'power-lab-screen' : isMainMode ? 'main-duel-screen' : 'strategic-lab-screen'}
    >
      {/* === CLEAN PRIMARY DUEL TOP BAR vs SEPARATED LAB TOP BAR === */}
      {isMainMode ? (
        <header className="run-topbar duel-topbar" data-testid="duel-topbar">
          <div className="topbar-left">
            <div className="topbar-logo">
              <BrandCrestIcon size={32} className="topbar-crest-img" />
              <div className="topbar-title-stack">
                <span>ARCANE</span>
                <span>POKER</span>
              </div>
            </div>

            <div className="topbar-act-plaque duel-format-plaque" title={grimoireProfile ? t('lab.profile.' + grimoireProfile.id, {}, grimoireProfile.name) : t('duel.plaqueHint')}>
              <span className="topbar-act-main">{isGrimoireMode ? t('duel.strategic') : t('duel.arcane')}</span>
              <span className="topbar-act-sub">{isGrimoireLab
                ? t('lab.profilePowerCount', { count: session.powers_catalog.length, version: currentMatch.investida_v2 ? 'V2' : 'V1' })
                : isGrimoireMode
                ? t('duel.plaqueGrimoire')
                : t('duel.plaque')}</span>
            </div>

            {session.config?.seed !== undefined && (!isGrimoireMode || isGrimoireLab) && (
              <span className="topbar-meta-chip seed tabular-nums" data-testid="duel-seed-chip">
                {isGrimoireLab ? t('duel.publicSeed') : t('duel.seed')} #{session.config.seed}
              </span>
            )}
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-btn"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.72 });
                setSetupOpen(true);
              }}
              data-testid="btn-duel-grimoire"
            >
              <SwordCrossIcon size={15} />
              <span>{t('duel.grimoire')}</span>
            </button>

            <button
              type="button"
              className="topbar-btn"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.72 });
                setRulesOpen(true);
              }}
              data-testid="btn-duel-rules"
            >
              <CodexIcon size={15} />
              <span>{t('duel.rules')}</span>
            </button>

            <button
              type="button"
              className="topbar-btn"
              disabled={busy}
              onClick={isGrimoireMode ? () => setSetupOpen(true) : handleQuickNewDuel}
              title={t('duel.newHint')}
              data-testid="btn-duel-new"
            >
              <RerollIcon size={15} />
              <span>{t('duel.new')}</span>
            </button>

            <button
              type="button"
              className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
              onClick={onToggleMute}
              aria-label={muted ? t('duel.unmute') : t('duel.mute')}
              aria-pressed={muted}
              data-testid="btn-toggle-mute"
            >
              {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
            </button>

            <button type="button" className="topbar-btn" onClick={onOpenSettings}>
              <SettingsIcon size={15} />
              <span>{t('duel.options')}</span>
            </button>

            <button
              type="button"
              className="topbar-btn topbar-btn-icon"
              onClick={onBackToMenu}
              title={t('duel.menuHint')}
              aria-label={t('duel.menu')}
              data-testid="btn-duel-menu"
            >
              <MenuIcon size={15} />
            </button>
          </div>
        </header>
      ) : (
        <header className="run-topbar lab-topbar" data-testid="lab-topbar">
          <div className="topbar-left">
            <div className="topbar-logo">
              <BrandCrestIcon size={32} className="topbar-crest-img" />
              <div className="topbar-title-stack">
                <span>ARCANE</span>
                <span>LAB</span>
              </div>
            </div>

            <span className="lab-badge-chip" title={t('lab.experiment')}>
              <SparkIcon size={12} />
              <span data-testid="lab-rules-generation">{isPowerMode ? 'P03.2A' : legacyRules ? t('lab.rulesP01') : t('lab.rulesP02')}</span>
            </span>

            {session.config?.seed !== undefined && (
              <span className="topbar-meta-chip seed tabular-nums" data-testid="lab-seed-chip">
                {isPowerMode ? t('duel.publicSeed') : t('duel.seed')} #{session.config.seed}
              </span>
            )}
          </div>

          {isPowerMode ? (
            <span className="topbar-meta-chip">{t('lab.variant.' + session.variant.variant_id + '.name', {}, session.variant.name)}</span>
          ) : <div className="lab-variant-pills" role="group" aria-label={t('lab.switchVariant')}>
            {primaryVariants.map((v) => (
              <button
                key={v.variant_id}
                type="button"
                disabled={busy}
                className={`lab-variant-pill ${session.variant?.variant_id === v.variant_id ? 'active' : ''}`}
                onClick={() => {
                  arcaneAudio.play('ui_select', { volume: 0.78 });
                  void runLabCall(() => api.switchLabVariant(v.variant_id));
                }}
                title={v.rules_summary}
                data-testid={`lab-quick-variant-${v.variant_id}`}
              >
                {t('lab.variant.' + v.variant_id + '.short_label', {}, v.short_label)}
              </button>
            ))}
          </div>}

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-btn"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.72 });
                setSetupOpen(true);
              }}
              data-testid="btn-lab-setup"
            >
              <SparkIcon size={14} />
              <span>{t('lab.configure')}</span>
            </button>

            <button
              type="button"
              className="topbar-btn"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.72 });
                setRulesOpen(true);
              }}
              data-testid="btn-lab-rules"
            >
              <CodexIcon size={14} />
              <span>{isPowerMode ? t('lab.codex') : t('duel.rules')}</span>
            </button>

            {!isPowerMode && <button
              type="button"
              className="topbar-btn"
              onClick={() => void handleOpenTelemetry()}
              data-testid="btn-lab-telemetry"
            >
              <LabChartIcon size={14} />
              <span>{t('lab.telemetry')}</span>
            </button>}

            {!isPowerMode && <button
              type="button"
              className="topbar-btn"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('card_shuffle', { volume: 0.8 });
                void runLabCall(() => api.restartLabSession());
              }}
              title={t('lab.resetHint')}
              data-testid="btn-lab-restart"
            >
              <RerollIcon size={14} />
              <span>{t('lab.reset')}</span>
            </button>}

            <button
              type="button"
              className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
              onClick={onToggleMute}
              aria-label={muted ? t('duel.unmute') : t('duel.mute')}
              aria-pressed={muted}
              data-testid="btn-toggle-mute"
            >
              {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
            </button>

            <button type="button" className="topbar-btn" onClick={onOpenSettings}>
              <SettingsIcon size={14} />
              <span>{t('duel.options')}</span>
            </button>

            <button
              type="button"
              className="topbar-btn topbar-btn-icon"
              onClick={onBackToMenu}
              title={t('duel.menuHint')}
              aria-label={t('duel.menu')}
              data-testid="btn-lab-menu"
            >
              <MenuIcon size={15} />
            </button>
          </div>
        </header>
      )}

      {/* === EVOLVED DUEL TABLE === */}
      <GameTable
        run={syntheticRun}
        match={currentMatch}
        stepEvents={session.step_events || []}
        sessionSeq={sessionSeq}
        animationSpeed={animationSpeed}
        opponentAi={session.opponent_ai}
        powersMap={powersMap}
        busy={busy}
        presentationMode={isMainMode ? 'main' : 'lab'}
        allowFinalVerdictReview={!isMainMode}
        actionError={error}
        onAction={(act: ActionDTO) => void runLabCall(() => api.submitDuelAction(surface, act, session.decision_token), true)}
        onNextHand={(reservePower) => {
          arcaneAudio.play('card_shuffle', { volume: 0.78 });
          const token = isGrimoireMode ? session.grimoire_token : session.decision_token;
          void runLabCall(() => api.nextDuelHand(surface, currentMatch.hand_number, token, reservePower), true);
        }}
        onContinueAfterMatch={() => {
          arcaneAudio.play('ui_click', { volume: 0.75 });
          if (isMainMode && !isGrimoireMode) {
            handleQuickNewDuel();
          } else {
            setSetupOpen(true);
          }
        }}
        continueMatchLabel={isGrimoireMode ? t('duel.next') : isMainMode ? t('duel.nextArcane') : t('duel.nextLab')}
      />

      {/* === MODAL: GRIMÓRIO & RIVAL (Main Mode) OR CONFIGURAR ENSAIO (Lab Mode) === */}
      {setupOpen && isPowerMode && powerSetup(() => setSetupOpen(false))}
      {setupOpen && isGrimoireMode && grimoireSetup(() => setSetupOpen(false))}
      {setupOpen && catalog && !isPowerMode && (
        <ModalOverlay
          aria-labelledby="lab-setup-title"
          onDismiss={() => {
            arcaneAudio.play('ui_cancel', { volume: 0.65 });
            setSetupOpen(false);
          }}
          dismissOnBackdrop
          data-testid={isMainMode ? 'duel-setup-modal' : 'lab-setup-modal'}
        >
          <div className="modal-card lab-setup-modal anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 id="lab-setup-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>
                  {isMainMode ? t('lab.prepare') : t('lab.configureTrial')}
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {isMainMode
                    ? t('lab.mainHelp')
                    : t('lab.trialHelp')}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSetupOpen(false)}>
                <CloseIcon size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {!isMainMode && (
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 6 }}>
                    {t('lab.variantStep')}
                  </div>
                  <div className="lab-variants-grid">
                    {primaryVariants.map((v) => (
                      <button
                        key={v.variant_id}
                        type="button"
                        className={`lab-variant-card ${formVariantId === v.variant_id ? 'selected' : ''}`}
                        onClick={() => setFormVariantId(v.variant_id)}
                        data-testid={`lab-select-variant-${v.variant_id}`}
                      >
                        <strong style={{ color: 'var(--gold-spec)', fontSize: '0.88rem' }}>{t('lab.variant.' + v.variant_id + '.name', {}, v.name)}</strong>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-soft)', lineHeight: 1.35 }}>
                          {t('lab.variant.' + v.variant_id + '.description', {}, v.description)}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowAdvancedVariants((x) => !x)}
                      data-testid="btn-toggle-advanced-variants"
                    >
                      {showAdvancedVariants
                        ? t('lab.hideAdvanced')
                        : t('lab.showAdvanced')}
                    </button>
                    {showAdvancedVariants && (
                      <div className="lab-variants-grid" style={{ marginTop: 8, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                        {advancedVariants.map((v) => (
                          <button
                            key={v.variant_id}
                            type="button"
                            className={`lab-variant-card ${formVariantId === v.variant_id ? 'selected' : ''}`}
                            onClick={() => setFormVariantId(v.variant_id)}
                            data-testid={`lab-select-variant-${v.variant_id}`}
                          >
                            <strong style={{ color: 'var(--cyan-bright)', fontSize: '0.84rem' }}>{t('lab.variant.' + v.variant_id + '.name', {}, v.name)}</strong>
                            <span style={{ fontSize: '0.73rem', color: 'var(--text-soft)', lineHeight: 1.35 }}>
                              {t('lab.variant.' + v.variant_id + '.description', {}, v.description)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                {!isMainMode && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 4 }}>
                      {t('lab.scenario')}
                    </label>
                    <select
                      className="arcane-select"
                      style={{ width: '100%' }}
                      value={formScenarioId}
                      onChange={(e) => handleApplyScenarioDefaults(e.target.value)}
                      data-testid="lab-select-scenario"
                    >
                      {catalog.scenarios.map((s) => (
                        <option key={s.scenario_id} value={s.scenario_id}>
                          {t('lab.scenario.' + s.scenario_id + '.name', {}, s.name)}
                        </option>
                      ))}
                    </select>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      {t('lab.scenario.' + formScenarioId + '.description', {}, catalog.scenarios.find((s) => s.scenario_id === formScenarioId)?.description ?? '')}
                    </div>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 4 }}>
                    {isMainMode ? t('lab.duelSeed') : t('lab.seedFormat')}
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="arcane-select"
                      style={{ flex: 1 }}
                      value={formSeed}
                      onChange={(e) => setFormSeed(e.target.value)}
                      data-testid="lab-input-seed"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setFormSeed(String(Math.floor(100000 + Math.random() * 8999999)))}
                      title={t('lab.randomHint')}
                    >
                      {t('lab.random')}
                    </button>
                  </div>
                  {!isMainMode && (
                    <div className="lab-match-formats">
                      {[3, 2, 1].map((wins) => (
                        <button
                          key={wins}
                          type="button"
                          aria-pressed={formMatchFormat === wins}
                          className={`btn btn-sm ${formMatchFormat === wins ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setFormMatchFormat(wins)}
                        >
                          {wins === 1 ? t('lab.single') : t('lab.bestOf', { count: wins * 2 - 1 })}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 4 }}>
                    {isMainMode ? t('lab.rival') : t('lab.rivalPolicy')}
                  </label>
                  <select
                    className="arcane-select"
                    style={{ width: '100%', marginBottom: isMainMode ? 0 : 6 }}
                    value={formOppArch}
                    onChange={(e) => setFormOppArch(e.target.value)}
                    data-testid="lab-select-archetype"
                  >
                    {catalog.archetypes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {t('lab.archetypeLine', { name: t('content.archetype.' + a.id + '.name', {}, a.name), title: t('content.archetype.' + a.id + '.title', {}, a.title) })}
                      </option>
                    ))}
                  </select>
                  {!isMainMode && (
                    <select
                      className="arcane-select"
                      style={{ width: '100%' }}
                      value={formOppPolicy}
                      onChange={(e) => setFormOppPolicy(e.target.value)}
                      data-testid="lab-select-policy"
                    >
                      {catalog.policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {t('lab.policy.' + p.id, {}, p.name)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 6 }}>
                  {t(isMainMode ? 'lab.combatGrimoire' : 'lab.equipped', { count: formPowers.length })}
                </div>
                <div className="lab-powers-picker">
                  {catalog.powers.map((pw) => {
                    const active = formPowers.includes(pw.id);
                    return (
                      <button
                        key={pw.id}
                        type="button"
                        className={`lab-power-chip ${active ? 'selected' : ''}`}
                        onClick={() => handleTogglePower(pw.id)}
                        title={t('lab.spellHint', { spell: powerName(t, pw), cost: pw.base_cost, summary: powerCopy(t, pw, 'summary') })}
                        data-testid={`lab-power-pick-${pw.id}`}
                      >
                        <PowerSigil powerId={pw.id} size={16} />
                        <span>
                          {t('grimoire.powerCost', { power: powerName(t, pw), cost: pw.base_cost })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isMainMode && selectedFormVariant && selectedFormVariant.composition_mode === 'exact_2_plus_3' && (
                <>
                <div className="pixel-panel-inset lab-economy-fields">
                  <label>
                    {t('lab.recovery')}
                    <select className="arcane-select" value={formRecovery ?? 'reset'}
                      onChange={(e) => setFormRecovery(e.target.value === 'reset' ? null : Number(e.target.value))}>
                      <option value="reset">{t('lab.resetBalance')}</option>
                      {[0, 1, 2, 3, 4, 5].map((gain) => <option key={gain} value={gain}>{t('lab.recover', { gain })}</option>)}
                    </select>
                  </label>
                  <label>
                    {t('lab.capacity')}
                    <select className="arcane-select" value={formArcanaCapacity}
                      onChange={(e) => setFormArcanaCapacity(Number(e.target.value))}>
                      {[4, 5, 6].map((capacity) => <option key={capacity} value={capacity}>{capacity}</option>)}
                    </select>
                  </label>
                  <label>
                    {t('lab.concentrate')}
                    <select className="arcane-select" value={formConcentrate}
                      onChange={(e) => setFormConcentrate(e.target.value as ConcentrateMode)}>
                      {concentrateModes.map(id => <option key={id} value={id}>{t('lab.concentrateMode.' + id)}</option>)}
                    </select>
                  </label>
                </div>
                <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--cyan-bright)', fontWeight: 700, marginBottom: 8 }}>
                    {t('lab.sealedAndLimits')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-soft)', marginBottom: 4 }}>
                        {t('lab.sealOpening')}
                      </label>
                      <select
                        className="arcane-select"
                        style={{ width: '100%' }}
                        value={formRevealIdx}
                        onChange={(e) => setFormRevealIdx(e.target.value)}
                        data-testid="lab-select-reveal-phase"
                      >
                        <option value="default">{t('lab.sealDefault')}</option>
                        {selectedFormVariant.phases.map((ph, idx) => (
                          <option key={ph.id} value={String(idx)}>
                            {idx === 0 ? t('lab.openAtStart', { phase: phaseName(t, ph.id, ph.label) }) : t('lab.openAtPhase', { number: idx + 1, phase: phaseName(t, ph.id, ph.label) })}
                          </option>
                        ))}
                        <option value="none">{t('lab.noSeal')}</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-soft)', marginBottom: 4 }}>
                        <span id="lab-power-cap-label">{t('lab.cap')}</span>
                      </label>
                      <select
                        className="arcane-select"
                        style={{ width: '100%' }}
                        value={formCapMode}
                        onChange={(e) => setFormCapMode(e.target.value)}
                        data-testid="lab-select-power-cap"
                        aria-labelledby="lab-power-cap-label"
                      >
                        <option value="default">{t('lab.capDefault')}</option>
                        <option value="none">{t('lab.capUnlimited')}</option>
                        <option value="2">{t('lab.capTwo')}</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 14 }}>
                      <input
                        id="lab-sealed-exc"
                        type="checkbox"
                        checked={formSealedExc}
                        onChange={(e) => setFormSealedExc(e.target.checked)}
                      />
                      <label htmlFor="lab-sealed-exc" style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                        {t('lab.attackSeal')}
                      </label>
                    </div>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                    <input
                      type="checkbox"
                      checked={formSingleUse}
                      onChange={(e) => setFormSingleUse(e.target.checked)}
                      data-testid="lab-single-use-powers"
                    />
                    {t('lab.oncePerSpell')}
                  </label>
                </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {isMainMode && onSwitchMode ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSetupOpen(false);
                      onSwitchMode('lab');
                    }}
                    data-testid="btn-switch-to-lab"
                  >
                    <LabChartIcon size={13} />
                    <span>{t('lab.openVariants')}</span>
                  </button>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSwitchMode?.('powers')}>
                    {t('lab.openPowerLab')}
                  </button>
                )}

                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setSetupOpen(false)}>
                    {t('lab.cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={handleStartConfigured}
                    data-testid="btn-lab-start-match"
                  >
                    <PlayIcon size={14} />
                    <span>{isMainMode ? t('lab.startMain') : t('lab.startTrial')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* === MODAL: REGRAS === */}
      {rulesOpen && (
        <ModalOverlay
          aria-labelledby="duel-rules-title"
          onDismiss={() => {
            arcaneAudio.play('ui_cancel', { volume: 0.65 });
            setRulesOpen(false);
          }}
          dismissOnBackdrop
          data-testid={isMainMode ? 'duel-rules-modal' : 'lab-rules-modal'}
        >
          <div className="modal-card anim-modal-enter" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 id="duel-rules-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>
                {isPowerMode ? t('duel.rulesPowers') : isGrimoireMode ? t('duel.rulesFree') : isMainMode ? t('duel.rulesTitle') : t('lab.variant.' + session.variant.variant_id + '.name', {}, session.variant.name)}
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={t('settings.close')} onClick={() => setRulesOpen(false)}>
                <CloseIcon size={14} />
              </button>
            </div>
            <p style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.88rem' }}>
              {isMainMode
                ? t('duel.rulesIntro')
                : t('lab.variant.' + session.variant.variant_id + '.description', {}, session.variant.description)}
            </p>
            <div className="pixel-panel-inset" style={{ padding: '10px 12px', fontSize: '0.8rem', marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div>{t('duel.privateCards', {
                count: activeRules.private_cards_count,
                phase: activeRules.sealed_reveal_phase_index === null ? '' : phaseName(t, activeRules.phases[activeRules.sealed_reveal_phase_index]?.id ?? ''),
                sealed: activeRules.sealed_reveal_phase_index === null || activeRules.sealed_reveal_phase_index === 0 ? 'no' : 'yes',
              })}</div>
              {isMainMode ? <CodexPhaseRail phases={activeRules.phases} /> : (
                <div>{t('duel.phases', { phases: activeRules.phases.map(phase => t('duel.phaseAndCount', {
                phase: phaseName(t, phase.id, phase.label), count: phase.target_community_count,
                sealed: phase.reveals_sealed ? 'yes' : 'no',
              })).join(' → ') })}</div>
              )}
              <div>{t(activeRules.composition_mode === 'exact_2_plus_3' ? 'duel.exactHand' : 'duel.freeHand')}</div>
              <div>{activeRules.max_powers_per_hand === null ? t('duel.unlimited') : t('duel.castingLimit', { count: activeRules.max_powers_per_hand })} {t(activeRules.single_use_powers_per_hand ? 'duel.singleCast' : 'duel.recast')}</div>
              {isGrimoireMode && <div>{t('codex.grimoire')}</div>}
              <div>{t(isGrimoireMode ? 'duel.actionsStrategic' : 'duel.actions')}</div>
              <div>{activeRules.hands_to_win_match === 1 ? t('duel.oneHand') : t('duel.bestOf', { hands: activeRules.hands_to_win_match * 2 - 1, wins: activeRules.hands_to_win_match })} {
                t(activeRules.draw_at_hand_limit ? 'duel.matchTie' : 'duel.legacyMatchTie', { limit: activeRules.hand_limit })
              }</div>
              <div>{t('duel.arcana', { start: activeRules.starting_arcana, capacity: activeRules.max_arcana })} {
                activeRules.arcana_recovery === null ? t('duel.arcanaReset') : t('duel.arcanaRecovery', { gain: activeRules.arcana_recovery })
              }</div>
              <div>{t('duel.concentrate', { gain: activeRules.concentrate_gain, mode: activeRules.concentrate_mode })}</div>
            </div>
            {!isMainMode && legacyRules && onSwitchMode && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchMode('main')}>
                {t('duel.playNow')}
              </button>
            )}
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <strong>{t('duel.spellWindows')}</strong>
              <ul className={isMainMode ? 'codex-spell-windows' : undefined}>
                {session.powers_catalog.map((p) => (
                  <li key={p.id}>
                    {isMainMode && <PowerSigil powerId={p.id} size={16} />}
                    {t('duel.spellWindow', { name: powerName(t, p), cost: p.base_cost, phases: new Intl.ListFormat(locale, { type: 'unit' }).format(p.valid_phases.map(phase => phaseName(t, phase))) })}
                    {isPowerMode && <details><summary>{t('duel.spellRules')}</summary><p>{powerCopy(t, p, 'rules_detail')}</p></details>}
                  </li>
                ))}
              </ul>
            </div>
            {isMainMode && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(201, 159, 73, 0.22)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {onOpenCodex && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setRulesOpen(false);
                      onOpenCodex();
                    }}
                  >
                    <CodexIcon size={13} />
                    <span>{t('duel.openCodex')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </ModalOverlay>
      )}

      {/* === MODAL: TELEMETRIA COMPARATIVA (Lab Mode Only) === */}
      {!isMainMode && telemetryOpen && (
        <ModalOverlay
          aria-labelledby="lab-telemetry-title"
          onDismiss={() => {
            arcaneAudio.play('ui_cancel', { volume: 0.65 });
            setTelemetryOpen(false);
          }}
          dismissOnBackdrop
          data-testid="lab-telemetry-modal"
        >
          <div className="modal-card lab-setup-modal anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 id="lab-telemetry-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>{t('lab.telemetryTitle')}</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {t('lab.localRecord', { hands: telemetry?.total_hand_records ?? 0 })}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    await api.resetLabTelemetry();
                    setTelemetry(await api.getLabTelemetry());
                  }}
                >
                  {t('lab.clear')}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTelemetryOpen(false)}>
                  <CloseIcon size={14} />
                </button>
              </div>
            </div>

            {!telemetry || telemetry.by_variant.length === 0 ? (
              <div className="pixel-panel-inset" style={{ padding: 14, fontSize: '0.86rem', color: 'var(--text-soft)' }}>
                {t('lab.empty')}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table tabular-nums" data-testid="lab-telemetry-table">
                  <thead>
                    <tr>
                      <th>{t('lab.columnVariant')}</th>
                      <th>{t('lab.columnHands')}</th>
                      <th>{t('lab.columnTies')}</th>
                      <th>{t('lab.columnSpells')}</th>
                      <th>{t('lab.columnRecasts')}</th>
                      <th>{t('lab.columnNoSpell')}</th>
                      <th>{t('lab.columnConcentrated')}</th>
                      <th>{t('lab.columnRecovered')}</th>
                      <th>{t('lab.columnSeal')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {telemetry.by_variant.map((row) => (
                      <tr key={`${row.variant_id}:${row.max_powers_per_hand}:${row.single_use_powers_per_hand}:${row.hands_to_win_match}:${row.arcana_recovery}:${row.max_arcana}:${row.concentrate_mode}`}>
                        <td>
                          <strong>{t('lab.variant.' + row.variant_id + '.short_label', {}, row.variant_name)}</strong><br />
                          {row.max_powers_per_hand === null ? t('lab.noLimit') : t('lab.limit', { count: row.max_powers_per_hand })} &middot; {row.single_use_powers_per_hand ? t('lab.onePer') : t('lab.repeatable')}
                          <br />
                          {t('lab.format', {
                            count: row.hands_to_win_match * 2 - 1,
                            recovery: row.arcana_recovery === null ? t('lab.arcanaReset') : t('lab.recovers', { gain: row.arcana_recovery }),
                            capacity: row.max_arcana,
                          })}
                          <br />
                          {t('lab.concentrateMode.' + row.concentrate_mode)}
                        </td>
                        <td>{formatNumber(row.hands_played)}</td>
                        <td>{rate(row.tie_rate, 1)}</td>
                        <td>{formatNumber(row.avg_powers_per_hand, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td>{rate(row.hands_with_repeat_cast_rate, 0)}</td>
                        <td>{rate(row.no_magic_step_rate, 1)}</td>
                        <td>{rate(row.concentrate_rate, 0)}</td>
                        <td>{formatNumber(row.avg_arcana_remaining, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td>{row.third_used_rate !== null ? rate(row.third_used_rate, 0) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setTelemetryOpen(false)}>
                <span>{t('lab.close')}</span>
                <ChevronsRightIcon size={14} />
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {error && (
        <div className="toast-error" role="alert" data-testid="lab-error-toast">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFailure(null)}>
            <CloseIcon size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
