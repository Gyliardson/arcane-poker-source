import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiConnectionError } from '../api/client';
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
import { ConnectionErrorPanel } from './ConnectionErrorPanel';
import { GameTable } from './GameTable';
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
  isolated?: boolean;
  onBackToMenu: () => void;
}

const CANONICAL_MAIN_VARIANT_ID = 'hybrid_5p_6c';
const CONCENTRATE_LABELS: Record<ConcentrateMode, string> = {
  once: 'Uma vez por mão',
  capacity: 'Reutilizável até a capacidade',
  spend_focus: 'Reutilizável, consome o Foco ativo',
};

export const StrategicLabScreen: React.FC<Props> = ({
  mode = 'lab',
  animationSpeed,
  muted,
  onToggleMute,
  onOpenCodex,
  onOpenSettings,
  onSwitchMode,
  isolated = false,
  onBackToMenu,
}) => {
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
  const [error, setError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [setupOpen, setSetupOpen] = useState(false);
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
          throw new ApiConnectionError(
            isMainMode
              ? 'O servidor não respondeu com os dados do Duelo Arcano.'
              : 'O servidor não respondeu com os dados do Laboratório Estratégico.',
          );
        }
        setCatalog(cat);
        setPowerConditions(powers?.conditions ?? null);
        setGrimoireCatalog(grimoire);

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
            throw new ApiConnectionError('Não foi possível iniciar o confronto.');
          }
          setSession(started);
          setSessionSeq((s) => s + 1);
          syncFormFromSession(started);
        }
      } catch (e: any) {
        if (!cancelled) setConnectionError(String(e?.message || e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAttempt, isMainMode, isPowerMode, isGrimoireMode, surface, syncFormFromSession, usesOwnCatalog]);

  const retryConnection = () => {
    setConnectionError(null);
    setSession(null);
    setLoadAttempt((attempt) => attempt + 1);
  };

  useEffect(() => {
    if (!setupOpen && !rulesOpen && !telemetryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        arcaneAudio.play('ui_cancel', { volume: 0.65 });
        setSetupOpen(false);
        setRulesOpen(false);
        setTelemetryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupOpen, rulesOpen, telemetryOpen]);

  const runLabCall = async (fn: () => Promise<LabSessionPayloadDTO>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      setSession(next);
      setSessionSeq((s) => s + 1);
      syncFormFromSession(next);
    } catch (e: any) {
      if (e instanceof ApiConnectionError) setConnectionError(e.message);
      else setError(String(e?.message || e || 'Erro inesperado na partida.'));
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
      setError(String(e?.message || e));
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
      setError('Selecione exatamente 3 poderes para o seu grimório.');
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
        name: em.name,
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
  }, [session, isMainMode, isGrimoireMode]);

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
    return <ConnectionErrorPanel message={connectionError} onRetry={retryConnection} onBack={onBackToMenu} isolated={isolated} />;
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
    <GrimoireSetup catalog={grimoireCatalog} config={session?.config} busy={busy} error={error} labMode={isGrimoireLab}
      onClose={close} onControl={() => onSwitchMode?.('powers')}
      onStart={(options) => void runLabCall(async () => {
        const started = await api.startGrimoire(options);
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
          {isMainMode ? 'Preparando Mesa de Duelo Arcano...' : 'Inicializando Laboratório Estratégico...'}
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

            <div className="topbar-act-plaque duel-format-plaque" title={grimoireProfile?.name ?? '5 fases, Carta Selada na Convergência e composição 2+3'}>
              <span className="topbar-act-main">{isGrimoireMode ? 'Duelo Estratégico' : 'Duelo Arcano'}</span>
              <span className="topbar-act-sub">{isGrimoireLab
                ? `${session.powers_catalog.length} poderes · ${currentMatch.investida_v2 ? 'V2' : 'V1'}`
                : isGrimoireMode
                ? 'MD5 · 5 Fases · 2+3'
                : '5 Fases · 2+3'}</span>
            </div>

            {session.config?.seed !== undefined && (!isGrimoireMode || isGrimoireLab) && (
              <span className="topbar-meta-chip seed tabular-nums" data-testid="duel-seed-chip">
                {isGrimoireLab ? 'Seed pública' : 'Seed'} #{session.config.seed}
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
              <span>Grimório</span>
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
              <span>Regras</span>
            </button>

            <button
              type="button"
              className="topbar-btn"
              disabled={busy}
              onClick={isGrimoireMode ? () => setSetupOpen(true) : handleQuickNewDuel}
              title="Inicia um novo duelo com nova distribuição"
              data-testid="btn-duel-new"
            >
              <RerollIcon size={15} />
              <span>Novo Duelo</span>
            </button>

            <button
              type="button"
              className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
              onClick={onToggleMute}
              aria-label={muted ? 'Reativar áudio' : 'Silenciar áudio'}
              aria-pressed={muted}
              data-testid="btn-toggle-mute"
            >
              {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
            </button>

            <button type="button" className="topbar-btn" onClick={onOpenSettings}>
              <SettingsIcon size={15} />
              <span>Opções</span>
            </button>

            <button
              type="button"
              className="topbar-btn topbar-btn-icon"
              onClick={onBackToMenu}
              title="Voltar ao Menu Principal"
              aria-label="Menu Principal"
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

            <span className="lab-badge-chip" title="Área Experimental Separada — Comparação de Variantes">
              <SparkIcon size={12} />
              <span data-testid="lab-rules-generation">{isPowerMode ? 'P03.2A' : legacyRules ? 'Regras P01' : 'Regras P02'}</span>
            </span>

            {session.config?.seed !== undefined && (
              <span className="topbar-meta-chip seed tabular-nums" data-testid="lab-seed-chip">
                {isPowerMode ? 'Seed pública' : 'Seed'} #{session.config.seed}
              </span>
            )}
          </div>

          {isPowerMode ? (
            <span className="topbar-meta-chip">{session.variant.name}</span>
          ) : <div className="lab-variant-pills" role="group" aria-label="Alternar variante experimental">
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
                {v.short_label}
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
              <span>Configurar</span>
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
              <span>{isPowerMode ? 'Códice' : 'Regras'}</span>
            </button>

            {!isPowerMode && <button
              type="button"
              className="topbar-btn"
              onClick={() => void handleOpenTelemetry()}
              data-testid="btn-lab-telemetry"
            >
              <LabChartIcon size={14} />
              <span>Telemetria</span>
            </button>}

            {!isPowerMode && <button
              type="button"
              className="topbar-btn"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('card_shuffle', { volume: 0.8 });
                void runLabCall(() => api.restartLabSession());
              }}
              title="Reinicia o confronto com a mesma seed, cenário e variante"
              data-testid="btn-lab-restart"
            >
              <RerollIcon size={14} />
              <span>Reiniciar</span>
            </button>}

            <button
              type="button"
              className={`topbar-btn topbar-btn-icon ${muted ? 'muted' : ''}`}
              onClick={onToggleMute}
              aria-label={muted ? 'Reativar áudio' : 'Silenciar áudio'}
              aria-pressed={muted}
              data-testid="btn-toggle-mute"
            >
              {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
            </button>

            <button type="button" className="topbar-btn" onClick={onOpenSettings}>
              <SettingsIcon size={14} />
              <span>Opções</span>
            </button>

            <button
              type="button"
              className="topbar-btn topbar-btn-icon"
              onClick={onBackToMenu}
              title="Voltar ao Menu Principal"
              aria-label="Menu Principal"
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
        onAction={(act: ActionDTO) => void runLabCall(() => api.submitDuelAction(surface, act, session.decision_token))}
        onNextHand={(reservePower) => {
          arcaneAudio.play('card_shuffle', { volume: 0.78 });
          const token = isGrimoireMode ? session.grimoire_token : session.decision_token;
          void runLabCall(() => api.nextDuelHand(surface, currentMatch.hand_number, token, reservePower));
        }}
        onContinueAfterMatch={() => {
          arcaneAudio.play('ui_click', { volume: 0.75 });
          if (isMainMode && !isGrimoireMode) {
            handleQuickNewDuel();
          } else {
            setSetupOpen(true);
          }
        }}
        continueMatchLabel={isGrimoireMode ? 'Preparar outro duelo' : isMainMode ? 'Novo Duelo Arcano' : 'Configurar Novo Ensaio / Comparar'}
      />

      {/* === MODAL: GRIMÓRIO & RIVAL (Main Mode) OR CONFIGURAR ENSAIO (Lab Mode) === */}
      {setupOpen && isPowerMode && powerSetup(() => setSetupOpen(false))}
      {setupOpen && isGrimoireMode && grimoireSetup(() => setSetupOpen(false))}
      {setupOpen && catalog && !isPowerMode && (
        <div
          className="modal-backdrop"
          onClick={() => setSetupOpen(false)}
          data-testid={isMainMode ? 'duel-setup-modal' : 'lab-setup-modal'}
        >
          <div className="modal-card lab-setup-modal anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  {isMainMode ? 'Preparar Grimório e Adversário' : 'Configurar Ensaio — Laboratório Estratégico'}
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {isMainMode
                    ? 'Escolha os 3 poderes do seu grimório e o arquétipo rival para o Duelo Arcano (5 Fases · Carta Selada · 2+3).'
                    : 'Área experimental isolada. Nenhuma alteração afeta saves ou regras da v0.5.3 estável.'}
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
                    1. Variante de Regras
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
                        <strong style={{ color: 'var(--gold-spec)', fontSize: '0.88rem' }}>{v.name}</strong>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-soft)', lineHeight: 1.35 }}>
                          {v.description}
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
                        ? 'Ocultar Controles Avançados (4F / 6C)'
                        : 'Mostrar Controles Avançados (4 Fases com 6 Comunitárias)'}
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
                            <strong style={{ color: 'var(--cyan-bright)', fontSize: '0.84rem' }}>{v.name}</strong>
                            <span style={{ fontSize: '0.73rem', color: 'var(--text-soft)', lineHeight: 1.35 }}>
                              {v.description}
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
                      2. Cenário Reproduzível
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
                          [{s.category}] {s.name}
                        </option>
                      ))}
                    </select>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      {catalog.scenarios.find((s) => s.scenario_id === formScenarioId)?.description}
                    </div>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 4 }}>
                    {isMainMode ? 'Seed do duelo' : '3. Seed pareada e formato'}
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
                      title="Gerar nova seed aleatória"
                    >
                      Aleatória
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
                          {wins === 1 ? 'Mão Única' : `Melhor de ${wins * 2 - 1}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 4 }}>
                    {isMainMode ? 'Adversário' : '4. Adversário & Política'}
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
                        {a.name} — {a.title}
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
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 6 }}>
                  {isMainMode ? `Seu Grimório de Combate (${formPowers.length}/3)` : `5. Seus 3 Poderes Equipados (${formPowers.length}/3)`}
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
                        title={`${pw.name} (custo ${pw.base_cost}): ${pw.summary}`}
                        data-testid={`lab-power-pick-${pw.id}`}
                      >
                        <PowerSigil powerId={pw.id} size={16} />
                        <span>
                          {pw.name} ({pw.base_cost})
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
                    Recuperação entre mãos
                    <select className="arcane-select" value={formRecovery ?? 'reset'}
                      onChange={(e) => setFormRecovery(e.target.value === 'reset' ? null : Number(e.target.value))}>
                      <option value="reset">Reinicia em 4</option>
                      {[0, 1, 2, 3, 4, 5].map((gain) => <option key={gain} value={gain}>Preserva e recupera +{gain}</option>)}
                    </select>
                  </label>
                  <label>
                    Capacidade de Arcana
                    <select className="arcane-select" value={formArcanaCapacity}
                      onChange={(e) => setFormArcanaCapacity(Number(e.target.value))}>
                      {[4, 5, 6].map((capacity) => <option key={capacity} value={capacity}>{capacity}</option>)}
                    </select>
                  </label>
                  <label>
                    Regra de Concentrar
                    <select className="arcane-select" value={formConcentrate}
                      onChange={(e) => setFormConcentrate(e.target.value as ConcentrateMode)}>
                      {Object.entries(CONCENTRATE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                </div>
                <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--cyan-bright)', fontWeight: 700, marginBottom: 8 }}>
                    Carta Selada e Limites de Conjuração
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-soft)', marginBottom: 4 }}>
                        Abertura da Carta Selada:
                      </label>
                      <select
                        className="arcane-select"
                        style={{ width: '100%' }}
                        value={formRevealIdx}
                        onChange={(e) => setFormRevealIdx(e.target.value)}
                        data-testid="lab-select-reveal-phase"
                      >
                        <option value="default">Padrão (Convergência)</option>
                        {selectedFormVariant.phases.map((ph, idx) => (
                          <option key={ph.id} value={String(idx)}>
                            {idx === 0 ? `${ph.label} (Aberta no início)` : `Fase ${idx + 1}: ${ph.label}`}
                          </option>
                        ))}
                        <option value="none">Sem selo (3 abertas desde o início)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-soft)', marginBottom: 4 }}>
                        <span id="lab-power-cap-label">Limite global por mão</span>
                      </label>
                      <select
                        className="arcane-select"
                        style={{ width: '100%' }}
                        value={formCapMode}
                        onChange={(e) => setFormCapMode(e.target.value)}
                        data-testid="lab-select-power-cap"
                        aria-labelledby="lab-power-cap-label"
                      >
                        <option value="default">Padrão da Variante (Sem teto)</option>
                        <option value="none">Sem teto global</option>
                        <option value="2">Teto 2 poderes por mão (controle)</option>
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
                        Permitir mirar Carta Selada fechada (exceção experimental)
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
                    Limitar cada poder a um uso por mão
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
                    <span>Abrir Área Experimental (Variantes)</span>
                  </button>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSwitchMode?.('powers')}>
                    Laboratório de Poderes P03.2A
                  </button>
                )}

                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setSetupOpen(false)}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={handleStartConfigured}
                    data-testid="btn-lab-start-match"
                  >
                    <PlayIcon size={14} />
                    <span>{isMainMode ? 'Iniciar Duelo Arcano' : 'Iniciar Confronto no Laboratório'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL: REGRAS === */}
      {rulesOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setRulesOpen(false)}
          data-testid={isMainMode ? 'duel-rules-modal' : 'lab-rules-modal'}
        >
          <div className="modal-card anim-modal-enter" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>
                {isPowerMode ? 'Códice de Poderes' : isMainMode ? 'Regras do Duelo Arcano (5 Fases)' : session.variant.name}
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRulesOpen(false)}>
                <CloseIcon size={14} />
              </button>
            </div>
            <p style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.88rem' }}>
              {isMainMode
                ? 'Estrutura principal de duelo tático: cinco fases crescentes, Carta Selada revelada na Convergência, composição obrigatória 2+3 e poderes reutilizáveis regulados pela sua Arcana.'
                : session.variant.description}
            </p>
            <div className="pixel-panel-inset" style={{ padding: '10px 12px', fontSize: '0.8rem', marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div><strong>Cartas privadas</strong> · {activeRules.private_cards_count} cartas {
                activeRules.sealed_reveal_phase_index === null || activeRules.sealed_reveal_phase_index === 0
                  ? 'abertas desde o início'
                  : `com uma Carta Selada que abre privadamente em ${activeRules.phases[activeRules.sealed_reveal_phase_index]?.label}`
              }</div>
              <div><strong>Fases:</strong> {session.variant.phases.map((p) => `${p.label} (${p.target_community_count}C${p.reveals_sealed ? ' · abre Selada' : ''})`).join(' -> ')}</div>
              <div><strong>Avaliação:</strong> {session.variant.composition_mode === 'exact_2_plus_3' ? 'Obrigatória: exatamente 2 privadas + 3 comunitárias' : 'Livre: melhores 5 cartas dentre privadas e mesa'}</div>
              <div><strong>Conjuração:</strong> {session.variant.max_powers_per_hand === null ? 'Sem teto global' : `Até ${session.variant.max_powers_per_hand} conjurações por mão`} &middot; {session.variant.single_use_powers_per_hand ? '1 uso por poder na mão' : 'Poderes podem ser reutilizados'}</div>
              {isGrimoireMode && (
                <div><strong>Grimório (3+1+2):</strong> 3 poderes fixos, 1 adaptável e 2 reservas. Após qualquer mão concluída (inclusive empatada), você pode substituir o Adaptável por uma reserva gratuitamente antes de distribuir a próxima mão.</div>
              )}
              <div><strong>Por fase:</strong> 1 ação normal e até 1 preparo instantâneo. Uma reação defensiva ocupa a ação normal.</div>
              <div><strong>Confronto</strong> · {activeRules.hands_to_win_match === 1 ? 'Mão única decisiva' : `Melhor de ${activeRules.hands_to_win_match * 2 - 1}, até ${activeRules.hands_to_win_match} vitórias`}. Empates valem zero vitórias. {
                activeRules.draw_at_hand_limit
                  ? `Após ${activeRules.hand_limit} mãos, sem atingir o alvo, o confronto termina empatado.`
                  : `No limite histórico de ${activeRules.hand_limit} mãos vence quem lidera. Com placar igual, você vence.`
              }</div>
              <div><strong>Arcana</strong> · {activeRules.starting_arcana} inicial, capacidade {activeRules.max_arcana}. {
                activeRules.arcana_recovery === null
                  ? 'O saldo reinicia a cada mão.'
                  : `Entre mãos você guarda o saldo e recupera até +${activeRules.arcana_recovery}. O Foco e os efeitos da mão reiniciam.`
              }</div>
              <div><strong>Concentrar +{activeRules.concentrate_gain}</strong> · {CONCENTRATE_LABELS[activeRules.concentrate_mode]}. Usa a ação normal e requer espaço na reserva.</div>
            </div>
            {!isMainMode && legacyRules && onSwitchMode && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchMode('main')}>
                Jogar Duelo Arcano com as regras atuais
              </button>
            )}
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <strong>Janelas de Poderes:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {session.powers_catalog.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong> ({p.base_cost} Arcana): {(p.valid_phase_labels || p.valid_phases).join(', ')}
                    {isPowerMode && <details><summary>Ver regra</summary><p>{p.rules_detail}</p></details>}
                  </li>
                ))}
              </ul>
            </div>
            {isMainMode && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(201, 159, 73, 0.22)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span>A integração completa desta estrutura à campanha roguelike de 3 Atos será construída em etapa dedicada.</span>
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
                    <span>Abrir Códice</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* === MODAL: TELEMETRIA COMPARATIVA (Lab Mode Only) === */}
      {!isMainMode && telemetryOpen && (
        <div className="modal-backdrop" onClick={() => setTelemetryOpen(false)} data-testid="lab-telemetry-modal">
          <div className="modal-card lab-setup-modal anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>Telemetria Experimental por Variante</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Dados isolados em data/lab_p01/telemetry.jsonl ({telemetry?.total_hand_records ?? 0} mãos concluídas).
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
                  Limpar Dados
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTelemetryOpen(false)}>
                  <CloseIcon size={14} />
                </button>
              </div>
            </div>

            {!telemetry || telemetry.by_variant.length === 0 ? (
              <div className="pixel-panel-inset" style={{ padding: 14, fontSize: '0.86rem', color: 'var(--text-soft)' }}>
                Conclua ao menos uma mão no Laboratório para registrar telemetria comparativa.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table tabular-nums" data-testid="lab-telemetry-table">
                  <thead>
                    <tr>
                      <th>Variante</th>
                      <th>Mãos</th>
                      <th>Empates</th>
                      <th>Poderes/Mão</th>
                      <th>Mãos com Reuso</th>
                      <th>Sem Magia</th>
                      <th>Concentrar</th>
                      <th>Arcana Rest.</th>
                      <th>3ª Usada (2+3)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {telemetry.by_variant.map((row) => (
                      <tr key={`${row.variant_id}:${row.max_powers_per_hand}:${row.single_use_powers_per_hand}:${row.hands_to_win_match}:${row.arcana_recovery}:${row.max_arcana}:${row.concentrate_mode}`}>
                        <td>
                          <strong>{row.variant_name}</strong><br />
                          {row.max_powers_per_hand === null ? 'Sem teto' : `Teto ${row.max_powers_per_hand}`} &middot; {row.single_use_powers_per_hand ? 'Uso único' : 'Reutilização'}
                          <br />
                          MD{row.hands_to_win_match * 2 - 1} &middot; {row.arcana_recovery === null ? 'Reinicia Arcana' : `Recupera +${row.arcana_recovery}`} &middot; Cap. {row.max_arcana}
                          <br />
                          {CONCENTRATE_LABELS[row.concentrate_mode]}
                        </td>
                        <td>{row.hands_played}</td>
                        <td>{(row.tie_rate * 100).toFixed(1)}%</td>
                        <td>{row.avg_powers_per_hand.toFixed(2)}</td>
                        <td>{(row.hands_with_repeat_cast_rate * 100).toFixed(0)}%</td>
                        <td>{(row.no_magic_step_rate * 100).toFixed(1)}%</td>
                        <td>{(row.concentrate_rate * 100).toFixed(0)}%</td>
                        <td>{row.avg_arcana_remaining.toFixed(2)}</td>
                        <td>{row.third_used_rate !== null ? `${(row.third_used_rate * 100).toFixed(0)}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setTelemetryOpen(false)}>
                <span>Fechar</span>
                <ChevronsRightIcon size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="toast-error" role="alert" data-testid="lab-error-toast">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setError(null)}>
            <CloseIcon size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
