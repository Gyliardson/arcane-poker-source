export type AnimationSpeed = 'normal' | 'fast' | 'reduced';

export type PacingPresetId =
  | 'alt_a_dwell_only'
  | 'alt_b_choreographed'
  | 'alt_c_deliberate';

export type TransitionDirectionId =
  | 'v051_baseline'
  | 'dir_a_discreet'
  | 'dir_b_heraldic'
  | 'dir_c_spotlight_stage';

export interface MotionCssTokens {
  fastMs: number;
  durMs: number;
  dealMs: number;
  flipMs: number;
  fxMs: number;
  vfxPathMs: number;
  vfxImpactDelayMs: number;
  vfxBeamCleanupMs: number;
  enemyPulseMs: number;
  phasePopMs: number;
  deltaFloatMs: number;
  oppBubbleMs: number;
  closeFadeMs: number;
  lightShiftMs: number;
  bannerSweepMs: number;
}

export interface PacingBeatsConfig {
  handStartPlayerOpensMs: number;
  handStartOppOpensMs: number;
  playerPassToOppMs: number;
  playerPassToPhaseMs: number;
  playerPassToShowdownMs: number;
  playerPassAloneMs: number;
  playerConcentrateMs: number;
  playerPowerAnnouncedMs: number;
  playerPowerStartedMs: number;
  playerPowerResolvedMs: number;
  oppTurnEntryIntentMs: number;
  oppPassMs: number;
  oppConcentrateResolveMs: number;
  oppPowerAnnouncedMs: number;
  oppPowerStartedMs: number;
  oppPowerTravelMs: number;
  oppPowerImpactSettleMs: number;
  reactionPassedMs: number;
  reactionBlockedTravelMs: number;
  reactionBlockedSettleMs: number;
  consecutiveOppGapMs: number;
  prePhaseClearingGapMs: number;
  phaseAdvanceMs: number;
  phaseAdvanceBeforeOppMs: number;
  preShowdownAfterOppActionMs: number;
  showdownTableRevealMs: number;
  handoffToPlayerPauseMs: number;
  oppCardFlipStaggerMs: number;
  holeCardDealBaseMs: number;
  holeCardDealStaggerMs: number;
  oppCardDealStaggerMs: number;
  flopCardFlipBaseMs: number;
  flopCardFlipStaggerMs: number;
  turnRiverFlipDelayMs: number;
  handDealAudioStepMs: number;
  // v0.5.2 Perceptual Transition & Action Boundary timings
  actionCloseMs: number;
  neutralRestMs: number;
  turnToOppMs: number;
  oppChainPulseMs: number;
  phaseIntroMs: number;
  phaseCardRevealMs: number;
  showdownIntroMs: number;
  showdownFlipRevealMs: number;
  reactionCueMs: number;
  turnToMeMs: number;
  idleCalloutClearMs: number;
}

export interface TransitionDirectionProfile {
  id: TransitionDirectionId;
  label: string;
  description: string;
  useTransitionPipeline: boolean;
  priorityCueStyle: 'none' | 'subtle' | 'heraldic' | 'spotlight';
  phaseCeremonyStyle: 'stepper' | 'ribbon' | 'engraved_slot';
  useActorAnchoredCallouts: boolean;
  useCompactTrivialActions: boolean;
  useSpotlightStaging: boolean;
  useSmoothLightingLayers: boolean;
  useExhaleInhaleLighting: boolean;
  clearCalloutOnIdle: boolean;
  motion: Record<'normal' | 'fast', MotionCssTokens>;
  beatsNormal: PacingBeatsConfig;
  beatsFast: PacingBeatsConfig;
}

export interface PacingPreset {
  id: PacingPresetId;
  label: string;
  description: string;
  useSegmentedBeats: boolean;
  motion: Record<'normal' | 'fast', MotionCssTokens>;
  beatsNormal: PacingBeatsConfig;
  beatsFast: PacingBeatsConfig;
}

export const DEFAULT_PACING_PRESET_ID: PacingPresetId = 'alt_b_choreographed';
export const DEFAULT_TRANSITION_DIRECTION_ID: TransitionDirectionId = 'dir_c_spotlight_stage';

