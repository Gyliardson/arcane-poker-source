import { ModalOverlay } from './ModalOverlay';
import { useI18n, type Translate } from '../i18n';
import { classicEnemyName } from '../i18n/classicText';
import { formatChronicleMessage, phaseName, powerCopy } from '../i18n/gameText';
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TableCandles } from './candles/TableCandles';
import { CARD_ASSETS, HUD_SPRITES, SCENE_SPRITES } from '../assets/pixelAssets';
import { arcaneAudio } from '../audio/AudioEngine';
import {
  cognitiveTelemetry,
  computeReadingBudget,
  READING_PROFILE_EVENT,
  READING_PROFILES,
  resolveActiveReadingProfileId,
  type CognitiveReadingProfile,
  type ReadingProfileId,
} from '../config/cognitiveTiming';
import {
  getMotionTokensForSpeed,
  getTableMotionCssVars,
  resolveActivePacingPreset,
  resolveActiveTransitionDirection,
  type AnimationSpeed,
  type PacingPreset,
  type TransitionDirectionProfile,
} from '../config/pacingConfig';
import type {
  ActionDTO,
  AiPolicyDescDTO,
  JourneyArtifactSpec,
  MatchViewDTO,
  Phase,
  PhaseOrderItemDTO,
  PowerAvailabilityDTO,
  PowerCatalogItem,
  RunDTO,
  StepEventDTO,
  StepSnapshotDTO,
} from '../types/game';
import {
  buildCognitiveSpecForEvent,
  formatHandEvalDisplay,
  formatStepEvent,
  type EventPillState,
} from '../utils/stepEventFormatters';
import {
  buildEventVfxBeam,
  compilePlaybackSequence,
  playStepEventAudio,
  resolvePowerCardFx,
  type PlaybackBeat,
} from '../utils/tableChoreography';
import {
  ArchetypeEmblem,
  CardMiniIcon,
  CheckIcon,
  ChevronsRightIcon,
  CodexIcon,
  CrownIcon,
  CrystalIcon,
  EyeIcon,
  FlagIcon,
  InfoIcon,
  FocusReticleIcon,
  ShieldIcon,
  SilenceIcon,
  SparkIcon,
  SuitPip,
} from './ArcaneIcons';
import { ArtifactSigil } from './ArtifactSigil';
import { PhaseAstrolabeTrack, PhaseEmblemIcon } from './PhaseAstrolabeTrack';
import { PlayingCard, type CardAnimState } from './PlayingCard';
import { CatalystCharges, InvestidaChoice } from './InvestidaChoice';
import { PowerCard } from './PowerCard';
import { PowerSigil } from './PowerSigil';
import { PowerTargetChoice } from './PowerTargetChoice';
import { ShowdownVerdictModal } from './ShowdownVerdictModal';
import { SpellCastCallout } from './SpellCastCallout';
import {
  PriorityHorizonRail,
  TableTransitionLayer,
  type LightingFocusMode,
  type PhaseCeremonyState,
  type PriorityBannerState,
} from './TableTransitionLayer';
import { groupPlaybackScenes, nextSceneBeat } from '../utils/playbackScenes';
import { TableVfxLayer, type TableVfxBeam, type ThreatTether, type VfxAnchorId } from './TableVfxLayer';

import { matchesAction, type GuideAnchor } from '../onboarding/duelGuide';
import { GuideBeaconOverlay } from './journey/GuideBeaconOverlay';

interface Props {
  run: Pick<RunDTO, 'current_encounter' | 'encounter_index'>;
  match: MatchViewDTO;
  stepEvents?: StepEventDTO[];
  sessionSeq?: number;
  animationSpeed?: 'normal' | 'fast' | 'reduced';
  opponentAi: AiPolicyDescDTO | null;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap?: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  /** 'main' = consolidated primary 5-phase duel; 'lab' = comparative strategic lab; 'classic' = v0.5.3 campaign. */
  presentationMode?: 'main' | 'lab' | 'classic';
  onAction: (action: ActionDTO) => void;
  onNextHand: (reservePower?: string) => void;
  onContinueAfterMatch: () => void;
  continueMatchLabel?: string;
  allowFinalVerdictReview?: boolean;
  actionError?: string | null;
  guide?: {
    stepId?: string;
    anchor?: GuideAnchor;
    allowedAction?: ActionDTO | null;
    renderInstruction: (playing: boolean, selectingTarget: boolean, onCancelTarget: () => void) => React.ReactNode;
    options: React.ReactNode;
    verdictExplanation: string;
  };
}

const DEFAULT_PHASE_ORDER: PhaseOrderItemDTO[] = [
  { id: 'flop', label: 'Flop', target_community_count: 3, reveals_sealed: false },
  { id: 'turn', label: 'Turn', target_community_count: 4, reveals_sealed: false },
  { id: 'river', label: 'River', target_community_count: 5, reveals_sealed: false },
];

type TargetMode = {
  powerId: string;
  effectivePowerId: string;
  legalActions: ActionDTO[];
  selectedBoardSlot?: number;
} | null;

const COMPACT_MQ = '(max-height: 780px) and (min-width: 1020px)';

function toStepSnapshot(m: MatchViewDTO): StepSnapshotDTO {
  return {
    effects: m.effects,
    pact_credits: m.pact_credits,
    hand_number: m.hand_number,
    phase: m.phase,
    decision_type: m.decision_type,
    active_player_is_me: m.active_player_is_me,
    first_actor_of_phase_is_me: m.first_actor_of_phase_is_me,
    max_powers_per_hand: m.max_powers_per_hand,
    is_finished: m.is_finished,
    awaiting_next_hand: m.awaiting_next_hand,
    winner_is_me: m.winner_is_me,
    arcana_refill: m.arcana_refill,
    scores: m.scores,
    me: {
      hand: m.me.hand,
      sealed_slots: m.me.sealed_slots,
      sealed_opened_slots: m.me.sealed_opened_slots,
      arcana: m.me.arcana,
      max_arcana: m.me.max_arcana,
      powers_used: m.me.powers_used,
      concentrated: m.me.concentrated,
      acted_this_phase: m.me.acted_this_phase,
      focus: m.me.focus,
      catalyst_charges: m.me.catalyst_charges,
      silenced: m.me.silenced,
      shielded_slots: m.me.shielded_slots,
      known_by_opponent_slots: m.me.known_by_opponent_slots,
      discarded_private: m.me.discarded_private,
      used_powers: m.me.used_powers,
      current_eval: m.me.current_eval,
    },
    opponent: {
      hand_visible: m.opponent.hand_visible,
      sealed_slots: m.opponent.sealed_slots,
      arcana: m.opponent.arcana,
      powers_used: m.opponent.powers_used,
      concentrated: m.opponent.concentrated,
      acted_this_phase: m.opponent.acted_this_phase,
      focus: m.opponent.focus,
      catalyst_charges: m.opponent.catalyst_charges,
      silenced: m.opponent.silenced,
      shielded_slots: m.opponent.shielded_slots,
      discarded_private_count: m.opponent.discarded_private_count,
      known_powers: m.opponent.known_powers,
      power_history: m.opponent.power_history,
      used_powers: m.opponent.used_powers,
      last_non_mirror_power: m.opponent.last_non_mirror_power,
    },
    board: m.board,
    private_intel: m.private_intel,
    pending_reaction: m.pending_reaction,
  };
}