const FAST_MOTION_TOKENS: MotionCssTokens = {
  fastMs: 75,
  durMs: 130,
  dealMs: 185,
  flipMs: 220,
  fxMs: 260,
  vfxPathMs: 360,
  vfxImpactDelayMs: 90,
  vfxBeamCleanupMs: 420,
  enemyPulseMs: 240,
  phasePopMs: 200,
  deltaFloatMs: 680,
  oppBubbleMs: 720,
  closeFadeMs: 70,
  lightShiftMs: 140,
  bannerSweepMs: 160,
};

const NORMAL_MOTION_CHOREOGRAPHED: MotionCssTokens = {
  fastMs: 150,
  durMs: 270,
  dealMs: 420,
  flipMs: 500,
  fxMs: 620,
  vfxPathMs: 840,
  vfxImpactDelayMs: 220,
  vfxBeamCleanupMs: 960,
  enemyPulseMs: 560,
  phasePopMs: 460,
  deltaFloatMs: 1200,
  oppBubbleMs: 1100,
  closeFadeMs: 180,
  lightShiftMs: 320,
  bannerSweepMs: 340,
};

const FAST_BEATS_COMMON: PacingBeatsConfig = {
  handStartPlayerOpensMs: 360,
  handStartOppOpensMs: 460,
  playerPassToOppMs: 140,
  playerPassToPhaseMs: 110,
  playerPassToShowdownMs: 120,
  playerPassAloneMs: 120,
  playerConcentrateMs: 270,
  playerPowerAnnouncedMs: 200,
  playerPowerStartedMs: 120,
  playerPowerResolvedMs: 390,
  oppTurnEntryIntentMs: 0,
  oppPassMs: 250,
  oppConcentrateResolveMs: 300,
  oppPowerAnnouncedMs: 340,
  oppPowerStartedMs: 260,
  oppPowerTravelMs: 90,
  oppPowerImpactSettleMs: 380,
  reactionPassedMs: 160,
  reactionBlockedTravelMs: 85,
  reactionBlockedSettleMs: 450,
  consecutiveOppGapMs: 85,
  prePhaseClearingGapMs: 0,
  phaseAdvanceMs: 420,
  phaseAdvanceBeforeOppMs: 470,
  preShowdownAfterOppActionMs: 90,
  showdownTableRevealMs: 540,
  handoffToPlayerPauseMs: 0,
  oppCardFlipStaggerMs: 65,
  holeCardDealBaseMs: 20,
  holeCardDealStaggerMs: 38,
  oppCardDealStaggerMs: 36,
  flopCardFlipBaseMs: 75,
  flopCardFlipStaggerMs: 48,
  turnRiverFlipDelayMs: 20,
  handDealAudioStepMs: 36,
  actionCloseMs: 60,
  neutralRestMs: 0,
  turnToOppMs: 0,
  oppChainPulseMs: 75,
  phaseIntroMs: 0,
  phaseCardRevealMs: 420,
  showdownIntroMs: 0,
  showdownFlipRevealMs: 540,
  reactionCueMs: 0,
  turnToMeMs: 0,
  idleCalloutClearMs: 450,
};

const V051_NORMAL_BEATS: PacingBeatsConfig = {
  handStartPlayerOpensMs: 1040,
  handStartOppOpensMs: 1340,
  playerPassToOppMs: 390,
  playerPassToPhaseMs: 310,
  playerPassToShowdownMs: 340,
  playerPassAloneMs: 320,
  playerConcentrateMs: 820,
  playerPowerAnnouncedMs: 560,
  playerPowerStartedMs: 320,
  playerPowerResolvedMs: 1080,
  oppTurnEntryIntentMs: 250,
  oppPassMs: 690,
  oppConcentrateResolveMs: 780,
  oppPowerAnnouncedMs: 940,
  oppPowerStartedMs: 720,
  oppPowerTravelMs: 230,
  oppPowerImpactSettleMs: 1020,
  reactionPassedMs: 440,
  reactionBlockedTravelMs: 210,
  reactionBlockedSettleMs: 1320,
  consecutiveOppGapMs: 250,
  prePhaseClearingGapMs: 210,
  phaseAdvanceMs: 1220,
  phaseAdvanceBeforeOppMs: 1340,
  preShowdownAfterOppActionMs: 240,
  showdownTableRevealMs: 1540,
  handoffToPlayerPauseMs: 210,
  oppCardFlipStaggerMs: 180,
  holeCardDealBaseMs: 40,
  holeCardDealStaggerMs: 85,
  oppCardDealStaggerMs: 80,
  flopCardFlipBaseMs: 170,
  flopCardFlipStaggerMs: 115,
  turnRiverFlipDelayMs: 50,
  handDealAudioStepMs: 82,
  actionCloseMs: 0,
  neutralRestMs: 0,
  turnToOppMs: 250,
  oppChainPulseMs: 250,
  phaseIntroMs: 0,
  phaseCardRevealMs: 1220,
  showdownIntroMs: 0,
  showdownFlipRevealMs: 1540,
  reactionCueMs: 0,
  turnToMeMs: 210,
  idleCalloutClearMs: 0,
};

export const PACING_PRESETS: Record<PacingPresetId, PacingPreset> = {
  alt_a_dwell_only: {
    id: 'alt_a_dwell_only',
    label: 'Alt A — Dwell Stretch (Sem Sub-Batidas)',
    description: 'Amplia apenas as janelas de permanência e corrige o áudio do Showdown, mantendo resolução simultânea.',
    useSegmentedBeats: false,
    motion: {
      normal: { ...NORMAL_MOTION_CHOREOGRAPHED, vfxImpactDelayMs: 140 },
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: {
      ...V051_NORMAL_BEATS,
      handStartPlayerOpensMs: 1020,
      handStartOppOpensMs: 1280,
      playerPassToOppMs: 460,
      playerPassToPhaseMs: 360,
      playerPassToShowdownMs: 360,
      playerPassAloneMs: 360,
      playerPowerAnnouncedMs: 600,
      playerPowerStartedMs: 340,
      playerPowerResolvedMs: 1160,
      oppTurnEntryIntentMs: 0,
      oppPassMs: 760,
      oppConcentrateResolveMs: 960,
      oppPowerAnnouncedMs: 1100,
      oppPowerStartedMs: 780,
      oppPowerTravelMs: 0,
      oppPowerImpactSettleMs: 1580,
      reactionPassedMs: 460,
      reactionBlockedTravelMs: 0,
      reactionBlockedSettleMs: 1620,
      consecutiveOppGapMs: 0,
      prePhaseClearingGapMs: 0,
      phaseAdvanceMs: 1280,
      phaseAdvanceBeforeOppMs: 1340,
      preShowdownAfterOppActionMs: 0,
      showdownTableRevealMs: 1500,
      handoffToPlayerPauseMs: 0,
    },
    beatsFast: FAST_BEATS_COMMON,
  },

  alt_b_choreographed: {
    id: 'alt_b_choreographed',
    label: 'Alt B — Coreografia Seletiva Equilibrada',
    description: 'Antecipação breve no rival, trajetória causal até o impacto, respiro entre ações consecutivas e leitura de Showdown.',
    useSegmentedBeats: true,
    motion: {
      normal: NORMAL_MOTION_CHOREOGRAPHED,
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: V051_NORMAL_BEATS,
    beatsFast: FAST_BEATS_COMMON,
  },

  alt_c_deliberate: {
    id: 'alt_c_deliberate',
    label: 'Alt C — Ritmo Deliberado Pesado',
    description: 'Pausas longas de 400–650ms para testar o limiar antes de a partida parecer arrastada.',
    useSegmentedBeats: true,
    motion: {
      normal: {
        ...NORMAL_MOTION_CHOREOGRAPHED,
        dealMs: 480,
        flipMs: 560,
        fxMs: 700,
        vfxPathMs: 940,
        vfxImpactDelayMs: 260,
        vfxBeamCleanupMs: 1080,
      },
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: {
      ...V051_NORMAL_BEATS,
      handStartPlayerOpensMs: 1260,
      handStartOppOpensMs: 1620,
      playerPassToOppMs: 520,
      playerPassToPhaseMs: 420,
      playerPassToShowdownMs: 440,
      playerPassAloneMs: 400,
      playerConcentrateMs: 980,
      playerPowerAnnouncedMs: 680,
      playerPowerStartedMs: 400,
      playerPowerResolvedMs: 1320,
      oppTurnEntryIntentMs: 380,
      oppPassMs: 860,
      oppConcentrateResolveMs: 960,
      oppPowerAnnouncedMs: 1160,
      oppPowerStartedMs: 880,
      oppPowerTravelMs: 280,
      oppPowerImpactSettleMs: 1260,
      reactionPassedMs: 560,
      reactionBlockedTravelMs: 250,
      reactionBlockedSettleMs: 1580,
      consecutiveOppGapMs: 420,
      prePhaseClearingGapMs: 320,
      phaseAdvanceMs: 1500,
      phaseAdvanceBeforeOppMs: 1660,
      preShowdownAfterOppActionMs: 360,
      showdownTableRevealMs: 1880,
      handoffToPlayerPauseMs: 320,
    },
    beatsFast: FAST_BEATS_COMMON,
  },
};

export const TRANSITION_DIRECTIONS: Record<TransitionDirectionId, TransitionDirectionProfile> = {
  // Reference baseline preserving exact v0.5.1 behavior for side-by-side comparison
  v051_baseline: {
    id: 'v051_baseline',
    label: 'v0.5.1 Baseline',
    description: 'Comportamento exato da v0.5.1 (sem encerramento animado, sem anúncios de fase/prioridade integrados).',
    useTransitionPipeline: false,
    priorityCueStyle: 'none',
    phaseCeremonyStyle: 'stepper',
    useActorAnchoredCallouts: false,
    useCompactTrivialActions: false,
    useSpotlightStaging: false,
    useSmoothLightingLayers: false,
    useExhaleInhaleLighting: false,
    clearCalloutOnIdle: false,
    motion: {
      normal: NORMAL_MOTION_CHOREOGRAPHED,
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: V051_NORMAL_BEATS,
    beatsFast: FAST_BEATS_COMMON,
  },

  // Direction A: Discreet refinement of v0.5.1 emphasizing visual closure, smooth focus lighting, zero layout jump
  dir_a_discreet: {
    id: 'dir_a_discreet',
    label: 'Direção A — Refinamento Discreto (Fechamento e Foco)',
    description: 'Enfatiza dissipação suave de cada ação, iluminação interpolada sem saltos de layout, limpeza de resíduos ao devolver a vez e pré-estabelecimento sutil de fase.',
    useTransitionPipeline: true,
    priorityCueStyle: 'subtle',
    phaseCeremonyStyle: 'stepper',
    useActorAnchoredCallouts: false,
    useCompactTrivialActions: true,
    useSpotlightStaging: false,
    useSmoothLightingLayers: true,
    useExhaleInhaleLighting: true,
    clearCalloutOnIdle: true,
    motion: {
      normal: {
        ...NORMAL_MOTION_CHOREOGRAPHED,
        closeFadeMs: 170,
        lightShiftMs: 300,
        bannerSweepMs: 280,
      },
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: {
      ...V051_NORMAL_BEATS,
      handStartPlayerOpensMs: 960,
      handStartOppOpensMs: 1180,
      playerPassToOppMs: 240,
      playerPassToPhaseMs: 210,
      playerPassToShowdownMs: 230,
      playerPassAloneMs: 240,
      playerConcentrateMs: 680,
      playerPowerResolvedMs: 920,
      oppPassMs: 540,
      oppConcentrateResolveMs: 680,
      oppPowerAnnouncedMs: 780,
      oppPowerStartedMs: 620,
      oppPowerTravelMs: 230,
      oppPowerImpactSettleMs: 920,
      reactionBlockedTravelMs: 210,
      reactionBlockedSettleMs: 1160,
      actionCloseMs: 170,
      neutralRestMs: 140,
      turnToOppMs: 290,
      oppChainPulseMs: 220,
      phaseIntroMs: 280,
      phaseCardRevealMs: 840,
      showdownIntroMs: 380,
      showdownFlipRevealMs: 1320,
      reactionCueMs: 220,
      turnToMeMs: 280,
      idleCalloutClearMs: 1050,
    },
    beatsFast: FAST_BEATS_COMMON,
  },

  // Direction B: Expressive heraldic ribbons on the felt for priority transfers & phase boundaries
  dir_b_heraldic: {
    id: 'dir_b_heraldic',
    label: 'Direção B — Estandartes Integrados de Fase e Prioridade',
    description: 'Anúncios heráldicos integrados à mesa para Flop/Turn/River/Showdown, transferência expressiva de vez (Vez do Rival / Sua Vez / Reação Defensiva) e separação nítida entre ações.',
    useTransitionPipeline: true,
    priorityCueStyle: 'heraldic',
    phaseCeremonyStyle: 'ribbon',
    useActorAnchoredCallouts: false,
    useCompactTrivialActions: true,
    useSpotlightStaging: false,
    useSmoothLightingLayers: true,
    useExhaleInhaleLighting: true,
    clearCalloutOnIdle: true,
    motion: {
      normal: {
        ...NORMAL_MOTION_CHOREOGRAPHED,
        closeFadeMs: 190,
        lightShiftMs: 340,
        bannerSweepMs: 360,
      },
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: {
      ...V051_NORMAL_BEATS,
      handStartPlayerOpensMs: 1060,
      handStartOppOpensMs: 1220,
      playerPassToOppMs: 240,
      playerPassToPhaseMs: 210,
      playerPassToShowdownMs: 230,
      playerPassAloneMs: 240,
      playerConcentrateMs: 680,
      playerPowerResolvedMs: 920,
      oppPassMs: 550,
      oppConcentrateResolveMs: 680,
      oppPowerAnnouncedMs: 780,
      oppPowerStartedMs: 620,
      oppPowerTravelMs: 230,
      oppPowerImpactSettleMs: 940,
      reactionBlockedTravelMs: 210,
      reactionBlockedSettleMs: 1200,
      actionCloseMs: 190,
      neutralRestMs: 150,
      turnToOppMs: 420,
      oppChainPulseMs: 260,
      phaseIntroMs: 460,
      phaseCardRevealMs: 880,
      showdownIntroMs: 540,
      showdownFlipRevealMs: 1380,
      reactionCueMs: 320,
      turnToMeMs: 440,
      idleCalloutClearMs: 1050,
    },
    beatsFast: FAST_BEATS_COMMON,
  },

  // Direction C: Creative spatial theater — active-zone spotlighting, gliding brass priority horizon, engraved phase sigil & slot anticipation, actor-anchored callouts
  dir_c_spotlight_stage: {
    id: 'dir_c_spotlight_stage',
    label: 'Direção C — Palco de Luz, Horizonte de Prioridade e Sinais Diegéticos',
    description: 'Teatro espacial no feltro: holofote direcional com recuo sutil da zona inativa, ponteiro de latão móvel no horizonte da mesa, respiração visual entre ações, antecipação luminosa no slot da carta e marcação gravada no sigilo para Flop/Turn/River/Showdown.',
    useTransitionPipeline: true,
    priorityCueStyle: 'spotlight',
    phaseCeremonyStyle: 'engraved_slot',
    useActorAnchoredCallouts: true,
    useCompactTrivialActions: true,
    useSpotlightStaging: true,
    useSmoothLightingLayers: true,
    useExhaleInhaleLighting: true,
    clearCalloutOnIdle: true,
    motion: {
      normal: {
        ...NORMAL_MOTION_CHOREOGRAPHED,
        closeFadeMs: 190,
        lightShiftMs: 360,
        bannerSweepMs: 360,
      },
      fast: FAST_MOTION_TOKENS,
    },
    beatsNormal: {
      ...V051_NORMAL_BEATS,
      handStartPlayerOpensMs: 1020,
      handStartOppOpensMs: 1200,
      playerPassToOppMs: 240,
      playerPassToPhaseMs: 210,
      playerPassToShowdownMs: 230,
      playerPassAloneMs: 240,
      playerConcentrateMs: 660,
      playerPowerResolvedMs: 920,
      oppPassMs: 530,
      oppConcentrateResolveMs: 660,
      oppPowerAnnouncedMs: 760,
      oppPowerStartedMs: 600,
      oppPowerTravelMs: 230,
      oppPowerImpactSettleMs: 940,
      reactionBlockedTravelMs: 210,
      reactionBlockedSettleMs: 1180,
      actionCloseMs: 185,
      neutralRestMs: 155,
      turnToOppMs: 390,
      oppChainPulseMs: 250,
      phaseIntroMs: 440,
      phaseCardRevealMs: 880,
      showdownIntroMs: 520,
      showdownFlipRevealMs: 1380,
      reactionCueMs: 310,
      turnToMeMs: 410,
      idleCalloutClearMs: 1020,
    },
    beatsFast: FAST_BEATS_COMMON,
  },
};

export function resolveActiveTransitionDirection(): TransitionDirectionProfile {
  if (typeof window !== 'undefined') {
    const winDir = (window as unknown as { __ARCANE_TRANSITION_DIR?: string }).__ARCANE_TRANSITION_DIR;
    if (winDir && winDir in TRANSITION_DIRECTIONS) {
      return TRANSITION_DIRECTIONS[winDir as TransitionDirectionId];
    }
    try {
      const param = new URLSearchParams(window.location.search).get('transition');
      if (param && param in TRANSITION_DIRECTIONS) {
        return TRANSITION_DIRECTIONS[param as TransitionDirectionId];
      }
      const stored = window.localStorage.getItem('arcane_poker_transition_dir');
      if (stored && stored in TRANSITION_DIRECTIONS) {
        return TRANSITION_DIRECTIONS[stored as TransitionDirectionId];
      }
    } catch {
      // Ignore restricted URL/storage environments
    }
  }
  return TRANSITION_DIRECTIONS[DEFAULT_TRANSITION_DIRECTION_ID];
}

export function resolveActivePacingPreset(): PacingPreset {
  if (typeof window !== 'undefined') {
    const winPreset = (window as unknown as { __ARCANE_PACING_PRESET?: string }).__ARCANE_PACING_PRESET;
    if (winPreset && winPreset in PACING_PRESETS) {
      return PACING_PRESETS[winPreset as PacingPresetId];
    }
    try {
      const param = new URLSearchParams(window.location.search).get('pacing');
      if (param && param in PACING_PRESETS) {
        return PACING_PRESETS[param as PacingPresetId];
      }
      const stored = window.localStorage.getItem('arcane_poker_pacing_preset');
      if (stored && stored in PACING_PRESETS) {
        return PACING_PRESETS[stored as PacingPresetId];
      }
    } catch {
      // Ignore restricted URL/storage environments
    }
  }
  const dir = resolveActiveTransitionDirection();
  return {
    id: DEFAULT_PACING_PRESET_ID,
    label: dir.label,
    description: dir.description,
    useSegmentedBeats: true,
    motion: dir.motion,
    beatsNormal: dir.beatsNormal,
    beatsFast: dir.beatsFast,
  };
}

export function getMotionTokensForSpeed(
  speed: AnimationSpeed,
  preset: PacingPreset = resolveActivePacingPreset(),
): MotionCssTokens | null {
  if (speed === 'reduced') return null;
  return speed === 'fast' ? preset.motion.fast : preset.motion.normal;
}

export function getBeatsForSpeed(
  speed: AnimationSpeed,
  preset: PacingPreset = resolveActivePacingPreset(),
): PacingBeatsConfig {
  return speed === 'fast' ? preset.beatsFast : preset.beatsNormal;
}

export function getTableMotionCssVars(
  speed: AnimationSpeed,
  preset: PacingPreset = resolveActivePacingPreset(),
): Record<string, string> {
  const m = getMotionTokensForSpeed(speed, preset);
  if (!m) {
    return {
      '--anim-fast': '0ms',
      '--anim-dur': '0ms',
      '--anim-deal': '0ms',
      '--anim-flip': '0ms',
      '--anim-fx': '0ms',
      '--anim-vfx-path': '0ms',
      '--anim-vfx-impact-delay': '0ms',
      '--anim-enemy-pulse': '0ms',
      '--anim-phase-pop': '0ms',
      '--anim-delta-float': '0ms',
      '--anim-close': '0ms',
      '--anim-light': '0ms',
      '--anim-banner': '0ms',
    };
  }
  return {
    '--anim-fast': `${m.fastMs}ms`,
    '--anim-dur': `${m.durMs}ms`,
    '--anim-deal': `${m.dealMs}ms`,
    '--anim-flip': `${m.flipMs}ms`,
    '--anim-fx': `${m.fxMs}ms`,
    '--anim-vfx-path': `${m.vfxPathMs}ms`,
    '--anim-vfx-impact-delay': `${m.vfxImpactDelayMs}ms`,
    '--anim-enemy-pulse': `${m.enemyPulseMs}ms`,
    '--anim-phase-pop': `${m.phasePopMs}ms`,
    '--anim-delta-float': `${m.deltaFloatMs}ms`,
    '--anim-close': `${m.closeFadeMs}ms`,
    '--anim-light': `${m.lightShiftMs}ms`,
    '--anim-banner': `${m.bannerSweepMs}ms`,
  };
}