export const GameTable: React.FC<Props> = ({
  run,
  match,
  stepEvents = [],
  sessionSeq = 0,
  animationSpeed = 'normal',
  opponentAi,
  powersMap,
  artifactsMap,
  busy,
  presentationMode = 'classic',
  onAction,
  onNextHand,
  onContinueAfterMatch,
  continueMatchLabel,
  allowFinalVerdictReview = false,
  actionError,
  guide,
}) => {
  const { t } = useI18n();
  const displayPower = (id?: string | null) => id ? t('content.power.' + id + '.name', {}, powersMap[id]?.name ?? id) : '';
  const guidedTable = Boolean(guide);
  const decisionError = actionError && <p role="alert" className="decision-error">{actionError}</p>;
  const suitName = (suit: string) => t('game.suit.' + suit);
  const [targetMode, setTargetMode] = useState<TargetMode>(null);
  const targetTrigger = useRef<HTMLButtonElement>(null);
  const focusTargetOnOpen = useRef(false);
  const [ecoModalOpen, setEcoModalOpen] = useState<{ powerId: string; actions: ActionDTO[] } | null>(null);
  const [ecoSelectedDisc, setEcoSelectedDisc] = useState<number>(0);
  const [escolhaDrawnIdx, setEscolhaDrawnIdx] = useState<number>(0);
  const [showDiscardsPopover, setShowDiscardsPopover] = useState(false);
  const [showDockRules, setShowDockRules] = useState(false);
  const [reviewedVerdictSeq, setReviewedVerdictSeq] = useState<number | null>(null);
  const tableFocus = useRef<HTMLDivElement>(null);
  const chronicleTitleId = useId();
  const reactionDetailsId = useId();

  const [processedSeqState, setProcessedSeqState] = useState<number>(-1);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number | null>(null);
  const [isPlaybackPaused, setIsPlaybackPaused] = useState<boolean>(false);
  const [queuedBeats, setQueuedBeats] = useState<PlaybackBeat[]>([]);
  const [queuedEvents, setQueuedEvents] = useState<StepEventDTO[]>([]);
  const [readingProfileId, setReadingProfileId] = useState<ReadingProfileId>(() =>
    resolveActiveReadingProfileId(),
  );
  const [callout, setEventPill] = useState<{
    event: StepEventDTO;
    key: number;
    exiting?: boolean;
    headlineOnly?: boolean;
    isTrivial?: boolean;
  } | null>(null);
  const [causalSummary, setCausalSummary] = useState<StepEventDTO[]>([]);
  const [justCastOppPower, setJustCastOppPower] = useState<string | null>(null);
  const [rivalDisclosure, setRivalDisclosure] = useState<'guardian' | 'powers' | null>(null);
  const rivalDisclosureId = useId();
  const rivalDisclosureRef = useRef<HTMLDivElement>(null);
  const rivalTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [arcanaDelta, setArcanaDelta] = useState<{ val: number; key: number } | null>(null);
  const [oppArcanaDelta, setOppArcanaDelta] = useState<{ val: number; key: number } | null>(null);
  const [deckScryKey, setDeckScryKey] = useState<number>(0);
  const [sigilPulseKey, setSigilPulseKey] = useState<number>(0);
  const [handoffPulseKey, setHandoffPulseKey] = useState<number>(0);
  const [vfxBeam, setVfxBeam] = useState<TableVfxBeam | null>(null);
  const [phaseCeremony, setPhaseCeremony] = useState<PhaseCeremonyState | null>(null);
  const [priorityBanner, setPriorityBanner] = useState<PriorityBannerState | null>(null);
  const [oppChainPulseKey, setOppChainPulseKey] = useState<number>(0);
  const [anticipatingSlot, setAnticipatingSlot] = useState<number | null>(null);
  const [isExhaling, setIsExhaling] = useState<boolean>(false);

  const privateCount = match.private_cards_count ?? Math.max(2, match.me.hand.length);
  const communityMax = match.community_max_count ?? 5;
  const phaseOrder = match.phase_order && match.phase_order.length > 0 ? match.phase_order : DEFAULT_PHASE_ORDER;
  const initialCommunityCount = phaseOrder[0]?.target_community_count ?? 3;

  const [holeAnim, setHoleAnim] = useState<CardAnimState[]>([null, null, null]);
  const [boardAnim, setBoardAnim] = useState<CardAnimState[]>([null, null, null, null, null, null]);
  const [oppAnim, setOppAnim] = useState<CardAnimState[]>([null, null, null]);
  const [holeRecentTag, setHoleRecentTag] = useState<(string | null)[]>([null, null, null]);
  const [oppRecentTag, setOppRecentTag] = useState<(string | null)[]>([null, null, null]);
  const [boardRecentTag, setBoardRecentTag] = useState<(string | null)[]>([null, null, null, null, null, null]);
  const [holeFxGen, setHoleFxGen] = useState<number[]>([0, 0, 0]);
  const [oppFxGen, setOppFxGen] = useState<number[]>([0, 0, 0]);
  const [boardFxGen, setBoardFxGen] = useState<number[]>([0, 0, 0, 0, 0, 0]);

  const [enemyPulsing, setEnemyPulsing] = useState(false);
  const seqRef = useRef(1);
  const arenaRef = useRef<HTMLElement | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const policyDetailsId = useId();
  const discardWrapRef = useRef<HTMLDivElement | null>(null);
  const playbackTimerRef = useRef<number | null>(null);
  const idleClearTimersRef = useRef<number[]>([]);
  const beatsRef = useRef<PlaybackBeat[]>([]);
  const queueCompilerRef = useRef<((translate: Translate, rival: string) => PlaybackBeat[]) | null>(null);
  const queueLanguageRef = useRef(t);
  const eventsRef = useRef<StepEventDTO[]>([]);
  const beatIdxRef = useRef<number | null>(null);
  const beatStartedAtRef = useRef<number>(0);
  const beatRemainingMsRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const matchRef = useRef<MatchViewDTO>(match);
  const speedRef = useRef<AnimationSpeed>(animationSpeed);
  const handoffAudioFiredRef = useRef<boolean>(false);
  const lastProcessedSeqRef = useRef<number>(-1);
  const lastSeenHandRef = useRef<number>(-1);
  const prevDecisionRef = useRef<string>(match.decision_type);
  const prevMatchSnapshotRef = useRef<StepSnapshotDTO | null>(null);
  const prevLogSeqRef = useRef<number>(-1);
  const showdownAudioPlayedHandRef = useRef<string>('');
  const guardianIntroKeyRef = useRef<string>('');

  matchRef.current = match;
  speedRef.current = animationSpeed;

  useEffect(() => {
    const onProfileChange = (e: Event) => {
      const next = (e as CustomEvent<ReadingProfileId>).detail;
      if (next && next in READING_PROFILES) {
        setReadingProfileId(next);
      }
    };
    window.addEventListener(READING_PROFILE_EVENT, onProfileChange);
    return () => window.removeEventListener(READING_PROFILE_EVENT, onProfileChange);
  }, []);

  const encounter = run.current_encounter;
  const enemy = { ...encounter, name: t('journey.enemy.' + encounter.enemy_id + '.name', {}, classicEnemyName(t, encounter.enemy_id, encounter.name)) };
  const formatEvent = (event: StepEventDTO) => formatStepEvent(event, powersMap, enemy.name, t, match.viewer_id);
  const formattedCallout = callout && formatEvent(callout.event);
  const eventPill: EventPillState | null = callout && formattedCallout ? {
    ...formattedCallout, key: callout.key, exiting: callout.exiting,
    detail: callout.headlineOnly ? undefined : formattedCallout.detail, isTrivial: callout.isTrivial,
  } : null;
  const readingProfile: CognitiveReadingProfile = READING_PROFILES[readingProfileId];
  const transitionDir: TransitionDirectionProfile = resolveActiveTransitionDirection();
  const pacingPreset: PacingPreset = resolveActivePacingPreset();
  const motionTokens = getMotionTokensForSpeed(animationSpeed, pacingPreset);
  const beatsCfg = animationSpeed === 'fast' ? transitionDir.beatsFast : transitionDir.beatsNormal;
  const tableMotionStyle = useMemo(
    () => getTableMotionCssVars(animationSpeed, pacingPreset) as React.CSSProperties,
    [animationSpeed, pacingPreset],
  );

  const clearPlaybackTimer = useCallback(() => {
    if (playbackTimerRef.current !== null) {
      window.clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
  }, []);

  const clearIdleTimers = useCallback(() => {
    for (const id of idleClearTimersRef.current) {
      window.clearTimeout(id);
    }
    idleClearTimersRef.current = [];
  }, []);

  const measureDomRedundancyCounts = () => {
    const root = arenaRef.current;
    if (!root) return { priorityCount: 1, calloutCount: 0 };
    const priorityCount = root.querySelectorAll(
      '[data-testid="priority-horizon-rail"], [data-testid="turn-status-chip"], [data-testid="opp-active-beacon"], [data-testid="my-active-beacon"]',
    ).length;
    const calloutCount = root.querySelectorAll(
      '[data-testid="arcane-event-pill"], [data-testid="phase-transition-banner"], [data-testid="deck-notice-pill"], .opp-action-bubble',
    ).length;
    return { priorityCount, calloutCount };
  };

  const scheduleIdleCleanup = (speed: AnimationSpeed, delayMs?: number) => {
    clearIdleTimers();
    if (!transitionDir.clearCalloutOnIdle || speed === 'reduced') return;
    const waitMs = delayMs ?? (speed === 'fast' ? 650 : readingProfile.idleSelfCalloutClearMs);
    const fadeMs = motionTokens ? motionTokens.closeFadeMs : 180;
    const t1 = window.setTimeout(() => {
      cognitiveTelemetry.finishActive(false);
      setEventPill((prev) => (prev ? { ...prev, exiting: true } : null));
      setPhaseCeremony((prev) => (prev ? { ...prev, exiting: true } : null));
      setPriorityBanner((prev) => (prev ? { ...prev, exiting: true } : null));
    }, Math.max(0, waitMs));
    const t2 = window.setTimeout(() => {
      setEventPill(null);
      setPhaseCeremony(null);
      setPriorityBanner(null);
    }, Math.max(0, waitMs) + fadeMs);
    idleClearTimersRef.current = [t1, t2];
  };

  const applyCardEffectsAndResources = (
    ev: StepEventDTO,
    speed: AnimationSpeed,
    cumulativeMode: boolean,
    fxKey: number,
  ) => {
    if (ev.actor_is_me === false) {
      if (ev.power_id) setJustCastOppPower(ev.power_id);
      if (
        ev.arcana_before !== null &&
        ev.arcana_after !== null &&
        ev.arcana_after !== ev.arcana_before
      ) {
        setOppArcanaDelta({ val: ev.arcana_after - ev.arcana_before, key: fxKey });
      }
    } else if (
      ev.actor_is_me === true &&
      ev.arcana_before !== null &&
      ev.arcana_after !== null &&
      ev.arcana_after !== ev.arcana_before
    ) {
      setArcanaDelta({ val: ev.arcana_after - ev.arcana_before, key: fxKey });
    }

    if (ev.kind === 'hand_start') {
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
        setOppAnim(['deal-opp', 'deal-opp', privateCount === 3 ? 'deal-opp' : null]);
        setHoleAnim(['deal', 'deal', privateCount === 3 ? 'deal' : null]);
        setBoardAnim(
          Array.from({ length: 6 }, (_, i) => (i < initialCommunityCount ? 'reveal' : null)) as CardAnimState[],
        );
      }
      return;
    }

    if (ev.kind === 'sealed_reveal') {
      const sSlot = ev.sealed_slot ?? ev.target_slot ?? 2;
      setHoleRecentTag((prev) => {
        const next = [...prev];
        next[sSlot] = 'card.recent.unsealed';
        return next;
      });
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
        setHoleAnim((prev) => {
          const next = [...prev];
          next[sSlot] = 'sealed-unseal';
          return next;
        });
        setHoleFxGen((prev) => prev.map((n, i) => (i === sSlot ? n + 1 : n)));
      }
      return;
    }

    if (ev.kind === 'phase_advance') {
      // Hygiene: clear stale previous-phase card tags before revealing Turn/River/etc.
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      setJustCastOppPower(null);
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
      }
      const slotsToReveal =
        ev.community_slots && ev.community_slots.length > 0
          ? ev.community_slots
          : (() => {
              const cardFx = resolvePowerCardFx(ev);
              return cardFx.zone === 'board' && cardFx.slot !== null ? [cardFx.slot] : [];
            })();
      if (slotsToReveal.length > 0) {
        const cardFx = resolvePowerCardFx(ev);
        if (cardFx.tag) {
          setBoardRecentTag((prev) => {
            const next = [...prev];
            for (const s of slotsToReveal) next[s] = cardFx.tag;
            return next;
          });
        }
        if (speed !== 'reduced' && cardFx.anim) {
          setBoardAnim(() => {
            const next: CardAnimState[] = [null, null, null, null, null, null];
            for (const s of slotsToReveal) next[s] = cardFx.anim;
            return next;
          });
          setBoardFxGen((prev) => prev.map((n, i) => (slotsToReveal.includes(i) ? n + 1 : n)));
        }
      }
      return;
    }

    if (ev.kind === 'showdown') {
      // Dramatic table reveal: flip opponent hole cards in place before Verdict modal
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
        setOppAnim(['flip', 'flip', privateCount === 3 ? 'flip' : null]);
        setOppFxGen((prev) => prev.map((n) => n + 1));
      }
      return;
    }

    if (ev.kind === 'power_started' && ev.target_zone === 'deck') {
      if (speed !== 'reduced') setDeckScryKey(fxKey);
      return;
    }

    if (ev.kind === 'power_resolved' || ev.kind === 'reaction_blocked') {
      const cardFx = resolvePowerCardFx(ev);
      if (cardFx.zone === 'opp_hand' && cardFx.slot !== null) {
        const s = cardFx.slot;
        setOppRecentTag((prev) => {
          const next = cumulativeMode ? [...prev] : [null, null, null];
          next[s] = cardFx.tag;
          return next;
        });
        if (speed !== 'reduced' && cardFx.anim) {
          setOppAnim((prev) => {
            const next: CardAnimState[] = cumulativeMode ? [...prev] : [null, null, null];
            next[s] = cardFx.anim;
            return next;
          });
          setOppFxGen((prev) => prev.map((n, i) => (i === s ? n + 1 : n)));
        }
      } else if (cardFx.zone === 'my_hand' && cardFx.slot !== null) {
        const s = cardFx.slot;
        setHoleRecentTag((prev) => {
          const next = cumulativeMode ? [...prev] : [null, null, null];
          next[s] = cardFx.tag;
          return next;
        });
        if (speed !== 'reduced' && cardFx.anim) {
          setHoleAnim((prev) => {
            const next: CardAnimState[] = cumulativeMode ? [...prev] : [null, null, null];
            next[s] = cardFx.anim;
            return next;
          });
          setHoleFxGen((prev) => prev.map((n, i) => (i === s ? n + 1 : n)));
        }
      } else if (cardFx.zone === 'board' && cardFx.slot !== null) {
        const s = cardFx.slot;
        setBoardRecentTag((prev) => {
          const next = cumulativeMode ? [...prev] : [null, null, null, null, null, null];
          next[s] = cardFx.tag;
          return next;
        });
        if (speed !== 'reduced' && cardFx.anim) {
          setBoardAnim((prev) => {
            const next: CardAnimState[] = cumulativeMode ? [...prev] : [null, null, null, null, null, null];
            next[s] = cardFx.anim;
            return next;
          });
          setBoardFxGen((prev) => prev.map((n, i) => (i === s ? n + 1 : n)));
        }
      } else if (ev.target_zone === 'deck') {
        // Purely visual cyan scry shimmer on deck; no competing duplicate deck text pill
        if (speed !== 'reduced') setDeckScryKey(fxKey);
      }
    }
  };

  const applyEventVisuals = (
    ev: StepEventDTO,
    speed: AnimationSpeed,
    cumulativeMode: boolean,
    playAudio: boolean,
    preserveBeam = false,
    beamMode: 'cast' | 'aim' = 'cast',
    showCallout = true,
  ) => {
    seqRef.current += 1;
    const fxKey = seqRef.current;

    const isTrivial = ev.kind === 'pass' || ev.kind === 'concentrate';
    if (showCallout) setEventPill({ event: ev, key: fxKey, isTrivial });

    if (playAudio) {
      playStepEventAudio(ev, speed, pacingPreset);
    }

    if (ev.actor_is_me === false && speed !== 'reduced') {
      setEnemyPulsing(true);
    }

    if (!preserveBeam) {
      if (speed !== 'reduced') {
        const beam = buildEventVfxBeam(ev, powersMap, fxKey, beamMode);
        setVfxBeam(beam);
      } else {
        setVfxBeam(null);
      }
    }

    applyCardEffectsAndResources(ev, speed, cumulativeMode, fxKey);
  };

  const applyBeatVisuals = (beat: PlaybackBeat, speed: AnimationSpeed) => {
    const ev = beat.event;

    if (beat.phase === 'action_close') {
      setIsExhaling(true);
      setEventPill((prev) => (prev ? { ...prev, exiting: true } : null));
      setVfxBeam((prev) => (prev ? { ...prev, exiting: true } : null));
      setPhaseCeremony((prev) => (prev ? { ...prev, exiting: true } : null));
      setPriorityBanner((prev) => (prev ? { ...prev, exiting: true } : null));
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setAnticipatingSlot(null);
      return;
    }

    if (beat.phase === 'neutral_rest') {
      setIsExhaling(true);
      setEventPill(null);
      setVfxBeam(null);
      setPhaseCeremony(null);
      setPriorityBanner(null);
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setAnticipatingSlot(null);
      return;
    }

    if (beat.phase === 'turn_to_opp') {
      setIsExhaling(false);
      setEventPill(null);
      setVfxBeam(null);
      setPhaseCeremony(null);
      setAnticipatingSlot(null);
      seqRef.current += 1;
      setPriorityBanner({
        kind: 'opp',
        title: t('game.rivalTurn', { enemy: enemy.name }),
        subtitle: beat.transitionSubtitle,
        key: seqRef.current,
      });
      if (speed !== 'reduced') {
        arcaneAudio.play('turn_opponent', { volume: 0.54, pan: 0.12, throttleMs: 280 });
      }
      return;
    }

    if (beat.phase === 'opp_chain_step') {
      // Calm non-verbal boundary pulse on opponent crest & horizon rail (no flashing sub-fixation text)
      setIsExhaling(false);
      setEventPill(null);
      setVfxBeam(null);
      setPhaseCeremony(null);
      setAnticipatingSlot(null);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      setOppChainPulseKey(fxKey);
      setPriorityBanner({
        kind: 'opp_chain',
        title: t('game.rivalTurn', { enemy: enemy.name }),
        key: fxKey,
      });
      return;
    }

    if (beat.phase === 'phase_intro') {
      setIsExhaling(false);
      setEventPill(null);
      setVfxBeam(null);
      setPriorityBanner(null);
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
      }
      const targetPhase: Phase = beat.transitionPhaseTarget || (ev.to_phase as Phase) || 'turn';
      const firstRevealSlot =
        ev.community_slot != null
          ? ev.community_slot
          : targetPhase === 'turn'
          ? 3
          : targetPhase === 'river'
          ? 4
          : null;
      setAnticipatingSlot(firstRevealSlot);
      setPhaseCeremony({
        phase: targetPhase,
        title: phaseName(t, targetPhase).toUpperCase(),
        subtitle: beat.transitionSubtitle,
        key: fxKey,
      });
      if (beat.playAudio) {
        if (targetPhase === 'revelacao') {
          arcaneAudio.play('phase_revelacao', { volume: 0.88 });
        } else if (targetPhase === 'convergencia') {
          arcaneAudio.play('phase_convergencia', { volume: 0.90 });
        } else if (targetPhase === 'ascensao') {
          arcaneAudio.play('phase_ascensao', { volume: 0.92 });
        } else if (targetPhase === 'river' || targetPhase === 'destino') {
          arcaneAudio.play('phase_river', { volume: 0.92 });
        } else {
          arcaneAudio.play('phase_turn', { volume: 0.88 });
        }
      }
      return;
    }

    if (beat.phase === 'phase_reveal') {
      setIsExhaling(false);
      setAnticipatingSlot(null);
      setPriorityBanner(null);
      setPhaseCeremony((prev) => (prev ? { ...prev, exiting: true } : null));
      applyEventVisuals(ev, speed, beat.cumulativeMode, false, false, 'cast');
      if (ev.was_predicted && speed !== 'reduced') {
        arcaneAudio.play('focus_gain', { volume: 0.65, delayMs: speed === 'fast' ? 90 : 200 });
      }
      return;
    }

    if (beat.phase === 'showdown_intro') {
      setIsExhaling(false);
      setEventPill(null);
      setVfxBeam(null);
      setPriorityBanner(null);
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setAnticipatingSlot(null);
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      if (speed !== 'reduced') {
        setSigilPulseKey(fxKey);
        arcaneAudio.duckAmbient(1500);
        arcaneAudio.play('card_reveal_major', { volume: 0.82 });
      }
      setPhaseCeremony({
        phase: 'showdown',
        title: phaseName(t, 'showdown').toUpperCase(),
        subtitle: beat.transitionSubtitle || t('game.cardsRevealed'),
        key: fxKey,
      });
      return;
    }

    if (beat.phase === 'showdown_reveal') {
      setIsExhaling(false);
      setPriorityBanner(null);
      setPhaseCeremony((prev) => (prev ? { ...prev, exiting: true } : null));
      setEventPill(null);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      if (beat.playAudio) {
        playStepEventAudio(ev, speed, pacingPreset);
      }
      applyCardEffectsAndResources(ev, speed, beat.cumulativeMode, fxKey);
      return;
    }

    if (beat.phase === 'reaction_cue') {
      setIsExhaling(false);
      setEventPill((prev) => (prev ? { ...prev, exiting: true } : null));
      setPhaseCeremony(null);
      seqRef.current += 1;
      setPriorityBanner({
        kind: 'reaction',
        title: t('game.defend'),
        key: seqRef.current,
      });
      return;
    }

    if (beat.phase === 'turn_to_me') {
      setIsExhaling(false);
      setEventPill(null);
      setVfxBeam(null);
      setPhaseCeremony(null);
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setAnticipatingSlot(null);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      if (speed !== 'reduced') {
        setHandoffPulseKey(fxKey);
      }
      setPriorityBanner({
        kind: 'me',
        title: t('game.yourTurn'),
        subtitle: beat.transitionSubtitle,
        key: fxKey,
      });
      handoffAudioFiredRef.current = true;
      arcaneAudio.play('turn_yours', { volume: 0.68, throttleMs: 260 });
      return;
    }

    if (beat.phase === 'breath') {
      setVfxBeam(null);
      setEventPill(null);
      setJustCastOppPower(null);
      return;
    }

    if (beat.phase === 'handoff_pause') {
      setVfxBeam(null);
      return;
    }

    if (beat.phase === 'opp_intent') {
      setVfxBeam(null);
      setEventPill(null);
      setJustCastOppPower(null);
      if (speed !== 'reduced') {
        arcaneAudio.play('turn_opponent', { volume: 0.52, pan: 0.12, throttleMs: 320 });
      }
      return;
    }

    if (beat.phase === 'spell_launch') {
      setIsExhaling(false);
      setPriorityBanner(null);
      setPhaseCeremony(null);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      // Show the clean natural headline immediately without flashing transient location jargon
      setEventPill({ event: ev, key: fxKey, headlineOnly: true });
      if (beat.playAudio) {
        playStepEventAudio(ev, speed, pacingPreset);
      }
      if (ev.actor_is_me === false && speed !== 'reduced') {
        setEnemyPulsing(true);
      }
      if (speed !== 'reduced') {
        setVfxBeam(buildEventVfxBeam(ev, powersMap, fxKey, 'cast'));
      }
      return;
    }

    if (beat.phase === 'spell_impact') {
      setIsExhaling(false);
      seqRef.current += 1;
      const fxKey = seqRef.current;
      setEventPill((prev) => ({ event: ev, key: prev?.key ?? fxKey }));
      applyCardEffectsAndResources(ev, speed, beat.cumulativeMode, fxKey);
      return;
    }

    setIsExhaling(false);
    setPriorityBanner(null);
    setAnticipatingSlot(null);
    if (ev.kind === 'hand_start' && transitionDir.useTransitionPipeline && speed !== 'reduced') {
      seqRef.current += 1;
      const opener = ev.first_actor_is_me ? t('game.myOpener') : t('game.rivalOpener', { enemy: enemy.name });
      const startPhaseLabel = phaseName(t, ev.phase).toUpperCase();
      setPhaseCeremony({
        phase: ev.phase,
        title: t('game.handOpening', { number: ev.hand_number + 1, phase: startPhaseLabel }).toUpperCase(),
        subtitle: opener,
        key: seqRef.current,
      });
      if (transitionDir.phaseCeremonyStyle !== 'stepper') {
        setEventPill(null);
        if (beat.playAudio) {
          playStepEventAudio(ev, speed, pacingPreset);
        }
        applyCardEffectsAndResources(ev, speed, beat.cumulativeMode, seqRef.current);
        return;
      }
    } else {
      setPhaseCeremony(null);
    }

    applyEventVisuals(
      ev,
      speed,
      beat.cumulativeMode,
      beat.playAudio,
      Boolean(beat.preserveBeam),
      beat.beamMode ?? 'cast',
    );
  };

  const triggerPriorityHandoff = (
    events: StepEventDTO[],
    finalMatch: MatchViewDTO,
    speed: AnimationSpeed,
  ) => {
    if (!finalMatch.active_player_is_me || finalMatch.decision_type !== 'normal') return;
    if (finalMatch.awaiting_next_hand || finalMatch.is_finished) return;
    // Skip redundant handoff chime if player just used instant-prep Pressagio (kept priority)
    const lastEv = events[events.length - 1];
    if (lastEv?.actor_is_me === true && lastEv.consumes_phase_action === false) return;

    seqRef.current += 1;
    if (speed !== 'reduced') {
      setHandoffPulseKey(seqRef.current);
    }
    arcaneAudio.play('turn_yours', { volume: 0.66, throttleMs: 260 });
  };

  const finishPlaybackSequence = () => {
    queueCompilerRef.current = null;
    clearPlaybackTimer();
    cognitiveTelemetry.finishActive(false);
    beatIdxRef.current = null;
    isPausedRef.current = false;
    setActiveBeatIdx(null);
    setIsPlaybackPaused(false);
    setVfxBeam(null);
    setIsExhaling(false);
    setAnticipatingSlot(null);
    setPhaseCeremony(null);
    if (transitionDir.clearCalloutOnIdle) {
      setEventPill(null);
      setPriorityBanner((prev) => (prev ? { ...prev, exiting: true } : null));
      const fadeMs = motionTokens ? motionTokens.closeFadeMs : 180;
      const tClear = window.setTimeout(() => setPriorityBanner(null), fadeMs);
      idleClearTimersRef.current = [tClear];
    }
    if (!handoffAudioFiredRef.current) {
      triggerPriorityHandoff(eventsRef.current, matchRef.current, speedRef.current);
    }
  };

  const recordReadingExposure = (beat: PlaybackBeat, resumedMs?: number) => {
    const meta = beat.cognitiveMeta;
    if (!meta) return;
    const counts = measureDomRedundancyCounts();
    cognitiveTelemetry.startExposure({
      profileId: readingProfileId,
      animationSpeed: speedRef.current,
      beatPhase: beat.phase,
      eventKind: beat.event.kind,
      category: meta.category,
      headline: meta.headline,
      detail: meta.detail,
      plannedNominalMs: resumedMs ?? beat.durationMs,
      plannedLegibleMs: meta.plannedLegibleMs,
      enterOverheadMs: resumedMs === undefined ? meta.enterOverheadMs : 0,
      concurrentPriorityCount: counts.priorityCount,
      concurrentCalloutCount: Math.max(1, counts.calloutCount),
    });
  };

  const startBeatAt = (idx: number) => {
    clearPlaybackTimer();
    const list = beatsRef.current;
    if (idx < 0 || idx >= list.length) {
      finishPlaybackSequence();
      return;
    }

    const beat = list[idx];
    beatIdxRef.current = idx;
    setActiveBeatIdx(idx);
    applyBeatVisuals(beat, speedRef.current);

    if (beat.cognitiveMeta) {
      recordReadingExposure(beat);
    } else if (beat.phase === 'action_close' || beat.phase === 'neutral_rest' || beat.phase === 'opp_chain_step') {
      cognitiveTelemetry.finishActive(false);
    }

    beatRemainingMsRef.current = beat.durationMs;
    beatStartedAtRef.current = performance.now();
    if (!isPausedRef.current) {
      playbackTimerRef.current = window.setTimeout(() => {
        startBeatAt(idx + 1);
      }, beat.durationMs);
    }
  };

  useLayoutEffect(() => {
    const seqChanged = sessionSeq !== lastProcessedSeqRef.current;
    const handChanged = match.hand_number !== lastSeenHandRef.current;
    if (!seqChanged && !handChanged && lastProcessedSeqRef.current !== -1) {
      return;
    }

    clearPlaybackTimer();
    clearIdleTimers();
    cognitiveTelemetry.finishActive(false);
    isPausedRef.current = false;
    setIsPlaybackPaused(false);
    handoffAudioFiredRef.current = false;
    setPhaseCeremony(null);
    setPriorityBanner(null);
    setAnticipatingSlot(null);
    setIsExhaling(false);
    lastProcessedSeqRef.current = sessionSeq;
    setProcessedSeqState(sessionSeq);

    const initialPreSnapshot = prevMatchSnapshotRef.current;
    const initialLogSeq = prevLogSeqRef.current;

    if (prevDecisionRef.current !== 'escolha_arcana' && match.decision_type === 'escolha_arcana') {
      setEscolhaDrawnIdx(0);
    }

    if (
      match.hand_number === 1 &&
      enemy.is_boss &&
      enemy.guardian_ability &&
      stepEvents.some((e) => e.kind === 'hand_start')
    ) {
      const bossKey = `${run.encounter_index}-${enemy.enemy_id}-${match.hand_number}`;
      if (guardianIntroKeyRef.current !== bossKey) {
        guardianIntroKeyRef.current = bossKey;
        arcaneAudio.play('guardian_intro', { volume: 0.78, delayMs: 260 });
      }
    }
    prevDecisionRef.current = match.decision_type;

    const isNewHand =
      lastSeenHandRef.current === -1 ||
      handChanged ||
      stepEvents.some((e) => e.kind === 'hand_start');
    lastSeenHandRef.current = match.hand_number;

    prevMatchSnapshotRef.current = toStepSnapshot(match);
    prevLogSeqRef.current =
      match.public_log.length > 0 ? match.public_log[match.public_log.length - 1].seq : -1;

    // Clean ephemeral state on hand switch or F5 resync
    if (isNewHand || stepEvents.length === 0) {
      setTargetMode(null);
      setEcoModalOpen(null);
      setShowDiscardsPopover(false);
      setEscolhaDrawnIdx(0);
      setArcanaDelta(null);
      setOppArcanaDelta(null);
      setJustCastOppPower(null);
      setVfxBeam(null);
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      setCausalSummary([]);
      if (stepEvents.length === 0) {
        setEventPill(null);
        beatIdxRef.current = null;
        beatsRef.current = [];
        eventsRef.current = [];
        setActiveBeatIdx(null);
        setQueuedBeats([]);
        setQueuedEvents([]);
        if (animationSpeed !== 'reduced') {
          setOppAnim(['deal-opp', 'deal-opp', privateCount === 3 ? 'deal-opp' : null]);
          setHoleAnim(['deal', 'deal', privateCount === 3 ? 'deal' : null]);
          setBoardAnim(
            Array.from({ length: 6 }, (_, i) => (i < initialCommunityCount ? 'reveal' : null)) as CardAnimState[],
          );
        } else {
          setOppAnim([null, null, null]);
          setHoleAnim([null, null, null]);
          setBoardAnim([null, null, null, null, null, null]);
        }
        return;
      }
    } else {
      setJustCastOppPower(null);
      setVfxBeam(null);
      setHoleRecentTag([null, null, null]);
      setOppRecentTag([null, null, null]);
      setBoardRecentTag([null, null, null, null, null, null]);
      setOppAnim([null, null, null]);
      setHoleAnim([null, null, null]);
      setBoardAnim([null, null, null, null, null, null]);
    }

    setCausalSummary(stepEvents);

    // Reduced Motion: 0 CSS animations AND persistent readable summary (never auto-expires or speeds up reading!)
    if (animationSpeed === 'reduced') {
      beatIdxRef.current = null;
      beatsRef.current = [];
      eventsRef.current = [];
      setActiveBeatIdx(null);
      setQueuedBeats([]);
      setQueuedEvents([]);
      const lastEvent = stepEvents[stepEvents.length - 1];
      const focalEvent = match.rules_version.startsWith('lab-p03.2a:')
        ? [...stepEvents].reverse().find((ev) => ev.kind === 'power_resolved' || ev.kind === 'reaction_blocked') ?? lastEvent
        : lastEvent;
      stepEvents.forEach((ev) => {
        applyEventVisuals(ev, 'reduced', true, ev === focalEvent, false, 'cast', ev === focalEvent);
      });
      return;
    }

    if (stepEvents.length === 1 && stepEvents[0].kind !== 'showdown' && !guidedTable) {
      beatIdxRef.current = null;
      beatsRef.current = [];
      eventsRef.current = [];
      setActiveBeatIdx(null);
      setQueuedBeats([]);
      setQueuedEvents([]);
      const ev0 = stepEvents[0];
      const formatted0 = formatStepEvent(ev0, powersMap, enemy.name, t, match.viewer_id);
      const budget0 = computeReadingBudget(
        buildCognitiveSpecForEvent(ev0, formatted0, {
          enterUnreadableMs: ev0.kind === 'hand_start' ? 260 : 160,
        }),
        readingProfile,
        animationSpeed,
      );
      applyEventVisuals(ev0, animationSpeed, false, true);
      const counts = measureDomRedundancyCounts();
      cognitiveTelemetry.startExposure({
        profileId: readingProfileId,
        animationSpeed,
        beatPhase: ev0.kind === 'hand_start' ? 'phase_intro' : 'event',
        eventKind: ev0.kind,
        category: budget0.category,
        headline: formatted0.title,
        detail: formatted0.detail,
        plannedNominalMs: budget0.nominalBeatMs,
        plannedLegibleMs: budget0.targetLegibleMs,
        enterOverheadMs: budget0.enterOverheadMs,
        concurrentPriorityCount: counts.priorityCount,
        concurrentCalloutCount: Math.max(1, counts.calloutCount),
      });

      if (ev0.kind === 'hand_start') {
        if (transitionDir.useTransitionPipeline) {
          seqRef.current += 1;
          const opener = ev0.first_actor_is_me ? t('game.myOpener') : t('game.rivalOpener', { enemy: enemy.name });
          const startPhaseLabel = phaseName(t, ev0.phase).toUpperCase();
          setPhaseCeremony({
            phase: ev0.phase,
            title: t('game.handOpening', { number: ev0.hand_number + 1, phase: startPhaseLabel }).toUpperCase(),
            subtitle: opener,
            key: seqRef.current,
          });
          if (transitionDir.phaseCeremonyStyle !== 'stepper') {
            setEventPill(null);
          }
        }
        playbackTimerRef.current = window.setTimeout(() => {
          triggerPriorityHandoff(stepEvents, match, animationSpeed);
          scheduleIdleCleanup(animationSpeed, 0);
        }, budget0.nominalBeatMs);
      } else {
        scheduleIdleCleanup(animationSpeed, budget0.nominalBeatMs);
      }
      return;
    }

    const willReturnPriorityToPlayer =
      match.active_player_is_me &&
      match.decision_type === 'normal' &&
      !match.awaiting_next_hand &&
      !match.is_finished;

    const willOpenReactionWindow =
      match.active_player_is_me &&
      match.decision_type === 'reaction' &&
      Boolean(match.pending_reaction);

    const compile = (translate: Translate, rival: string) => compilePlaybackSequence(
      translate,
      match.viewer_id,
      stepEvents,
      isNewHand ? null : initialPreSnapshot,
      animationSpeed,
      willReturnPriorityToPlayer,
      pacingPreset,
      isNewHand ? -1 : initialLogSeq,
      willOpenReactionWindow,
      transitionDir,
      powersMap,
      rival,
      readingProfile,
    );
    const compiled = compile(t, enemy.name);

    if (compiled.length === 0) {
      beatIdxRef.current = null;
      beatsRef.current = [];
      eventsRef.current = [];
      setActiveBeatIdx(null);
      setQueuedBeats([]);
      setQueuedEvents([]);
      return;
    }

    // Pauseable, single-beat cognitive choreography runner
    queueCompilerRef.current = compile;
    queueLanguageRef.current = t;
    eventsRef.current = stepEvents;
    beatsRef.current = compiled;
    setQueuedEvents(stepEvents);
    setQueuedBeats(compiled);
    startBeatAt(0);
  }, [match, stepEvents, sessionSeq, animationSpeed, powersMap, enemy.name, t, guidedTable]);

  useLayoutEffect(() => {
    if (queueLanguageRef.current === t) return;
    queueLanguageRef.current = t;
    const index = beatIdxRef.current;
    const compile = queueCompilerRef.current;
    if (index === null || !compile) return;

    const revised = compile(t, enemy.name);
    const current = revised[index];
    if (!current || revised.length !== beatsRef.current.length) return;
    beatsRef.current = revised;
    setQueuedBeats(revised);
    const meta = current.cognitiveMeta;
    if (!meta) return;

    if (current.phase === 'phase_intro' || current.phase === 'showdown_intro') {
      setPhaseCeremony(previous => previous && { ...previous, title: meta.headline, subtitle: meta.detail });
    }
    if (current.phase === 'turn_to_me' || current.phase === 'turn_to_opp' || current.phase === 'reaction_cue') {
      setPriorityBanner(previous => previous && { ...previous, title: meta.headline, subtitle: meta.detail });
    }

    // The player gets a full reading window for the new copy. Keep the authorized beat and its effects in place.
    const elapsed = isPausedRef.current ? 0 : performance.now() - beatStartedAtRef.current;
    const remaining = Math.max(beatRemainingMsRef.current - elapsed, meta.plannedLegibleMs);
    clearPlaybackTimer();
    beatRemainingMsRef.current = remaining;
    beatStartedAtRef.current = performance.now();
    cognitiveTelemetry.finishActive(false);
    recordReadingExposure(current, remaining);
    if (isPausedRef.current) cognitiveTelemetry.markPaused(true);
    else playbackTimerRef.current = window.setTimeout(() => startBeatAt(index + 1), remaining);
  }, [t, enemy.name]);

  useEffect(
    () => () => {
      clearPlaybackTimer();
      clearIdleTimers();
      arcaneAudio.cancelPendingSfx();
      cognitiveTelemetry.finishActive(false);
    },
    [clearPlaybackTimer, clearIdleTimers],
  );

  // Ephemeral visual auto-cleanup timers driven by centralized pacingConfig
  useEffect(() => {
    if (!arcanaDelta) return;
    const ms = motionTokens ? motionTokens.deltaFloatMs : 1500;
    const t = window.setTimeout(() => setArcanaDelta(null), ms);
    return () => window.clearTimeout(t);
  }, [arcanaDelta, motionTokens]);

  useEffect(() => {
    if (!oppArcanaDelta) return;
    const ms = motionTokens ? motionTokens.deltaFloatMs : 1500;
    const t = window.setTimeout(() => setOppArcanaDelta(null), ms);
    return () => window.clearTimeout(t);
  }, [oppArcanaDelta, motionTokens]);

  useEffect(() => {
    if (!vfxBeam) return;
    const ms = motionTokens ? motionTokens.vfxBeamCleanupMs : 420;
    const t = window.setTimeout(() => setVfxBeam(null), ms);
    return () => window.clearTimeout(t);
  }, [vfxBeam, motionTokens]);

  useEffect(() => {
    if (!enemyPulsing) return;
    const ms = motionTokens ? motionTokens.enemyPulseMs : 560;
    const t = window.setTimeout(() => setEnemyPulsing(false), ms);
    return () => window.clearTimeout(t);
  }, [enemyPulsing, motionTokens]);

  const queuePendingBeforeCommit =
    sessionSeq !== processedSeqState &&
    animationSpeed !== 'reduced' &&
    (stepEvents.length > 1 || stepEvents[0]?.kind === 'showdown' || (guidedTable && stepEvents.length > 0));

  const activeBeat =
    activeBeatIdx !== null && queuedBeats[activeBeatIdx] ? queuedBeats[activeBeatIdx] : null;
  const activePlaybackStep = activeBeat ? activeBeat.event : null;
  const playbackScenes = useMemo(() => groupPlaybackScenes(queuedBeats), [queuedBeats]);
  const playbackSceneIndex = activeBeatIdx === null ? -1
    : playbackScenes.findIndex(scene => scene.start <= activeBeatIdx && activeBeatIdx <= scene.end);
  const isPlayingBack = activeBeatIdx !== null || queuePendingBeforeCommit;
  const v = isPlayingBack
    ? activeBeat?.snapshot || prevMatchSnapshotRef.current || stepEvents[0]?.snapshot || match
    : match;
  const controlsLocked = busy || isPlayingBack;
  const allowAction = (action: ActionDTO) => guide?.allowedAction === undefined
    || (guide.allowedAction !== null && matchesAction(action, guide.allowedAction));
  const highlight = (anchor: GuideAnchor) => (!isPlayingBack && guide?.anchor === anchor) || undefined;
  const guidedDescription = guide && !isPlayingBack ? 'duel-instruction-description' : undefined;

  useEffect(() => {
    if (!guide?.allowedAction || controlsLocked || document.querySelector('dialog:modal')) return;
    const target = tableFocus.current?.querySelector<HTMLElement>(
      '[data-instruction-highlight="true"]:is(button:not(:disabled), [role="button"][tabindex="0"])',
    );
    target?.focus({ preventScroll: true });
  }, [guide?.anchor, guide?.allowedAction, controlsLocked, targetMode?.powerId]);

  useEffect(() => {
    if (!targetMode || !focusTargetOnOpen.current || controlsLocked) return;
    focusTargetOnOpen.current = false;
    if (document.querySelector('dialog:modal')) return;
    tableFocus.current?.querySelector<HTMLElement>('.playing-card.selectable[tabindex="0"]')?.focus();
  }, [targetMode, controlsLocked]);

  const cancelTargeting = () => {
    arcaneAudio.play('ui_cancel', { volume: 0.7 });
    setTargetMode(null);
    targetTrigger.current?.focus();
  };

  const handleTogglePausePlayback = () => {
    if (beatIdxRef.current === null) return;
    arcaneAudio.play('ui_click', { volume: 0.58 });
    if (!isPausedRef.current) {
      clearPlaybackTimer();
      const elapsed = performance.now() - beatStartedAtRef.current;
      beatRemainingMsRef.current = Math.max(160, beatRemainingMsRef.current - elapsed);
      isPausedRef.current = true;
      setIsPlaybackPaused(true);
      cognitiveTelemetry.markPaused(true);
    } else {
      isPausedRef.current = false;
      setIsPlaybackPaused(false);
      cognitiveTelemetry.markPaused(false);
      const curIdx = beatIdxRef.current;
      beatStartedAtRef.current = performance.now();
      playbackTimerRef.current = window.setTimeout(() => {
        startBeatAt(curIdx + 1);
      }, beatRemainingMsRef.current);
    }
  };

  const handleStepPlayback = () => {
    if (beatIdxRef.current === null) return;
    arcaneAudio.play('ui_click', { volume: 0.62 });
    const nextIdx = nextSceneBeat(playbackScenes, beatIdxRef.current);
    if (nextIdx === undefined) finishPlaybackSequence();
    else startBeatAt(nextIdx);
  };

  const handleSkipPlayback = () => {
    arcaneAudio.play('ui_click', { volume: 0.6 });
    clearPlaybackTimer();
    clearIdleTimers();
    arcaneAudio.cancelPendingSfx();
    cognitiveTelemetry.finishActive(true);
    isPausedRef.current = false;
    setIsPlaybackPaused(false);
    const currentEventIdx = activeBeat?.eventIndex ?? 0;
    const shouldReplayCurrent =
      activeBeat?.phase === 'spell_launch' ||
      activeBeat?.phase === 'opp_intent' ||
      activeBeat?.phase === 'turn_to_opp' ||
      activeBeat?.phase === 'opp_chain_step' ||
      activeBeat?.phase === 'phase_intro' ||
      activeBeat?.phase === 'showdown_intro';
    const startIdx = shouldReplayCurrent ? currentEventIdx : currentEventIdx + 1;
    for (let i = startIdx; i < queuedEvents.length; i++) {
      const ev = queuedEvents[i];
      const isLastNonShowdown = i === queuedEvents.length - 1 && ev.kind !== 'showdown';
      applyEventVisuals(ev, animationSpeed, true, isLastNonShowdown);
    }
    beatIdxRef.current = null;
    setVfxBeam(null);
    setPhaseCeremony(null);
    setPriorityBanner(null);
    setAnticipatingSlot(null);
    setIsExhaling(false);
    setActiveBeatIdx(null);
    if (transitionDir.clearCalloutOnIdle && animationSpeed !== 'reduced') {
      setEventPill(null);
    }
    if (!handoffAudioFiredRef.current) {
      triggerPriorityHandoff(queuedEvents, match, animationSpeed);
    }
  };

  // Keyboard shortcuts: Escape closes non-modal tabletop disclosures; P pauses/resumes; ArrowRight/N steps when paused; Space skips cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog:modal')) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (targetMode) {
          cancelTargeting();
        } else if (showDiscardsPopover) {
          arcaneAudio.play('ui_click', { volume: 0.6 });
          setShowDiscardsPopover(false);
        } else if (rivalDisclosure) {
          setRivalDisclosure(null);
          rivalTriggerRef.current?.focus();
        }
      } else if ((e.key === 'p' || e.key === 'P') && isPlayingBack && beatIdxRef.current !== null) {
        e.preventDefault();
        handleTogglePausePlayback();
      } else if ((e.key === 'ArrowRight' || e.key === 'n' || e.key === 'N') && isPlayingBack && isPausedRef.current) {
        e.preventDefault();
        handleStepPlayback();
      } else if (e.key === ' ' && isPlayingBack) {
        const isEnabledButton = targetEl instanceof HTMLButtonElement && !targetEl.disabled;
        if (!isEnabledButton && !rivalDisclosureRef.current?.contains(targetEl)
          && !targetEl?.closest('.chronicle-list')) {
          e.preventDefault();
          handleSkipPlayback();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [targetMode, showDiscardsPopover, rivalDisclosure, isPlayingBack, activeBeatIdx, isPlaybackPaused, queuedBeats, queuedEvents]);

  useLayoutEffect(() => {
    if (rivalDisclosure) rivalDisclosureRef.current?.focus({ preventScroll: true });
  }, [rivalDisclosure]);

  useEffect(() => {
    if (!rivalDisclosure) return;
    function dismissRivalDisclosure(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (rivalDisclosureRef.current?.contains(event.target) || rivalTriggerRef.current?.contains(event.target)) return;
      setRivalDisclosure(null);
    }
    document.addEventListener('pointerdown', dismissRivalDisclosure);
    return () => document.removeEventListener('pointerdown', dismissRivalDisclosure);
  }, [rivalDisclosure]);

  // Outside click closes discards popover
  useEffect(() => {
    if (!showDiscardsPopover) return;
    const onDocClick = (e: MouseEvent) => {
      if (discardWrapRef.current && !discardWrapRef.current.contains(e.target as Node)) {
        setShowDiscardsPopover(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showDiscardsPopover]);

  const availMap = useMemo(() => {
    const m: Record<string, PowerAvailabilityDTO> = {};
    for (const pa of match.power_availability) {
      m[pa.power_id] = pa;
    }
    return m;
  }, [match.power_availability]);

  const showdown = v.phase === 'showdown' && !isPlayingBack && match.last_hand_result !== null;
  const isPreShowdownReveal =
    isPlayingBack &&
    (activeBeat?.phase === 'showdown_reveal' ||
      (activeBeat?.phase === 'event' && activePlaybackStep?.kind === 'showdown'));

  // Play showdown verdict audio exactly once when Verdict overlay opens
  useEffect(() => {
    if (!showdown || !match.last_hand_result) return;
    const handKey = `${run.encounter_index}-${match.last_hand_result.hand_number}`;
    if (showdownAudioPlayedHandRef.current === handKey) return;
    showdownAudioPlayedHandRef.current = handKey;
    arcaneAudio.duckAmbient(1400);
    if (match.last_hand_result.winner === 0) {
      arcaneAudio.play('showdown_win', { volume: 0.94 });
    } else if (match.last_hand_result.winner === 1) {
      arcaneAudio.play('showdown_lose', { volume: 0.88 });
    } else {
      arcaneAudio.play('showdown_tie', { volume: 0.86 });
    }
  }, [showdown, match.last_hand_result, run.encounter_index]);

  const winningCardIds = useMemo(() => {
    if ((!showdown && !isPreShowdownReveal) || !match.last_hand_result) return new Set<number>();
    const hr = match.last_hand_result;
    if (hr.winner === 0) return new Set(hr.p0_eval.best_five.map((c) => c.id));
    if (hr.winner === 1) return new Set(hr.p1_eval.best_five.map((c) => c.id));
    return new Set([
      ...hr.p0_eval.best_five.map((c) => c.id),
      ...hr.p1_eval.best_five.map((c) => c.id),
    ]);
  }, [showdown, isPreShowdownReveal, match.last_hand_result]);

  // Synchronized Chronicle log: never spoils future events during playback or before commit!
  const visiblePublicLog = useMemo(() => {
    if (!isPlayingBack) {
      return match.public_log;
    }
    const logLimit = activeBeat ? activeBeat.logSeq : prevLogSeqRef.current;
    if (logLimit < 0) return [];
    return match.public_log.filter((entry) => entry.seq <= logLimit);
  }, [match.public_log, isPlayingBack, activeBeat]);

  const handlePowerClick = (pid: string, event: React.MouseEvent<HTMLElement>) => {
    if (controlsLocked) return;
    const avail = availMap[pid];
    if (!avail || !avail.available) return;
    const legalActions = avail.legal_actions.filter(allowAction);
    if (!legalActions.length) return;

    const effPid = pid === 'espelho' && avail.copied_power_id ? avail.copied_power_id : pid;

    if (legalActions.length === 1 && legalActions[0].target_slot == null) {
      setTargetMode(null);
      onAction(legalActions[0]);
      return;
    }

    if (effPid === 'eco_do_passado') {
      arcaneAudio.play('ui_select', { volume: 0.78 });
      setEcoSelectedDisc(0);
      setEcoModalOpen({ powerId: pid, actions: legalActions });
      setTargetMode(null);
      return;
    }

    if (targetMode && targetMode.powerId === pid) {
      cancelTargeting();
      return;
    }
    targetTrigger.current = event.currentTarget instanceof HTMLButtonElement ? event.currentTarget : null;
    focusTargetOnOpen.current = !guide && event.detail === 0;
    arcaneAudio.play('ui_select', { volume: 0.82 });
    setTargetMode({
      powerId: pid,
      effectivePowerId: effPid,
      legalActions,
    });
  };

  const canTargetOwnHand = (slot: number): ActionDTO | undefined => {
    if (!targetMode || controlsLocked) return undefined;
    if (!['transmutacao', 'investida_arcana', 'escudo_arcano', 'pacto_arcano'].includes(targetMode.effectivePowerId)) return undefined;
    return targetMode.legalActions.find((a) => a.target_slot === slot);
  };

  const canTargetOppHand = (slot: number): ActionDTO | undefined => {
    if (!targetMode || controlsLocked) return undefined;
    if (!['olho_arcano', 'desorientar', 'marca_do_destino'].includes(targetMode.effectivePowerId)) return undefined;
    return targetMode.legalActions.find((a) => a.target_slot === slot);
  };

  const canTargetCommunity = (slot: number): ActionDTO | undefined => {
    if (!targetMode || controlsLocked) return undefined;
    if (!['reescrever_destino', 'ancora', 'transposicao_arcana'].includes(targetMode.effectivePowerId)) return undefined;
    return targetMode.legalActions.find((a) => a.target_slot === slot);
  };

  const executeTargeted = (act: ActionDTO | undefined) => {
    if (!act || controlsLocked || !allowAction(act)) return;
    setTargetMode(null);
    setEventPill(null);
    onAction(act);
  };

  const isReactionTurn =
    !isPlayingBack &&
    v.decision_type === 'reaction' &&
    v.active_player_is_me &&
    Boolean(v.pending_reaction);
  const reactionBannerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isReactionTurn || controlsLocked || document.querySelector('dialog:modal')) return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !tableFocus.current?.contains(focused)) return;
    reactionBannerRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [isReactionTurn, controlsLocked]);

  const reactPowerActions = match.legal_actions.filter((a) => a.type === 'react_power');
  const discardGroups = [
    { kind: 'table', cards: v.board.public_discard, short: 'table.boardShort', label: 'table.boardDiscard' },
    { kind: 'mine', cards: v.me.discarded_private, short: 'table.privateShort', label: 'table.myDiscard' },
  ];
  const totalDiscards = v.board.public_discard.length + v.me.discarded_private.length;

  const curPhaseIdx = phaseOrder.findIndex((p) => p.id === v.phase);
  const nextPhaseObj =
    curPhaseIdx >= 0 && curPhaseIdx + 1 < phaseOrder.length ? phaseOrder[curPhaseIdx + 1] : null;
  const sealPhaseIdx = phaseOrder.findIndex((p) => Boolean(p.reveals_sealed));
  const isSealedImminent = sealPhaseIdx > 0 && curPhaseIdx === sealPhaseIdx - 1;
  const isSealedOpenedNow = sealPhaseIdx >= 0 && Boolean(v.me.sealed_opened_slots?.length);
  const isSealedJustOpenedPhase = sealPhaseIdx >= 0 && curPhaseIdx === sealPhaseIdx;

  // Count casts per equipped power in the current hand (synchronized with visiblePublicLog so zero spoilers!)
  const myPowerCastCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const announced = new Set<string>();
    for (const entry of visiblePublicLog) {
      if (entry.hand_number === v.hand_number && entry.actor_id === 0 && entry.power_id &&
          (!entry.cancelled || entry.event_type === 'reaction_blocked')) {
        const cast = `${entry.phase}:${entry.power_id}`;
        if (entry.event_type === 'power_started' || entry.event_type === 'power_announced') announced.add(cast);
        if (entry.event_type === 'power_resolved' && announced.delete(cast)) continue;
        counts[entry.power_id] = (counts[entry.power_id] || 0) + 1;
      }
    }
    return counts;
  }, [visiblePublicLog, v.hand_number]);

  const handStrengthTier = v.me.current_eval
    ? v.me.current_eval.category >= 6
      ? 'tier-mythic'
      : v.me.current_eval.category >= 3
      ? 'tier-strong'
      : v.me.current_eval.category >= 1
      ? 'tier-solid'
      : 'tier-base'
    : 'tier-pending';

  const guardian = enemy.guardian_ability;
  const guardianAbility = guardian && {
    ...guardian,
    name: t('content.guardian.' + guardian.id + '.name', {}, guardian.name),
    summary: t('content.guardian.' + guardian.id + '.summary', {}, guardian.summary),
    counterplay: t('content.guardian.' + guardian.id + '.counterplay', {}, guardian.counterplay),
  };
  const observedPowers = v.opponent.power_history ?? [];
  const opposingGrimoireSize = Math.max(6, observedPowers.length);
  const unknownOpposingPowers = opposingGrimoireSize - observedPowers.length;
  const toggleRivalDisclosure = (panel: 'guardian' | 'powers', trigger: HTMLButtonElement) => {
    rivalTriggerRef.current = trigger;
    setRivalDisclosure((current) => current === panel ? null : panel);
  };

  const isMainClean = presentationMode === 'main';
  const formatPowerUsageCount = (used: number, maxCap: number | null) => {
    if (maxCap !== null) return `${used}/${maxCap}`;
    return isMainClean ? `${used}` : t('table.uncappedUsage', { used });
  };

  // Engine-truth turn & pass labels driven by current displayed snapshot `v`
  const canNormalPass = !controlsLocked && v.active_player_is_me && v.decision_type === 'normal'
    && allowAction({ type: 'pass' });
  const winsToFinish = match.hands_to_win_match ?? 2;
  const legacyConcentrate = (match.concentrate_mode ?? 'once') === 'once';
  const concentrationSpent = legacyConcentrate && v.me.concentrated;
  const concentrateGain = match.concentrate_gain ?? 1;
  const focusCost = (match.concentrate_mode === 'spend_focus' && !v.me.concentrate_preserves_focus) ? v.me.focus : 0;
  const concentrateLabel = concentrationSpent
    ? t('table.concentrated')
    : canNormalPass && v.me.arcana >= v.me.max_arcana
      ? t('table.fullArcana')
      : t('table.concentrateAction', { gain: concentrateGain, focus: focusCost });
  const refill = v.arcana_refill;
  const opponentRefill = refill?.opponent;
  const myRefill = refill?.me;
  const oppMustStillAct = !v.opponent.acted_this_phase;
  const passButtonLabel = oppMustStillAct
    ? t('table.pass')
    : nextPhaseObj
    ? t('table.passAdvance', { phase: phaseName(t, nextPhaseObj.id, nextPhaseObj.label) })
    : t('table.goShowdown');
  const passButtonTooltip = oppMustStillAct
    ? t('table.passTooltip', { enemy: enemy.name })
    : nextPhaseObj
    ? t('table.passAdvanceHint', { phase: phaseName(t, nextPhaseObj.id, nextPhaseObj.label) })
    : t('table.showdownAdvanceHint', { phase: phaseName(t, v.phase) });

  // Visual actor & lighting tracking: cleanly separates action closures, neutral rests, phase ceremonies, and priority transfers
  const displayPhase: Phase = activeBeat?.transitionPhaseTarget ?? v.phase;
  const isNeutralBeat =
    activeBeat?.phase === 'breath' ||
    activeBeat?.phase === 'handoff_pause' ||
    activeBeat?.phase === 'action_close' ||
    activeBeat?.phase === 'neutral_rest' ||
    activeBeat?.phase === 'phase_intro' ||
    activeBeat?.phase === 'phase_reveal' ||
    activeBeat?.phase === 'showdown_intro' ||
    activeBeat?.phase === 'showdown_reveal';
  const isNeutralEventKind =
    activeBeat?.event.kind === 'showdown' || activeBeat?.event.kind === 'hand_start';
  const isOppIntent =
    activeBeat?.phase === 'opp_intent' ||
    activeBeat?.phase === 'turn_to_opp' ||
    activeBeat?.phase === 'opp_chain_step';
  const isOppTurnBeat = isOppIntent;
  const isMeTurnBeat = activeBeat?.phase === 'turn_to_me';
  const isReactionCueBeat = activeBeat?.phase === 'reaction_cue';

  const visualOppActing =
    isPlayingBack && activeBeat
      ? isOppTurnBeat ||
        (!isNeutralBeat &&
          !isMeTurnBeat &&
          !isReactionCueBeat &&
          !isNeutralEventKind &&
          activeBeat.event.actor_is_me === false)
      : !v.active_player_is_me && !showdown;
  const visualMeActing =
    isPlayingBack && activeBeat
      ? isMeTurnBeat ||
        (!isNeutralBeat &&
          !isOppTurnBeat &&
          !isReactionCueBeat &&
          !isNeutralEventKind &&
          activeBeat.event.actor_is_me === true)
      : v.active_player_is_me && !showdown;

  const lightingMode: LightingFocusMode =
    isReactionTurn || isReactionCueBeat
      ? 'reaction'
      : activeBeat?.phase === 'phase_intro' ||
        activeBeat?.phase === 'phase_reveal' ||
        activeBeat?.phase === 'showdown_intro' ||
        activeBeat?.phase === 'showdown_reveal' ||
        activeBeat?.event.kind === 'hand_start' ||
        showdown
      ? 'board'
      : activeBeat?.phase === 'neutral_rest' || activeBeat?.phase === 'action_close'
      ? 'neutral'
      : visualOppActing
      ? 'opp'
      : visualMeActing
      ? 'me'
      : 'neutral';

  // Stable logical owner used during brief neutral exhale beats so the Priority Horizon Rail never flickers to "Mesa"
  const stablePriorityOwner: 'me' | 'opp' | 'reaction' | 'board' =
    isReactionTurn || isReactionCueBeat
      ? 'reaction'
      : showdown || displayPhase === 'showdown'
      ? 'board'
      : activeBeat?.event.kind === 'phase_advance' || activeBeat?.event.kind === 'hand_start'
      ? 'board'
      : activeBeat && activeBeat.event.actor_is_me === false
      ? 'opp'
      : activeBeat && activeBeat.event.actor_is_me === true
      ? 'me'
      : v.active_player_is_me
      ? 'me'
      : 'opp';

  const powerLab = match.grimoire !== undefined || match.rules_version.startsWith('lab-p03.2a:');
  const choicePending = Boolean(ecoModalOpen || (targetMode && (
    targetMode.effectivePowerId === 'dissipacao' || targetMode.selectedBoardSlot !== undefined
  ))) || (!isPlayingBack && v.active_player_is_me
    && ['escolha_arcana', 'oraculo', 'investida_arcana', 'transmutacao_scry'].includes(v.decision_type));

  const firstName = v.first_actor_of_phase_is_me ? t('game.you') : enemy.name;
  const secondName = v.first_actor_of_phase_is_me ? enemy.name : t('game.you');
  const firstDone = v.first_actor_of_phase_is_me ? v.me.acted_this_phase : v.opponent.acted_this_phase;
  const secondDone = v.first_actor_of_phase_is_me ? v.opponent.acted_this_phase : v.me.acted_this_phase;

  const boardThreat = ['reescrever_destino', 'transposicao_arcana'].includes(v.pending_reaction?.power_id ?? '');
  const myThreatenedSlot =
    v.pending_reaction &&
    !v.pending_reaction.actor_is_me &&
    !boardThreat
      ? v.pending_reaction.target_slot
      : -1;
  const boardThreatenedSlot =
    v.pending_reaction && boardThreat
      ? v.pending_reaction.target_slot
      : -1;
  const oppThreatenedSlot =
    v.pending_reaction &&
    v.pending_reaction.actor_is_me &&
    !boardThreat
      ? v.pending_reaction.target_slot
      : -1;

  // Persistent visual Threat Tether connecting rival crest to exact threatened card during reaction window
  const threatTether: ThreatTether | null = useMemo(() => {
    if (!isReactionTurn || !v.pending_reaction) return null;
    const targetAnchor: VfxAnchorId =
      boardThreat
        ? (`comm-card-${v.pending_reaction.target_slot}` as VfxAnchorId)
        : (`my-card-${v.pending_reaction.target_slot}` as VfxAnchorId);
    return {
      origin: 'opp-crest',
      target: targetAnchor,
      powerId: v.pending_reaction.power_id,
    };
  }, [boardThreat, isReactionTurn, v.pending_reaction]);

  const getPhaseEffectHint = (
    pid: string,
    spec: PowerCatalogItem,
    avail?: PowerAvailabilityDTO,
  ): { text: string; tone: 'instant' | 'advance' | 'turn' | 'react' } | null => {
    if (!avail || !avail.available) return null;
    const effPid = pid === 'espelho' && avail.copied_power_id ? avail.copied_power_id : pid;
    if (isReactionTurn && match.grimoire) return { text: t('table.usePhase'), tone: 'react' };
    if (avail.consumes_phase_action === false || spec.consumes_phase_action === false) {
      return { text: t('table.keepsTurn'), tone: 'instant' };
    }
    if (!oppMustStillAct) {
      const nextPhaseLabel = nextPhaseObj ? phaseName(t, nextPhaseObj.id, nextPhaseObj.label) : phaseName(t, 'showdown');
      return { text: t('table.advancePhase', { phase: nextPhaseLabel }), tone: 'advance' };
    }
    if (
      ['olho_arcano', 'desorientar', 'reescrever_destino', 'marca_do_destino', 'transposicao_arcana'].includes(effPid) &&
      !v.opponent.silenced &&
      (v.max_powers_per_hand === null || v.opponent.powers_used < v.max_powers_per_hand)
    ) {
      return { text: t('table.rivalCanReact'), tone: 'react' };
    }
    return { text: t('table.endsTurn'), tone: 'turn' };
  };

  const verdictResult = !isPlayingBack && (match.awaiting_next_hand || match.is_finished)
    && !(allowFinalVerdictReview && match.is_finished && reviewedVerdictSeq === sessionSeq)
    ? match.last_hand_result : null;

  return (
    <div ref={tableFocus} tabIndex={-1} className="table-shell" style={tableMotionStyle} data-testid="game-table"
      data-guide-controlled={guide?.allowedAction !== undefined || undefined}
      {...(import.meta.env.MODE === 'qa' && { 'data-qa-playback': isPlayingBack })}>
      <main
        ref={arenaRef}
        className={[
          'poker-arena',
          `transition-dir-${transitionDir.id}`,
          !transitionDir.useSmoothLightingLayers && visualOppActing ? 'arena-focus-opp' : '',
          !transitionDir.useSmoothLightingLayers && visualMeActing && !isReactionTurn ? 'arena-focus-me' : '',
          !transitionDir.useSmoothLightingLayers && isReactionTurn ? 'arena-focus-reaction' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="arena-brass-frame" aria-hidden="true" />
        <TableCandles
          opponent={t('table.rival')}
          player={t('game.you')}
          active={visualMeActing ? 'player' : visualOppActing ? 'opponent' : undefined}
          motion={animationSpeed}
          obscured={Boolean(verdictResult)}
        />

        {guide && (
          <GuideBeaconOverlay
            arenaRef={arenaRef}
            active={!isPlayingBack && !match.is_finished && !match.awaiting_next_hand}
            stepKey={`${guide.stepId ?? 'free'}-${guide.anchor ?? 'none'}-${targetMode?.powerId ?? 'idle'}-${displayPhase}`}
            reducedMotion={animationSpeed === 'reduced'}
          />
        )}
        {guide?.renderInstruction(
          isPlayingBack,
          targetMode?.powerId === 'transmutacao',
          () => setTargetMode(null),
        )}

        <img
          key={`sigil-${sigilPulseKey}`}
          src={SCENE_SPRITES.tableSigil}
          width={384}
          height={384}
          alt=""
          aria-hidden="true"
          className="arena-sigil-img"
          draggable={false}
        />

        {/* Smooth GPU Tabletop Lighting & Phase Transition Ceremonies */}
        <TableTransitionLayer
          direction={transitionDir}
          lightingMode={lightingMode}
          tablePhase={displayPhase}
          isExhaling={isExhaling}
          phaseCeremony={phaseCeremony}
          priorityBanner={priorityBanner}
          enemyName={enemy.name}
          reducedMotion={animationSpeed === 'reduced'}
        />

        {/* Spatial SVG Arcane Trajectory & Target Impact Layer */}
        <TableVfxLayer
          arenaRef={arenaRef}
          beam={vfxBeam}
          threatTether={threatTether}
          reducedMotion={animationSpeed === 'reduced'}
        />

        {/* === OPPONENT ZONE === */}
        <section
          className={`opponent-zone arena-layer ${visualOppActing ? 'zone-active-opp' : 'zone-idle'} ${
            isOppIntent ? 'zone-intent-opp' : ''
          } ${
            v.opponent.silenced ? 'zone-silenced' : ''
          }`}
          data-testid="opponent-zone"
        >
          <div className="enemy-identity">
            <div
              className="enemy-shield-wrap"
              data-vfx-anchor="opp-crest"
              data-guardian-domain={guardianAbility?.domain}
              data-guardian-ready={v.opponent.guardian_ready}
            >
              <div
                key={`crest-${oppChainPulseKey}`}
                className={`enemy-crest-art ${enemyPulsing ? 'anim-enemy-pulse' : ''} ${isOppIntent ? 'crest-charging' : ''} ${visualOppActing ? 'crest-active' : ''}`}
              >
                <ArchetypeEmblem
                  archetypeId={enemy.archetype.id}
                  isBoss={enemy.is_boss}
                  accentColor={enemy.archetype.accent_color}
                  responsiveCompact
                />
              </div>
              {guardianAbility && (
                <button
                  type="button"
                  className="guardian-insignia"
                  data-testid="guardian-insignia"
                  aria-label={`${guardianAbility.name} · ${v.opponent.guardian_ready ? t('table.guardianReady') : t('table.guardianSpent')}`}
                  aria-expanded={rivalDisclosure === 'guardian'}
                  aria-controls={rivalDisclosure === 'guardian' ? rivalDisclosureId : undefined}
                  onClick={(event) => toggleRivalDisclosure('guardian', event.currentTarget)}
                />
              )}
            </div>

            <div className="enemy-info">
              <div className="enemy-name-row">
                <strong className="enemy-name">{enemy.name}</strong>
                <span
                  className="badge-pill"
                  style={{
                    borderColor: enemy.archetype.accent_color,
                    color: enemy.archetype.accent_color,
                  }}
                >
                  {t('content.archetype.' + enemy.archetype.id + '.name', {}, enemy.archetype.name)}
                </span>
              </div>

              <div className="enemy-stats-line tabular-nums">
                <span
                  className="enemy-arcana-wrap"
                  data-vfx-anchor="opp-arcana"
                  title={t('table.rivalArcana', { enemy: enemy.name, amount: v.opponent.arcana, max: v.opponent.max_arcana ?? v.me.max_arcana })}
                >
                  <span>
                    {t('table.arcana')} <strong style={{ color: 'var(--cyan-bright)' }}>{v.opponent.arcana}/{v.opponent.max_arcana ?? v.me.max_arcana}</strong>
                  </span>
                  <span className="enemy-arcana-pips" aria-hidden="true">
                    {Array.from({ length: v.opponent.max_arcana ?? v.me.max_arcana }).map((_, i) => (
                      <span key={i} className={`enemy-arcana-pip ${i < v.opponent.arcana ? 'filled' : ''}`} />
                    ))}
                  </span>
                  {opponentRefill && (
                    <span className="arcana-refill" data-testid="opp-arcana-refill"
                      title={t('table.refill', { carried: opponentRefill.carried, recovered: opponentRefill.recovered })}
                      aria-label={t('table.refill', { carried: opponentRefill.carried, recovered: opponentRefill.recovered })}>
                      <strong>+{opponentRefill.recovered}</strong>
                    </span>
                  )}
                  {oppArcanaDelta && (
                    <span
                      key={oppArcanaDelta.key}
                      className={`enemy-arcana-delta ${oppArcanaDelta.val < 0 ? 'spend' : ''}`}
                      data-testid="opp-arcana-delta"
                    >
                      {oppArcanaDelta.val > 0 ? `+${oppArcanaDelta.val}` : oppArcanaDelta.val}
                    </span>
                  )}
                </span>
                <span className="enemy-power-count">
                  {isMainClean ? t('table.casts') : t('table.powers')}{' '}
                  <strong>
                    {v.max_powers_per_hand === null ? v.opponent.powers_used : formatPowerUsageCount(v.opponent.powers_used, v.max_powers_per_hand)}
                  </strong>
                </span>
                <CatalystCharges charges={v.opponent.catalyst_charges} side="opponent" />
                {!!v.pact_credits?.opponent && <span className="pact-credit">{t('table.pact', { gain: v.pact_credits.opponent })}</span>}
                {v.opponent.focus > 0 && (
                  <span className="badge-pill cyan">
                    <SparkIcon size={10} />
                    <span>{t('table.focus')}</span>
                  </span>
                )}
                {v.opponent.silenced && (
                  <span className="badge-pill crimson">
                    <SilenceIcon size={10} />
                    <span>{t('table.silenced')}</span>
                  </span>
                )}
                {(v.opponent.active_artifacts?.length ?? 0) > 0 && (
                  <span className="hud-relic-strip" data-testid="opp-relic-strip">
                    {v.opponent.active_artifacts!.map((aid) => {
                      const art = artifactsMap?.[aid];
                      return (
                        <span key={aid} className="hud-relic-pip" title={art ? t('table.relicDetails', {
                          name: t(`content.artifact.${aid}.name`, {}, art.name),
                          summary: t(`content.artifact.${aid}.summary`, {}, art.summary),
                        }) : undefined}>
                          <ArtifactSigil artifactId={aid} size={15} />
                        </span>
                      );
                    })}
                  </span>
                )}
              </div>

              <div className="enemy-powers-row" data-vfx-anchor="opp-powers">
                {match.grimoire ? (
                  <button
                    type="button"
                    className="obs-trigger"
                    data-testid="opponent-observed-powers"
                    aria-expanded={rivalDisclosure === 'powers'}
                    aria-controls={rivalDisclosure === 'powers' ? rivalDisclosureId : undefined}
                    onClick={(event) => toggleRivalDisclosure('powers', event.currentTarget)}
                  >
                    <span className="obs-chevron" aria-hidden="true" />
                    <span>{t('table.observed')}</span>
                    <span className="obs-count-pill tabular-nums">{observedPowers.length}/{opposingGrimoireSize}</span>
                  </button>
                ) : v.opponent.known_powers.map((pid) => {
                  const used = match.single_use_powers_per_hand !== false && v.opponent.used_powers.includes(pid);
                  const justCast = justCastOppPower === pid;
                  return (
                    <span
                      key={pid}
                      className={`enemy-power-tag ${used ? 'used' : ''} ${justCast ? 'just-cast' : ''}`}
                      title={powersMap[pid] ? powerCopy(t, powersMap[pid], 'summary') : undefined}
                    >
                      <PowerSigil powerId={pid} size={16} />
                      <span>{displayPower(pid)}</span>
                      {used && <CheckIcon size={10} />}
                    </span>
                  );
                })}
                {Array.from({
                  length: match.grimoire ? 0 : Math.max(0, enemy.total_equipped_count - v.opponent.known_powers.length),
                }).map((_, idx) => (
                  <span
                    key={`unk-${idx}`}
                    className="enemy-power-unknown"
                    title={t('table.unknown')}
                  >
                    ?
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="opponent-cards-center" data-testid="opponent-hand">
            {Array.from({ length: privateCount }, (_, slot) => slot).map((slot) => {
              const card = v.opponent.hand_visible[slot] ?? null;
              const isSealedOpp = Boolean(v.opponent.sealed_slots?.includes(slot));
              const act = canTargetOppHand(slot);
              const anim = oppAnim[slot] ?? null;
              const fxSuffix =
                anim && anim !== 'deal-opp' && anim !== 'flip' ? `-fx-${oppFxGen[slot]}` : '';
              return (
                <PlayingCard
                  key={`${v.hand_number}-${slot}-${card ? card.code : 'hidden'}${fxSuffix}`}
                  card={card}
                  size={privateCount === 3 ? 'md' : 'md'}
                  faceDown={card === null}
                  sealed={isSealedOpp}
                  sealedImminent={isSealedOpp && isSealedImminent}
                  sealedOwnerSide="opponent"
                  shielded={v.opponent.shielded_slots.includes(slot)}
                  revealedBadge={card !== null && !showdown && !isPreShowdownReveal}
                  underThreat={oppThreatenedSlot === slot}
                  recentEventTag={!showdown && !isPreShowdownReveal ? oppRecentTag[slot] : null}
                  marked={v.effects?.some((effect) => effect.power_id === 'marca_do_destino' &&
                    effect.target_zone === 'opp_hand' && effect.target_slot === slot)}
                  winningHighlight={card !== null && winningCardIds.has(card.id)}
                  selectable={Boolean(act)}
                  subdued={Boolean(targetMode && !act)}
                  targetHint={act ? t('table.oppTarget', { slot: slot + 1 }) : undefined}
                  animState={anim}
                  animDelayMs={
                    anim === 'deal-opp'
                      ? slot * beatsCfg.oppCardDealStaggerMs
                      : anim === 'flip' && isPreShowdownReveal
                      ? slot * beatsCfg.oppCardFlipStaggerMs
                      : 0
                  }
                  onClick={() => executeTargeted(act)}
                  testId={`opp-card-${slot}`}
                />
              );
            })}
          </div>

          <div className="scoreboard-plaque" data-testid="match-scoreboard" data-instruction-highlight={highlight('score')}>
            <img
              src={HUD_SPRITES.laurelLeft}
              width={16}
              height={32}
              alt=""
              aria-hidden="true"
              className="scoreboard-laurel"
              draggable={false}
            />
            <div className="scoreboard-core">
              <span className="scoreboard-label">{winsToFinish === 1 ? t('table.singleHand') : winsToFinish === 3 ? t('table.winsToFinish') : t('table.bestOf', { hands: winsToFinish * 2 - 1 })}</span>
              <div className="scoreboard-scores tabular-nums">
                <span className="scoreboard-side">{t('game.you')}</span>
                <span className="scoreboard-pips" aria-hidden="true">
                  {Array.from({ length: winsToFinish }, (_, pip) => (
                    <span key={pip} className={`score-pip me ${v.scores.me > pip ? 'lit' : ''}`} />
                  ))}
                </span>
                <span className="scoreboard-num" data-testid="score-me">
                  {v.scores.me}
                </span>
                <span style={{ color: 'var(--gold-primary)', fontWeight: 700 }}>&ndash;</span>
                <span className="scoreboard-num" data-testid="score-opp">
                  {v.scores.opponent}
                </span>
                <span className="scoreboard-pips" aria-hidden="true">
                  {Array.from({ length: winsToFinish }, (_, pip) => (
                    <span key={pip} className={`score-pip opp ${v.scores.opponent > pip ? 'lit' : ''}`} />
                  ))}
                </span>
                <span className="scoreboard-side">{t('table.rival')}</span>
              </div>
              <span className="scoreboard-hand tabular-nums">{t('table.hand', { hand: v.hand_number + 1 })}</span>
            </div>
            <img
              src={HUD_SPRITES.laurelRight}
              width={16}
              height={32}
              alt=""
              aria-hidden="true"
              className="scoreboard-laurel"
              draggable={false}
            />
          </div>
        </section>

        {/* === PHASE ASTROLABE & STREAMLINED FOCAL LANE === */}
        <div className="phase-header-band arena-layer">
          <PhaseAstrolabeTrack
            phaseOrder={phaseOrder}
            displayPhase={displayPhase}
            isPhaseIntro={activeBeat?.phase === 'phase_intro'}
            isShowdownIntro={activeBeat?.phase === 'showdown_intro'}
            sealedOpened={isSealedOpenedNow}
            firstName={firstName}
            secondName={secondName}
            firstDone={firstDone}
            secondDone={secondDone}
            modifierName={enemy.modifier.id !== 'none' ? t('content.modifier.' + enemy.modifier.id + '.name', {}, enemy.modifier.name) : undefined}
            modifierDesc={enemy.modifier.id !== 'none' ? t('content.modifier.' + enemy.modifier.id + '.description', {}, enemy.modifier.description) : undefined}
            isPlayingBack={isPlayingBack}
            activeBeatIdx={activeBeatIdx}
            sceneIndex={playbackSceneIndex}
            sceneCount={playbackScenes.length}
            isPlaybackPaused={isPlaybackPaused}
            onTogglePause={handleTogglePausePlayback}
            onStepPlayback={handleStepPlayback}
            onSkipPlayback={handleSkipPlayback}
          />

          <div className="focal-stage-lane">
            {eventPill && !isReactionTurn && !targetMode && (
              <SpellCastCallout
                callout={eventPill}
                exiting={Boolean(eventPill.exiting)}
                compact={Boolean(transitionDir.useCompactTrivialActions && eventPill.isTrivial)}
              />
            )}
            {isReactionTurn && v.pending_reaction && (
              <div ref={reactionBannerRef} className="table-prompt reaction-banner anim-stage-enter" data-testid="reaction-banner">
                <div className="table-prompt-copy reaction-banner-info" id={reactionDetailsId}>
                  <PowerSigil powerId={v.pending_reaction.power_id} size={16} />
                  <span>
                    {!(transitionDir.useTransitionPipeline && transitionDir.useSpotlightStaging) && (
                      <><strong>{t('game.defend')}</strong>{' · '}</>
                    )}{enemy.name}:{' '}
                    <strong>
                      {v.pending_reaction.source_power_id === 'espelho'
                        ? t('game.powerViaMirror', { power: displayPower(v.pending_reaction.power_id) })
                        : displayPower(v.pending_reaction.power_id)}
                    </strong>{' '}
                    &rarr;{' '}
                    <strong>
                      {boardThreat
                        ? t('table.threatBoard', { slot: v.pending_reaction.target_slot + 1 })
                        : t('table.threatPlayer', { slot: v.pending_reaction.target_slot + 1 })}
                    </strong>
                    {v.pending_reaction.requested_suit && ` · ${suitName(v.pending_reaction.requested_suit)}`}
                  </span>
                </div>
                <div className="table-prompt-actions reaction-banner-actions">
                  {reactPowerActions.map((reaction, index) => (
                    <button
                      key={reaction.power_id}
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={controlsLocked}
                      onClick={() => {
                        onAction(reaction);
                      }}
                      data-testid={index === 0 ? 'btn-react-power' : `btn-react-${reaction.power_id}`}
                      aria-describedby={reactionDetailsId}
                      title={t('table.reactionHint')}
                    >
                      <ShieldIcon size={13} />
                      <span>{t('table.block', { power: displayPower(reaction.power_id) })}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={controlsLocked}
                    onClick={() => {
                      onAction({ type: 'react_pass' });
                    }}
                    data-testid="btn-react-pass"
                    aria-describedby={reactionDetailsId}
                    title={t('table.noReactionHint')}
                  >
                    {t('table.noReaction')}
                  </button>
                </div>
              </div>
            )}

            {targetMode && targetMode.effectivePowerId !== 'dissipacao' && targetMode.selectedBoardSlot === undefined && !(guide && guide.anchor === 'transmute' && targetMode.powerId === 'transmutacao') && (
              <div className="table-prompt targeting-banner anim-stage-enter" data-testid="targeting-banner">
                <span className="table-prompt-copy" role="status">
                  <FocusReticleIcon size={16} />
                  <span>
                    {powerLab && targetMode.effectivePowerId === 'investida_arcana'
                      ? t('table.rushTarget')
                      : t('table.pickTarget', { power: displayPower(targetMode.powerId) })}
                  </span>
                </span>
                <div className="table-prompt-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={cancelTargeting}
                    data-testid="btn-cancel-target"
                  >
                    {t('table.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Accessible concise summary ONLY under Reduced Motion (never clutters normal/fast play) */}
          {!powerLab && animationSpeed === 'reduced' &&
            causalSummary.length > 1 &&
            !isReactionTurn &&
            !targetMode && (
              <div className="causal-summary-strip reduced-only" data-testid="causal-event-strip">
                {causalSummary.map((event, index) => {
                  const { title, detail } = formatEvent(event);
                  return (
                    <span key={event.seq} className="causal-summary-item">
                      {t('table.summaryItem', { number: index + 1, title, detail: detail ?? '', hasDetail: detail ? 'yes' : 'no' })}
                    </span>
                  );
                })}
              </div>
            )}

          {/* The rival's on-demand rules sit below the phase, callout and active prompts. */}
          {rivalDisclosure === 'guardian' && guardianAbility && (
            <div
              ref={rivalDisclosureRef}
              id={rivalDisclosureId}
              tabIndex={0}
              role="region"
              aria-label={guardianAbility.name}
              className="rival-disclosure-panel guardian-insignia-rules pixel-panel-inset"
            >
              <strong>{guardianAbility.name}</strong>
              <p>{guardianAbility.summary}</p>
              <p>{guardianAbility.counterplay}</p>
              <p>{v.opponent.guardian_ready ? t('table.guardianReady') : t('table.guardianSpent')}</p>
            </div>
          )}
          {rivalDisclosure === 'powers' && (
            <div
              ref={rivalDisclosureRef}
              id={rivalDisclosureId}
              tabIndex={0}
              role="region"
              aria-label={t('table.observedAria')}
              className="rival-disclosure-panel observed-powers-popover"
              onKeyDown={(event) => {
                if (event.key !== 'Home' && event.key !== 'End') return;
                const edge = event.key === 'Home' ? 'first-child' : 'last-child';
                const row = event.currentTarget.querySelector(`.obs-power-row:${edge}`);
                if (!row) return;
                event.preventDefault();
                row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
              }}
            >
              <div className="obs-pop-header">
                <span className="obs-pop-title">{t('table.observedTitle')}</span>
                <span className="obs-pop-meta tabular-nums">{t('table.observedCount', { seen: observedPowers.length, total: opposingGrimoireSize })}</span>
              </div>
              {observedPowers.length === 0 ? (
                <div className="obs-pop-empty">{t('table.observedEmpty')}</div>
              ) : (
                <ul className="obs-pop-list">
                  {observedPowers.map(({ power_id: id, last_seen_hand: hand }) => {
                    const spec = powersMap[id];
                    const isRecon = hand === null;
                    return (
                      <li
                        key={id}
                        className={`obs-power-row cat-${spec?.category ?? 'manipulation'}`}
                      >
                        <span className="obs-sigil-wrap">
                          <PowerSigil powerId={id} size={16} />
                        </span>
                        <strong className="obs-power-name">{displayPower(id)}</strong>
                        <span className={`obs-time-badge ${isRecon ? 'recon' : 'used'} tabular-nums`}>
                          {isRecon ? t('table.recon') : t('table.observedWhen', { hand: hand + 1 })}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {unknownOpposingPowers > 0 && (
                <div className="obs-pop-footer tabular-nums">
                  {t('table.observedUnknown', { count: unknownOpposingPowers })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* === COMMUNITY BOARD ROW === */}
        <section className="board-row arena-layer">
          <div
            className={`deck-stack-widget ${deckScryKey > 0 ? 'has-scry' : ''}`}
            data-vfx-anchor="deck"
            title={t('table.deckRemaining')}
          >
            <div
              key={`deck-${deckScryKey}`}
              className={deckScryKey > 0 ? 'anim-deck-scry' : ''}
            >
              <picture>
                <source media={COMPACT_MQ} srcSet={CARD_ASSETS.deckStackCompact} />
                <img
                  src={CARD_ASSETS.deckStack}
                  alt=""
                  aria-hidden="true"
                  className="deck-stack-img"
                  draggable={false}
                />
              </picture>
            </div>
            <span className="deck-count-label tabular-nums">{t('table.deckCount', { count: v.board.deck_remaining_count })}</span>

            {/* Spectral Miniature Card Preview for Pressagio / Oraculo (strictly viewer-private strategic info!) */}
            {v.private_intel.deck_predictions.length > 0 && (
              <div className="deck-intel-anchor">
                <div className="deck-scry-panel anim-stage-enter" data-testid="deck-predictions">
                  <span className="deck-prediction-head">
                    <EyeIcon size={11} />
                    <span>{t('table.privatePreview')}</span>
                  </span>
                  <div className="deck-scry-cards-row">
                    {v.private_intel.deck_predictions.map((p) => {
                      const isRed = p.card.suit === 'H' || p.card.suit === 'D';
                      return (
                        <div
                          key={p.offset_from_top}
                          className={`deck-scry-mini-card ${isRed ? 'red' : ''}`}
                          title={
                            p.offset_from_top === 0
                              ? t('table.nextCardPreview', { card: p.card.label })
                              : t('table.secondCardPreview', { offset: p.offset_from_top, card: p.card.label })
                          }
                        >
                          <span className="scry-pos">
                            {p.offset_from_top === 0 ? t('table.deckTop') : `+${p.offset_from_top}`}
                          </span>
                          <span className="scry-face">
                            <strong>{p.card.rank_label}</strong>
                            <SuitPip suit={p.card.suit} small />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className={`community-cards ${communityMax === 6 ? 'six-cards' : ''}`} data-testid="community-cards" data-instruction-highlight={highlight('cards')}>
            {Array.from({ length: communityMax }, (_, slot) => slot).map((slot) => {
              const card = v.board.community[slot];
              if (!card) {
                const slotOwnerPhase = phaseOrder.find(
                  (po, idx) =>
                    idx > 0 &&
                    slot + 1 <= po.target_community_count &&
                    slot + 1 > phaseOrder[idx - 1].target_community_count,
                );
                const slotPhaseId = slotOwnerPhase?.id ?? (slot === 3 ? 'turn' : slot === 4 ? 'river' : '');
                const isSealSlot = Boolean(slotOwnerPhase?.reveals_sealed);
                return (
                  <div
                    key={slot}
                    className={[
                      'card-slot-empty',
                      isSealSlot ? 'seal-alcove' : '',
                      anticipatingSlot === slot ? 'slot-anticipating' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    data-vfx-anchor={`comm-card-${slot}`}
                    title={
                      slotOwnerPhase
                        ? isSealSlot
                          ? t('table.alcoveSealed', { phase: phaseName(t, slotPhaseId, slotOwnerPhase.label) })
                          : t('table.alcove', { phase: phaseName(t, slotPhaseId, slotOwnerPhase.label) })
                        : undefined
                    }
                  >
                    <span className="alcove-corner tl" aria-hidden="true" />
                    <span className="alcove-corner tr" aria-hidden="true" />
                    <span className="alcove-corner bl" aria-hidden="true" />
                    <span className="alcove-corner br" aria-hidden="true" />
                    {slotPhaseId && (
                      <span className="alcove-emblem" aria-hidden="true">
                        <PhaseEmblemIcon phaseId={slotPhaseId} revealsSealed={isSealSlot} size={14} />
                      </span>
                    )}
                    <span className="alcove-label">
                      {slotPhaseId ? phaseName(t, slotPhaseId, slotOwnerPhase?.label) : `#${slot + 1}`}
                    </span>
                  </div>
                );
              }
              const act = canTargetCommunity(slot);
              const anim = boardAnim[slot] ?? null;
              const flipDelay =
                anim === 'reveal'
                  ? slot < initialCommunityCount
                    ? beatsCfg.flopCardFlipBaseMs + slot * beatsCfg.flopCardFlipStaggerMs
                    : beatsCfg.turnRiverFlipDelayMs
                  : 0;
              const slideFromDeckPx = -(105 + slot * 72);
              return (
                <PlayingCard
                  key={`${v.hand_number}-${slot}-${card.code}-fx-${boardFxGen[slot]}`}
                  card={card}
                  anchored={v.board.anchored_slots.includes(slot)}
                  underThreat={boardThreatenedSlot === slot}
                  recentEventTag={!showdown && !isPreShowdownReveal ? boardRecentTag[slot] : null}
                  winningHighlight={winningCardIds.has(card.id)}
                  selectable={Boolean(act)}
                  subdued={Boolean(targetMode && !act)}
                  targetHint={act ? t('table.threatBoard', { slot: slot + 1 }) : undefined}
                  animState={anim}
                  animDelayMs={flipDelay}
                  dealOffsetPx={slideFromDeckPx}
                  onClick={() => {
                    if (act && targetMode?.effectivePowerId === 'transposicao_arcana') {
                      setTargetMode({ ...targetMode, selectedBoardSlot: slot });
                    } else {
                      executeTargeted(act);
                    }
                  }}
                  testId={`comm-card-${slot}`}
                />
              );
            })}
          </div>

          <div className="discard-well-wrap" ref={discardWrapRef} data-vfx-anchor="discard">
            <button
              type="button"
              className={`discard-well ${totalDiscards > 0 ? 'has-cards' : ''} ${
                v.me.discarded_private.length > 0 ? 'has-private-echo' : ''
              } ${showDiscardsPopover ? 'open' : ''}`}
              aria-expanded={showDiscardsPopover}
              aria-label={t('table.discardsInspect')}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.7 });
                setShowDiscardsPopover((prev) => !prev);
              }}
              data-testid="btn-discards"
            >
              <span className="discard-reliquary-glyph" aria-hidden="true">
                <svg width="20" height="18" viewBox="0 0 20 18" fill="none">
                  <rect x="2" y="4" width="11" height="12" rx="1" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                  <rect x="6" y="1.5" width="11" height="12" rx="1" fill="rgba(8, 22, 19, 0.9)" stroke="currentColor" strokeWidth="1.35" />
                  <polygon points="11.5,5.2 13.6,7.5 11.5,9.8 9.4,7.5" fill="currentColor" opacity="0.85" />
                </svg>
              </span>
              <span className="discard-well-title">{t('table.discards')}</span>
              <span className="discard-abacus" data-testid="discard-abacus">
                {discardGroups.map(({ kind, cards, short }) => (
                  <span key={kind} className={`discard-abacus-row is-${kind}${cards.length ? ' is-lit' : ''}`}>
                    <span className="discard-abacus-lbl">{t(short)}</span>
                    <span className="discard-abacus-pips" aria-hidden="true">
                      {[0, 1, 2].map(index => (
                        <span key={index} className={`discard-bead is-${kind}${index < cards.length ? ' is-on' : ''}`} />
                      ))}
                    </span>
                    <strong className="discard-abacus-val">{cards.length}</strong>
                  </span>
                ))}
              </span>
            </button>

            {showDiscardsPopover && (
              <div className="tooltip-bubble discard-ledger" role="region" aria-label={t('table.discardDetails')} data-testid="discards-popover">
                <strong className="discard-ledger-title">{t('table.discardDetails')}</strong>
                {totalDiscards === 0 && <div>{t('table.discardEmpty')}</div>}
                {discardGroups.filter(group => group.cards.length > 0).map(({ kind, label, cards }) => (
                  <div key={kind} className={`discard-ledger-group is-${kind}`} data-discard-group={kind}>
                    <strong>{t(label)}</strong>
                    <div className="discard-ledger-cards">
                      {cards.map(card => <PlayingCard key={card.code} card={card} size="xs" />)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* === PLAYER ZONE === */}
        <section
          className={[
            'player-zone arena-layer',
            visualMeActing && !isPlayingBack && !isReactionTurn ? 'zone-active-me' : '',
            isReactionTurn ? 'zone-reaction-me' : '',
            visualOppActing || isPlayingBack ? 'zone-observing' : '',
            v.me.silenced ? 'dock-silenced' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-testid="player-zone"
        >
          {/* Canonical Single-Source Brass Priority Horizon Rail anchored strictly to the top border seam of player-zone */}
          <PriorityHorizonRail
            direction={transitionDir}
            lightingMode={lightingMode}
            tablePhase={displayPhase}
            isExhaling={isExhaling}
            priorityBanner={priorityBanner}
            enemyName={enemy.name}
            reducedMotion={animationSpeed === 'reduced'}
            oppChainPulseKey={oppChainPulseKey}
            fallbackOwner={stablePriorityOwner}
            waiting={controlsLocked ? 'resolve' : choicePending ? 'choose' : undefined}
          />

          {handoffPulseKey > 0 && animationSpeed !== 'reduced' && (
            <div key={handoffPulseKey} className="control-handoff-sheen anim-handoff-sweep" aria-hidden="true" />
          )}

          <div className="player-hand-bar" data-vfx-anchor="my-hero">
            <div className="hand-and-rank" data-testid="player-hand" data-instruction-highlight={highlight('cards')}>
              <div className={`player-cards-pair ${privateCount === 3 ? 'three-cards' : ''}`}>
                {Array.from({ length: privateCount }, (_, slot) => slot).map((slot) => {
                  const card = v.me.hand[slot] ?? null;
                  const isSealedMine = Boolean(v.me.sealed_slots?.includes(slot)) || card === null;
                  const isSealedOpened = Boolean(v.me.sealed_opened_slots?.includes(slot));
                  const act = canTargetOwnHand(slot);
                  const anim = holeAnim[slot] ?? null;
                  return (
                    <PlayingCard
                      key={`${v.hand_number}-${slot}-${card ? card.code : 'sealed'}-fx-${holeFxGen[slot]}`}
                      card={card}
                      size={privateCount === 3 ? 'md' : 'lg'}
                      faceDown={isSealedMine}
                      sealed={isSealedMine}
                      sealedImminent={isSealedMine && isSealedImminent}
                      sealedOwnerSide="player"
                      sealedJustOpened={isSealedOpened && isSealedJustOpenedPhase}
                      shielded={v.me.shielded_slots.includes(slot)}
                      spiedByOpponent={(v.me.known_by_opponent_slots || []).includes(slot)}
                      underThreat={myThreatenedSlot === slot}
                      recentEventTag={!showdown && !isPreShowdownReveal ? holeRecentTag[slot] : null}
                      marked={v.effects?.some((effect) => effect.power_id === 'marca_do_destino' &&
                        effect.target_zone === 'my_hand' && effect.target_slot === slot)}
                      winningHighlight={card !== null && winningCardIds.has(card.id)}
                      selectable={Boolean(act)}
                      subdued={Boolean(targetMode && !act)}
                      targetHint={act ? t('table.ownTarget', { slot: slot + 1 }) : undefined}
                      animState={anim}
                      animDelayMs={
                        anim === 'deal'
                          ? beatsCfg.holeCardDealBaseMs + slot * beatsCfg.holeCardDealStaggerMs
                          : 0
                      }
                      onClick={() => executeTargeted(act)}
                      instructionHighlight={(slot === 0 && targetMode?.powerId === 'transmutacao' && highlight('transmute'))
                        || (slot === 2 && highlight('sealed'))}
                      instructionDescription={slot === 0 && targetMode?.powerId === 'transmutacao' ? guidedDescription : undefined}
                      testId={`my-card-${slot}`}
                    />
                  );
                })}
              </div>

              {v.me.current_eval ? (
                <div
                  className={`hand-rank-chip ${handStrengthTier}`}
                  data-testid="my-hand-eval"
                  title={t('table.bestFive', { cards: v.me.current_eval.best_five.map((card) => card.label).join(', ') })}
                >
                  <div className="rk-header-line">
                    <span className="rk-title">
                      {v.me.current_eval.composition_rule === 'exact_2_plus_3'
                        ? t('table.bestExact')
                        : t('table.best')}
                    </span>
                    {v.me.current_eval.composition_rule === 'exact_2_plus_3' && (
                      <span className="rk-formula-pips" aria-hidden="true">
                        <span className="fp priv" />
                        <span className="fp priv" />
                        <span className="fp-plus">+</span>
                        <span className="fp board" />
                        <span className="fp board" />
                        <span className="fp board" />
                      </span>
                    )}
                  </div>
                  <div className="rk-name">{formatHandEvalDisplay(v.me.current_eval, t)}</div>
                </div>
              ) : (
                v.me.eval_unavailable_reason && (
                  <div
                    className="hand-rank-chip hand-rank-pending tier-pending"
                    data-testid="my-hand-eval"
                    title={t(match.composition_mode === 'exact_2_plus_3' ? 'table.evalWaitExact' : 'table.evalWaitFree')}
                  >
                    <div className="rk-header-line">
                      <span className="rk-title">{t('table.recipe')}</span>
                      <span className="rk-formula-pips muted" aria-hidden="true">
                        <span className="fp priv" />
                        <span className="fp priv" />
                        <span className="fp-plus">+</span>
                        <span className="fp board" />
                        <span className="fp board" />
                        <span className="fp board" />
                      </span>
                    </div>
                    <div className="rk-name" style={{ fontSize: '0.82rem' }}>
                      {t(match.composition_mode === 'exact_2_plus_3' ? 'table.evalWait' : 'table.evalWaitCards')}
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="player-controls-cluster">
              <div
                className={`arcana-meter-row arcana-conduit-tray ${
                  myRefill?.recovered || (arcanaDelta && arcanaDelta.val > 0)
                    ? 'arcana-surge' : arcanaDelta ? 'arcana-spend' : ''
                }`}
                data-vfx-anchor="my-arcana"
              >
                <span className="arcana-label tabular-nums">
                  {t('table.arcana')} <strong>{v.me.arcana}</strong>/{v.me.max_arcana}
                </span>
                <div className="arcana-crystals" data-testid="arcana-orbs">
                  {Array.from({ length: v.me.max_arcana }).map((_, i) => (
                    <span
                      key={i}
                      className={`arcana-socket ${i < v.me.arcana ? 'charged' : 'depleted'}`}
                    >
                      <CrystalIcon size={22} filled={i < v.me.arcana} />
                    </span>
                  ))}
                </div>
                {myRefill && (
                  <span className="arcana-refill" data-testid="my-arcana-refill"
                    aria-label={t('table.refill', { carried: myRefill.carried, recovered: myRefill.recovered })}>
                    {t('table.refillCompact', { carried: myRefill.carried, recovered: myRefill.recovered })}
                  </span>
                )}
                <CatalystCharges charges={v.me.catalyst_charges} side="me" />
                {!!v.pact_credits?.me && <span className="pact-credit">{t('table.pact', { gain: v.pact_credits.me })}</span>}
                {arcanaDelta && (
                  <span
                    key={arcanaDelta.key}
                    className={`arcana-delta-float anim-delta-float ${arcanaDelta.val < 0 ? 'spend' : ''}`}
                    data-testid="my-arcana-delta"
                  >
                    {arcanaDelta.val > 0 ? `+${arcanaDelta.val}` : arcanaDelta.val}
                  </span>
                )}
              </div>

              <div className="player-substatus-row tabular-nums">
                <span>
                  {isMainClean ? t('table.myCasts') : t('table.myPowers')}{' '}
                  <strong>
                    {formatPowerUsageCount(v.me.powers_used, v.max_powers_per_hand)}
                  </strong>
                </span>
                {v.me.focus > 0 && (
                  <span className="badge-pill cyan focus-crest-pill" data-testid="focus-badge">
                    <SparkIcon size={11} />
                    <span>{v.me.focus > 1 ? t('table.focusStack', { count: v.me.focus }) : t('table.focusReady')}</span>
                  </span>
                )}
                {v.me.silenced && (
                  <span className="badge-pill crimson silenced-crest-pill" data-testid="silenced-badge">
                    <SilenceIcon size={11} />
                    <span>{t('table.silencedThisAction')}</span>
                  </span>
                )}
                {(v.me.active_artifacts?.length ?? 0) > 0 && (
                  <span className="hud-relic-strip" data-testid="my-relic-strip">
                    {v.me.active_artifacts!.map((aid) => {
                      const art = artifactsMap?.[aid];
                      return (
                        <span key={aid} className="hud-relic-pip" title={art ? t('table.relicDetails', {
                          name: t(`content.artifact.${aid}.name`, {}, art.name),
                          summary: t(`content.artifact.${aid}.summary`, {}, art.summary),
                        }) : undefined}>
                          <ArtifactSigil artifactId={aid} size={15} />
                        </span>
                      );
                    })}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.68rem', padding: '1px 7px' }}
                  onClick={() => {
                    arcaneAudio.play('ui_click', { volume: 0.65 });
                    setShowDockRules(true);
                  }}
                  aria-haspopup="dialog"
                  data-testid="btn-toggle-dock-rules"
                >
                  {t('table.showRules')}
                </button>
              </div>

              <div className="action-controls">
                <button
                  type="button"
                  className={`btn btn-secondary btn-concentrate ${concentrationSpent ? 'is-channeled' : ''}`}
                  disabled={controlsLocked || !match.can_concentrate || !allowAction({ type: 'concentrate' })}
                  title={
                    (match.concentrate_disabled_reason_key
                      ? t(match.concentrate_disabled_reason_key, match.concentrate_disabled_reason_params, match.concentrate_disabled_reason ?? undefined)
                      : match.concentrate_disabled_reason) ||
                    t('table.concentrateHint', { gain: concentrateGain, focus: focusCost, turn: oppMustStillAct ? 'rival' : 'phase', enemy: enemy.name })
                  }
                  onClick={() => {
                    setTargetMode(null);
                    onAction({ type: 'concentrate' });
                  }}
                  data-testid="btn-concentrate"
                >
                  <FocusReticleIcon size={16} />
                  <span>{concentrateLabel}</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-primary btn-lg ${!oppMustStillAct && !nextPhaseObj ? 'btn-pass-showdown' : ''}`}
                  style={{ minHeight: 42, padding: '2px 20px', fontSize: '1.1rem' }}
                  disabled={!canNormalPass}
                  data-instruction-highlight={highlight('pass')}
                  aria-describedby={highlight('pass') ? guidedDescription : undefined}
                  title={passButtonTooltip}
                  onClick={() => {
                    setTargetMode(null);
                    onAction({ type: 'pass' });
                  }}
                  data-testid="btn-pass"
                >
                  <ChevronsRightIcon size={16} />
                  <span>{passButtonLabel}</span>
                </button>
              </div>
              <div
                className={`pass-hint-note ${canNormalPass && oppMustStillAct ? '' : 'is-placeholder'}`}
                data-testid={canNormalPass && oppMustStillAct ? 'pass-turn-hint' : undefined}
                aria-hidden={!(canNormalPass && oppMustStillAct)}
              >
                {canNormalPass && oppMustStillAct
                  ? t('table.passHint', { enemy: enemy.name })
                  : '\u00A0'}
              </div>
            </div>
          </div>

          <div
            className={`powers-dock ${match.grimoire ? 'four-active-powers' : ''} ${isPlayingBack ? 'dock-observing' : ''}`}
            data-testid="powers-dock"
            data-instruction-highlight={highlight('powers')}
            data-vfx-anchor="my-dock"
          >
            {match.me.equipped_powers.map((pid) => {
              const power = powersMap[pid];
              if (!power) return null;
              const phaseCost = power.phase_costs?.[displayPhase];
              const spec = phaseCost === undefined ? power : { ...power, base_cost: phaseCost };
              // Never spoil future power availability while playback is still resolving an earlier step
              const avail = isPlayingBack ? undefined : availMap[pid];
              const hint = getPhaseEffectHint(pid, spec, avail);
              const effPid = pid === 'espelho' && avail?.copied_power_id ? avail.copied_power_id : pid;
              const effSpec = powersMap[effPid] || spec;
              const powerHighlighted = (pid === 'pressagio' && highlight('omen'))
                || (pid === 'transmutacao' && targetMode?.powerId !== pid && highlight('transmute'));
              return (
                <PowerCard
                  key={pid}
                  power={spec}
                  availability={avail}
                  allPowersMap={powersMap}
                  phaseOrder={phaseOrder}
                  currentPhase={displayPhase}
                  castCountInHand={myPowerCastCounts[pid] || 0}
                  interactive
                  disabled={controlsLocked || Boolean(guide && !avail?.legal_actions.some(allowAction))}
                  instructionHighlight={powerHighlighted}
                  instructionDescription={powerHighlighted ? guidedDescription : undefined}
                  compact
                  selected={targetMode?.powerId === pid}
                  phaseEffectHint={hint}
                  focusCapWarning={Boolean(!isPlayingBack && effSpec.grants_focus && v.me.focus >= 1)}
                  onClick={event => handlePowerClick(pid, event)}
                  testId={`power-btn-${pid}`}
                />
              );
            })}
          </div>
        </section>
      </main>

      {/* === MATCH CHRONICLE SIDEBAR (Strictly Synchronized with PlaybackQueue!) === */}
      <aside className="chronicle-panel">
        <div className="chronicle-header">
          <CodexIcon size={16} />
          <h3 id={chronicleTitleId} className="chronicle-title">{t('table.chronicle')}</h3>
        </div>

        {opponentAi && (
          <div className="chronicle-ai-box" data-testid="ai-policy-badge" title={isMainClean ? undefined : opponentAi.algorithm}>
            <div className="chronicle-ai-top">
              <FlagIcon size={16} />
              <span className="chronicle-ai-name" title={`${enemy.name} (${t('content.archetype.' + enemy.archetype.id + '.name', {}, enemy.archetype.name)})`}>
                {isMainClean ? (
                  <strong>{enemy.name}</strong>
                ) : (
                  <>
                    {t('table.rivalPolicy', { policy: opponentAi.display_name })}
                  </>
                )}
              </span>
              {isMainClean ? (
                <button type="button" className="policy-info-btn" aria-expanded={policyOpen}
                  aria-controls={policyDetailsId} onClick={() => setPolicyOpen(open => !open)}>
                  <InfoIcon size={13} />
                  {t('table.rivalStyle')}
                </button>
              ) : (
                <span className={`badge-pill ${opponentAi.is_trained_ml ? 'emerald' : 'amber'}`}>
                  {t(opponentAi.is_trained_ml ? 'table.reinforcement' : 'table.heuristic')}
                </span>
              )}
            </div>
            {isMainClean ? (
              <div className="policy-popover" id={policyDetailsId} hidden={!policyOpen}>
                {t(opponentAi.is_trained_ml ? 'table.rivalStyleTrained' : 'table.rivalStyleTactical')}
              </div>
            ) : <span className="chronicle-ai-sub">{opponentAi.algorithm}</span>}
          </div>
        )}

        <div className="chronicle-list" role="region" aria-labelledby={chronicleTitleId} tabIndex={0} data-testid="match-log">
          {[...visiblePublicLog].reverse().map((entry) => (
            <div
              key={entry.seq}
              className={[
                'log-item',
                entry.actor_id === 0 ? 'actor-0' : entry.actor_id === 1 ? 'actor-1' : '',
                entry.cancelled ? 'cancelled' : '',
                entry.event_type === 'showdown' ? 'showdown' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
                <span style={{ marginTop: 2, color: 'var(--gold-primary)', flexShrink: 0 }}>
                  {entry.power_id ? (
                    <PowerSigil powerId={entry.effective_power_id || entry.power_id} size={16} />
                  ) : entry.event_type === 'showdown' ? (
                    <CrownIcon size={16} />
                  ) : (
                    <CardMiniIcon size={14} />
                  )}
                </span>
                <span>
                  <span className="log-phase-tag">[{phaseName(t, entry.phase)}]</span>
                  <span>{formatChronicleMessage(t, entry, powersMap, enemy.name, match.viewer_id)}</span>
                </span>
              </span>
            </div>
          ))}
        </div>

        <img
          src={SCENE_SPRITES.chronicleCompass}
          width={192}
          height={192}
          alt=""
          aria-hidden="true"
          className="chronicle-compass-img"
          draggable={false}
        />
      </aside>

      {targetMode?.effectivePowerId === 'transposicao_arcana' && targetMode.selectedBoardSlot !== undefined &&
        <PowerTargetChoice title={t('table.pickSuit', { card: v.board.community[targetMode.selectedBoardSlot].label })}
          busy={busy} onClose={() => setTargetMode({ ...targetMode, selectedBoardSlot: undefined })} onSelect={executeTargeted}
          choices={targetMode.legalActions.filter((action) => action.target_slot === targetMode.selectedBoardSlot).map((action) => {
            const suit = (['C', 'D', 'H', 'S'] as const)[action.secondary_index!];
            const card = v.board.community[action.target_slot!];
            return { action, label: `${card.rank_label} de ${suitName(suit)}` };
          })} />}

      {targetMode?.effectivePowerId === 'dissipacao' && <PowerTargetChoice
        title={t('table.dispelPrompt')} busy={busy} onClose={() => setTargetMode(null)} onSelect={executeTargeted}
        choices={targetMode.legalActions.flatMap((action) => {
          const effect = v.effects?.find(({ index }) => index === action.target_slot);
          if (!effect) return [];
          const zone = effect.target_zone === 'board' ? 'board' : effect.target_zone === 'my_hand' ? 'hand' : 'rivalHand';
          const location = effect.target_zone.endsWith('_hero')
            ? t(effect.owner_is_me ? 'table.ownerSelf' : 'table.ownerRival')
            : t(`table.effectZone.${zone}`, { slot: effect.target_slot! + 1 });
          return [{ action, powerId: effect.power_id, label: t('table.effectAt', { power: displayPower(effect.power_id), location }) }];
        })} />}

      {!isPlayingBack && match.decision_type === 'investida_arcana' && match.active_player_is_me
        && match.private_intel.pending_choice_cards && match.private_intel.pending_choice_target_slot != null && (
          <InvestidaChoice
            original={match.me.hand[match.private_intel.pending_choice_target_slot]}
            options={match.private_intel.pending_choice_cards}
            busy={busy}
            mustReplace={match.investida_v2}
            actionError={actionError}
            onChoose={(index) => onAction({ type: 'choose_investida', secondary_index: index })}
          />
      )}

      {showDockRules && (
        <ModalOverlay aria-labelledby="dock-rules-title" data-testid="dock-rules-dialog"
          onDismiss={() => setShowDockRules(false)} dismissOnBackdrop>
          <div className="modal-card">
            <div className="dock-rules-header">
              <h2 id="dock-rules-title" tabIndex={-1} data-dialog-focus>{t('table.showRules')}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowDockRules(false)}>
                {t('settings.close')}
              </button>
            </div>
            <div className="dock-rules-list" tabIndex={0} role="region" aria-labelledby="dock-rules-title">
              {match.me.equipped_powers.map((pid) => {
                const power = powersMap[pid];
                if (!power) return null;
                const phaseCost = power.phase_costs?.[displayPhase];
                return (
                  <PowerCard key={pid} power={phaseCost === undefined ? power : { ...power, base_cost: phaseCost }}
                    currentPhase={displayPhase} showRulesDetail />
                );
              })}
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* === MODAL: ESCOLHA ARCANA === */}
      {!isPlayingBack &&
        match.decision_type === 'escolha_arcana' &&
        match.active_player_is_me &&
        match.private_intel.pending_choice_cards && (
          <ModalOverlay aria-labelledby="choice-decision-title" fallbackFocus={tableFocus} data-testid="modal-escolha-arcana">
            <div className="modal-card anim-modal-enter" style={{ maxWidth: 720 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <PowerSigil powerId="escolha_arcana" size={32} />
                <div>
                  <h2 id="choice-decision-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>{t('table.choiceTitle')}</h2>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-soft)' }}>
                    {t('table.choiceInstruction')}
                  </div>
                </div>
              </div>

              {decisionError}
              {guide?.options}
              <div className="showdown-versus-grid" style={{ marginBottom: 4 }}>
                <div className="showdown-side-box" style={{ background: 'rgba(13, 47, 42, 0.72)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 10 }}>
                    {t('table.drawn')}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
                    {match.private_intel.pending_choice_cards.map((c, idx) => (
                      <PlayingCard
                        key={c.code}
                        card={c}
                        size="lg"
                        selectable={!busy}
                        winningHighlight={escolhaDrawnIdx === idx}
                        targetHint={escolhaDrawnIdx === idx ? t('table.picked') : t('table.pick')}
                        onClick={() => {
                          if (busy) return;
                          arcaneAudio.play('ui_select', { volume: 0.75 });
                          setEscolhaDrawnIdx(idx);
                        }}
                        testId={`escolha-drawn-${idx}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="showdown-side-box">
                  <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 10 }}>
                    {t('table.chooseReplacement')}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
                    {match.me.hand.map((c, slot) => {
                      if (!c) {
                        return (
                          <PlayingCard
                            key={`sealed-${slot}`}
                            card={null}
                            size="md"
                            faceDown
                            sealed
                            subdued
                          />
                        );
                      }
                      return (
                        <PlayingCard
                          key={c.code}
                          card={c}
                          size="lg"
                          selectable={!busy}
                          targetHint={t('table.swapSlot', { slot: slot + 1 })}
                          onClick={() => {
                            if (busy) return;
                            arcaneAudio.play('private_choice_confirm', { volume: 0.78 });
                            onAction({
                              type: 'choose_escolha_arcana',
                              secondary_index: escolhaDrawnIdx,
                              target_slot: slot,
                            });
                          }}
                          testId={`escolha-replace-${slot}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </ModalOverlay>
        )}

      {/* === MODAL: ORÁCULO === */}
      {!isPlayingBack &&
        match.decision_type === 'oraculo' &&
        match.active_player_is_me &&
        match.private_intel.pending_choice_cards && (
          <ModalOverlay aria-labelledby="oracle-decision-title" fallbackFocus={tableFocus} data-testid="modal-oraculo">
            <div className="modal-card anim-modal-enter" style={{ textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <PowerSigil powerId="oraculo" size={32} />
                <h2 id="oracle-decision-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>{t('table.oracle')}</h2>
              </div>
              <p style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.9rem' }}>
                {t('table.oracleInstruction')}
              </p>
              {decisionError}
              {guide?.options}
              <div className="showdown-board-strip" style={{ gap: 28 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', marginBottom: 8, fontWeight: 700 }}>
                    {t('table.oracleTop')}
                  </div>
                  <PlayingCard card={match.private_intel.pending_choice_cards[0]} size="lg" />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8, fontWeight: 700 }}>
                    {t('table.oracleSecond')}
                  </div>
                  <PlayingCard card={match.private_intel.pending_choice_cards[1]} size="lg" />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    arcaneAudio.play('private_choice_confirm', { volume: 0.78 });
                    onAction({ type: 'choose_oraculo_order', secondary_index: 0 });
                  }}
                  data-testid="oraculo-keep"
                >
                  {t('table.oracleKeep', { card: match.private_intel.pending_choice_cards[0].label })}
                </button>
                <button
                  type="button"
                  className="btn btn-arcane"
                  disabled={busy}
                  onClick={() => {
                    arcaneAudio.play('private_choice_confirm', { volume: 0.80 });
                    onAction({ type: 'choose_oraculo_order', secondary_index: 1 });
                  }}
                  data-testid="oraculo-swap"
                >
                  {t('table.oracleSwap', { card: match.private_intel.pending_choice_cards[1].label })}
                </button>
              </div>
            </div>
          </ModalOverlay>
        )}

      {/* === MODAL: TRANSMUTAÇÃO PRECISA === */}
      {!isPlayingBack &&
        match.decision_type === 'transmutacao_scry' &&
        match.active_player_is_me &&
        match.private_intel.pending_choice_cards && (
          <ModalOverlay aria-labelledby="precise-decision-title" fallbackFocus={tableFocus} data-testid="modal-transmutacao-scry">
            <div className="modal-card anim-modal-enter" style={{ textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <PowerSigil powerId="transmutacao" size={32} />
                <h2 id="precise-decision-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>{t('table.preciseTitle')}</h2>
              </div>
              <p style={{ color: 'var(--text-soft)', marginTop: 0, fontSize: '0.9rem' }}>
                {t('table.preciseInstruction')}
              </p>
              {decisionError}
              {guide?.options}
              <div className="showdown-board-strip">
                <PlayingCard card={match.private_intel.pending_choice_cards[0]} size="lg" />
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    arcaneAudio.play('private_choice_confirm', { volume: 0.78 });
                    onAction({ type: 'choose_transmutacao_scry', secondary_index: 0 });
                  }}
                  data-testid="transmutacao-scry-keep"
                >
                  {t('table.keepTop')}
                </button>
                <button
                  type="button"
                  className="btn btn-arcane"
                  disabled={busy}
                  onClick={() => {
                    arcaneAudio.play('private_choice_confirm', { volume: 0.80 });
                    onAction({ type: 'choose_transmutacao_scry', secondary_index: 1 });
                  }}
                  data-testid="transmutacao-scry-bottom"
                >
                  {t('table.sendBottom')}
                </button>
              </div>
            </div>
          </ModalOverlay>
        )}

      {/* === MODAL: ECO DO PASSADO === */}
      {ecoModalOpen && (
        <ModalOverlay
          aria-labelledby="echo-decision-title"
          fallbackFocus={tableFocus}
          dismissOnBackdrop
          onDismiss={() => {
            arcaneAudio.play('ui_cancel', { volume: 0.7 });
            setEcoModalOpen(null);
          }}
          data-testid="modal-eco"
        >
          <div className="modal-card anim-modal-enter" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <PowerSigil powerId={ecoModalOpen.powerId} size={32} />
              <div>
                <h2 id="echo-decision-title" tabIndex={-1} data-dialog-focus style={{ margin: 0 }}>
                  {ecoModalOpen.powerId === 'espelho' ? t('table.mirrorEcho') : t('table.echo')}
                </h2>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-soft)' }}>
                  {t('table.echoInstruction')}
                </div>
              </div>
            </div>

            <div className="showdown-versus-grid" style={{ marginBottom: 14 }}>
              <div className="showdown-side-box" style={{ background: 'rgba(13, 47, 42, 0.72)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 10 }}>
                  {t('table.echoDiscard')}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
                  {match.me.discarded_private.map((c, idx) => (
                    <PlayingCard
                      key={`${idx}-${c.code}`}
                      card={c}
                      selectable={!busy}
                      winningHighlight={ecoSelectedDisc === idx}
                      targetHint={ecoSelectedDisc === idx ? t('table.recover') : t('table.pick')}
                      onClick={() => {
                        if (busy) return;
                        arcaneAudio.play('ui_select', { volume: 0.75 });
                        setEcoSelectedDisc(idx);
                      }}
                      testId={`eco-discard-${idx}`}
                    />
                  ))}
                </div>
              </div>

              <div className="showdown-side-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)', fontWeight: 700, marginBottom: 10 }}>
                  {t('table.chooseReplacement')}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
                  {match.me.hand.map((c, slot) => {
                    if (!c) {
                      return (
                        <PlayingCard
                          key={`eco-sealed-${slot}`}
                          card={null}
                          size="md"
                          faceDown
                          sealed
                          subdued
                        />
                      );
                    }
                    return (
                      <PlayingCard
                        key={c.code}
                        card={c}
                        size="lg"
                        selectable={!busy}
                        targetHint={t('table.swapSlot', { slot: slot + 1 })}
                        onClick={() => {
                          if (busy) return;
                          const act = ecoModalOpen.actions.find(
                            (a) => a.target_slot === slot && a.secondary_index === ecoSelectedDisc
                          );
                          arcaneAudio.play('ui_click', { volume: 0.8 });
                          setEcoModalOpen(null);
                          if (act) onAction(act);
                        }}
                        testId={`eco-replace-${slot}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                arcaneAudio.play('ui_cancel', { volume: 0.7 });
                setEcoModalOpen(null);
              }}
            >
              {t('table.cancel')}
            </button>
          </div>
        </ModalOverlay>
      )}

      {/* === OVERLAY: SHOWDOWN VERDICT TRIBUNAL === */}
      {verdictResult && (
        <ShowdownVerdictModal
          fallbackFocus={tableFocus}
          match={match}
          handResult={verdictResult}
          enemy={enemy}
          winningCardIds={winningCardIds}
          busy={busy}
          onNextHand={onNextHand}
          powersMap={powersMap}
          onContinueAfterMatch={onContinueAfterMatch}
          continueMatchLabel={continueMatchLabel}
          guideOptions={guide?.options}
          guideExplanation={guide?.verdictExplanation}
          actionError={actionError}
          onReviewTable={allowFinalVerdictReview && match.is_finished
            ? () => setReviewedVerdictSeq(sessionSeq)
            : undefined}
        />
      )}
    </div>
  );
};
