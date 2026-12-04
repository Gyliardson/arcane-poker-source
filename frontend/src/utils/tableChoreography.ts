import type { Translate } from '../i18n';
import { phaseName } from '../i18n/gameText';
import { arcaneAudio } from '../audio/AudioEngine';
import {
  computeReadingBudget,
  FAST_READING_PROFILE,
  resolveActiveReadingProfile,
  type CognitiveReadingProfile,
  type MessageCategory,
} from '../config/cognitiveTiming';
import {
  getBeatsForSpeed,
  resolveActivePacingPreset,
  resolveActiveTransitionDirection,
  type AnimationSpeed,
  type PacingPreset,
  type TransitionDirectionProfile,
} from '../config/pacingConfig';
import type { CardAnimState } from '../components/PlayingCard';
import type { TableVfxBeam, VfxAnchorId } from '../components/TableVfxLayer';
import type { Phase, PowerCatalogItem, PowerCategory, StepEventDTO, StepSnapshotDTO } from '../types/game';
import { buildCognitiveSpecForEvent, formatStepEvent } from './stepEventFormatters';

export interface ResolvedCardFx {
  zone: 'my_hand' | 'opp_hand' | 'board' | null;
  slot: number | null;
  anim: CardAnimState;
  tag: string | null;
}

export type BeatPhase =
  | 'event'
  | 'action_close'
  | 'neutral_rest'
  | 'turn_to_opp'
  | 'opp_chain_step'
  | 'spell_launch'
  | 'spell_impact'
  | 'phase_intro'
  | 'phase_reveal'
  | 'showdown_intro'
  | 'showdown_reveal'
  | 'reaction_cue'
  | 'turn_to_me'
  // Legacy v0.5.1 baseline beat phases preserved for comparative benchmarking
  | 'opp_intent'
  | 'breath'
  | 'handoff_pause';

export interface BeatCognitiveMeta {
  category: MessageCategory;
  headline: string;
  detail?: string;
  charCount: number;
  plannedLegibleMs: number;
  enterOverheadMs: number;
  effectiveCps: number;
}

export interface PlaybackBeat {
  beatIndex: number;
  eventIndex: number;
  event: StepEventDTO;
  phase: BeatPhase;
  durationMs: number;
  snapshot: StepSnapshotDTO | null;
  logSeq: number;
  applyVisuals: boolean;
  cumulativeMode: boolean;
  playAudio: boolean;
  preserveBeam?: boolean;
  beamMode?: 'cast' | 'aim';
  // Optional semantic metadata for transition ceremonies
  transitionPhaseTarget?: Phase;
  transitionSubtitle?: string;
  chainActionIndex?: number;
  /** Centralized reading-time & legibility telemetry metadata (v0.5.3). */
  cognitiveMeta?: BeatCognitiveMeta;
}

export function resolveEventTargetAnchor(ev: StepEventDTO): VfxAnchorId {
  const slot = ev.target_slot;
  if (ev.target_zone === 'opp_hand' && slot != null && slot >= 0 && slot < 3) {
    return `opp-card-${slot}` as VfxAnchorId;
  }
  if (ev.target_zone === 'my_hand' && slot != null && slot >= 0 && slot < 3) {
    return `my-card-${slot}` as VfxAnchorId;
  }
  if (ev.target_zone === 'board' && slot != null && slot >= 0 && slot < 6) {
    return `comm-card-${slot}` as VfxAnchorId;
  }
  if (ev.target_zone === 'deck') return 'deck';
  if (ev.target_zone === 'opp_hero') return 'opp-crest';
  if (ev.target_zone === 'my_hero') return 'my-hero';
  if (ev.target_zone === 'my_arcana') return 'my-arcana';
  if (ev.target_zone === 'opp_arcana') return 'opp-arcana';
  return 'center';
}

export function buildEventVfxBeam(
  ev: StepEventDTO,
  powersMap: Record<string, PowerCatalogItem>,
  fxKey: number,
  mode: 'cast' | 'aim' = 'cast',
): TableVfxBeam | null {
  if (ev.kind === 'sealed_reveal') {
    const sSlot = ev.sealed_slot ?? ev.target_slot ?? 2;
    return {
      key: fxKey,
      powerId: 'sealed_unseal',
      sourcePowerId: 'sealed_unseal',
      category: 'phase',
      origin: `my-card-${sSlot}` as VfxAnchorId,
      target: `my-card-${sSlot}` as VfxAnchorId,
      secondaryOrigin: `opp-card-${sSlot}` as VfxAnchorId,
      blocked: false,
      wardKind: null,
      isOpponent: false,
      mode: 'cast',
    };
  }

  if (ev.kind === 'concentrate') {
    const anchor: VfxAnchorId = ev.actor_is_me === false ? 'opp-arcana' : 'my-arcana';
    return {
      key: fxKey,
      powerId: 'concentrate',
      sourcePowerId: 'concentrate',
      category: 'information',
      origin: anchor,
      target: anchor,
      secondaryOrigin: null,
      blocked: false,
      wardKind: null,
      isOpponent: ev.actor_is_me === false,
      mode: 'cast',
    };
  }

  if (ev.kind === 'pact_recovery') {
    const isOpp = ev.actor_is_me === false;
    return {
      key: fxKey,
      powerId: 'pact_recovery',
      sourcePowerId: 'pacto_arcano',
      category: 'manipulation',
      origin: 'discard',
      target: isOpp ? 'opp-arcana' : 'my-arcana',
      secondaryOrigin: null,
      blocked: false,
      wardKind: null,
      isOpponent: isOpp,
      mode: 'cast',
    };
  }

  if (ev.kind === 'guardian_ability') {
    const isOpp = ev.actor_is_me === false;
    return {
      key: fxKey,
      powerId: 'guardian_ability',
      sourcePowerId: ev.guardian_ability_id || 'guardian_ability',
      category: 'phase',
      origin: isOpp ? 'opp-crest' : 'my-hero',
      target: isOpp ? 'opp-arcana' : 'my-arcana',
      secondaryOrigin: null,
      blocked: false,
      wardKind: null,
      isOpponent: isOpp,
      mode: 'cast',
    };
  }

  const effPid = ev.effective_power_id || ev.power_id;
  if (!effPid) return null;

  const isOpponent = ev.actor_is_me === false;
  const spec = powersMap[effPid];
  const category: PowerCategory | 'phase' | 'reaction' =
    ev.kind === 'reaction_blocked'
      ? 'protection'
      : spec?.category ?? 'phase';

  if (ev.kind === 'reaction_blocked') {
    const attackerOrigin: VfxAnchorId = ev.actor_is_me ? 'opp-crest' : 'my-hero';
    return {
      key: fxKey,
      powerId: effPid,
      sourcePowerId: ev.blocked_source_power_id || ev.power_id,
      category: 'protection',
      origin: attackerOrigin,
      target: resolveEventTargetAnchor(ev),
      blocked: true,
      wardKind: ev.ward_applied,
      isOpponent,
      mode: 'cast',
    };
  }

  if (ev.kind !== 'power_resolved' && ev.kind !== 'power_announced' && ev.kind !== 'power_started') {
    return null;
  }

  let origin: VfxAnchorId = isOpponent ? 'opp-crest' : 'my-hero';
  let secondaryOrigin: VfxAnchorId | null = null;
  let target = resolveEventTargetAnchor(ev);

  if (ev.power_id === 'espelho') {
    secondaryOrigin = isOpponent ? 'my-dock' : 'opp-powers';
  } else if (effPid === 'eco_do_passado') {
    origin = 'discard';
  } else if (effPid === 'pacto_arcano') {
    secondaryOrigin = 'discard';
  } else if (effPid === 'catalisador') {
    target = isOpponent ? 'opp-arcana' : 'my-arcana';
  } else if (['transmutacao', 'investida_arcana', 'escolha_arcana', 'reescrever_destino', 'transposicao_arcana'].includes(effPid || '')) {
    secondaryOrigin = 'deck';
  }

  return {
    key: fxKey,
    powerId: effPid,
    sourcePowerId: ev.power_id,
    category,
    origin,
    target,
    secondaryOrigin,
    blocked: false,
    wardKind: ev.ward_applied,
    isOpponent,
    mode: ev.kind === 'power_announced' ? 'aim' : mode,
  };
}

export function resolvePowerCardFx(ev: StepEventDTO): ResolvedCardFx {
  const effPid = ev.effective_power_id || ev.power_id;
  const slot = ev.target_slot;

  if (ev.kind === 'phase_advance') {
    const bSlot =
      ev.community_slot != null
        ? ev.community_slot
        : ev.to_phase === 'turn'
        ? 3
        : ev.to_phase === 'river'
        ? 4
        : null;
    if (bSlot !== null) {
      return {
        zone: 'board',
        slot: bSlot,
        anim: ev.was_predicted ? 'predict-hit' : 'reveal',
        tag: ev.was_predicted ? 'card.recent.predicted' : null,
      };
    }
    return { zone: null, slot: null, anim: null, tag: null };
  }

  if (ev.kind === 'sealed_reveal') {
    const sSlot = ev.sealed_slot ?? ev.target_slot ?? 2;
    return { zone: 'my_hand', slot: sSlot, anim: 'sealed-unseal', tag: 'card.recent.unsealed' };
  }

  if (ev.kind !== 'power_resolved' && ev.kind !== 'reaction_blocked') {
    return { zone: null, slot: null, anim: null, tag: null };
  }

  if (effPid === 'marca_do_destino') {
    if ((ev.target_zone === 'opp_hand' || ev.target_zone === 'my_hand') && slot != null && slot >= 0 && slot < 3) {
      return { zone: ev.target_zone, slot, anim: 'mark', tag: null };
    }
    return { zone: null, slot: null, anim: null, tag: null };
  }

  if (effPid === 'dissipacao') {
    if (ev.target_zone === 'opp_hand' || ev.target_zone === 'my_hand' || ev.target_zone === 'board') {
      if (slot != null && slot >= 0) {
        return { zone: ev.target_zone, slot, anim: 'dispel', tag: 'card.recent.dispelled' };
      }
    }
    return { zone: null, slot: null, anim: null, tag: null };
  }

  if (effPid === 'transposicao_arcana' && ev.kind === 'power_resolved') {
    return ev.new_card && slot !== null ? { zone: 'board', slot, anim: 'transpose', tag: 'card.recent.transposed' } :
      { zone: null, slot: null, anim: null, tag: null };
  }

  if (effPid === 'pacto_arcano' && ev.kind === 'power_resolved') {
    if ((ev.target_zone === 'opp_hand' || ev.target_zone === 'my_hand') && slot != null && slot >= 0 && slot < 3) {
      return { zone: ev.target_zone, slot, anim: 'pact', tag: 'card.recent.pact' };
    }
  }

  if (ev.target_zone === 'opp_hand' && slot != null && slot >= 0 && slot < 3) {
    if (ev.kind === 'reaction_blocked') {
      return { zone: 'opp_hand', slot, anim: 'block-deflect', tag: 'card.recent.blocked' };
    }
    if (ev.ward_applied === 'shield') {
      return { zone: 'opp_hand', slot, anim: 'ward-shield', tag: null };
    }
    if (effPid === 'olho_arcano') {
      return { zone: 'opp_hand', slot, anim: 'flip', tag: null };
    }
    if (effPid === 'desorientar') {
      return { zone: 'opp_hand', slot, anim: 'disorient', tag: 'card.recent.disoriented' };
    }
    if (effPid === 'eco_do_passado') {
      return { zone: 'opp_hand', slot, anim: 'echo', tag: 'card.recent.recovered' };
    }
    if (effPid === 'escolha_arcana') {
      return { zone: 'opp_hand', slot, anim: 'transmute', tag: 'card.recent.choice' };
    }
    return { zone: 'opp_hand', slot, anim: 'transmute', tag: effPid === 'investida_arcana' ? 'card.recent.swapped' : 'card.recent.transmuted' };
  }

  if (ev.target_zone === 'my_hand' && slot != null && slot >= 0 && slot < 3) {
    if (ev.kind === 'reaction_blocked') {
      return { zone: 'my_hand', slot, anim: 'block-deflect', tag: 'card.recent.protected' };
    }
    if (ev.ward_applied === 'shield') {
      return { zone: 'my_hand', slot, anim: 'ward-shield', tag: null };
    }
    if (effPid === 'olho_arcano') {
      return { zone: 'my_hand', slot, anim: 'spy-scan', tag: null };
    }
    if (ev.kind === 'power_resolved' && effPid === 'desorientar') {
      return { zone: 'my_hand', slot, anim: 'disorient', tag: 'card.recent.disoriented' };
    }
    if (effPid === 'eco_do_passado') {
      return { zone: 'my_hand', slot, anim: 'echo', tag: 'card.recent.recovered' };
    }
    return { zone: 'my_hand', slot, anim: 'transmute', tag: effPid === 'investida_arcana' ? 'card.recent.swapped' : 'card.recent.transmuted' };
  }

  if (ev.target_zone === 'board' && slot != null && slot >= 0 && slot < 6) {
    if (ev.kind === 'reaction_blocked') {
      return { zone: 'board', slot, anim: 'block-deflect', tag: 'card.recent.blocked' };
    }
    if (ev.ward_applied === 'anchor') {
      return { zone: 'board', slot, anim: 'ward-anchor', tag: null };
    }
    return { zone: 'board', slot, anim: 'rewrite', tag: 'card.recent.rewritten' };
  }

  return { zone: null, slot: null, anim: null, tag: null };
}

export function playStepEventAudio(
  ev: StepEventDTO,
  speed: AnimationSpeed,
  preset: PacingPreset = resolveActivePacingPreset(),
): void {
  const isFast = speed === 'fast';
  const effPid = ev.effective_power_id || ev.power_id;
  const beats = getBeatsForSpeed(speed, preset);

  if (ev.kind === 'guardian_ability') {
    arcaneAudio.playGuardianAbility(ev.guardian_ability_id, ev.actor_is_me === false, { volume: 0.90 });
    return;
  }

  if (ev.kind === 'pact_recovery') {
    arcaneAudio.play('pact_recovery', {
      volume: 0.85,
      pan: ev.actor_is_me === false ? 0.14 : -0.14,
    });
    return;
  }

  if (ev.kind === 'hand_start') {
    if (speed === 'reduced') {
      arcaneAudio.play('card_shuffle', { volume: 0.72 });
      return;
    }
    const stepMs = beats.handDealAudioStepMs;
    arcaneAudio.play('card_shuffle', { volume: 0.56 });
    const baseDelay = isFast ? 70 : 160;
    for (let idx = 0; idx < 7; idx += 1) {
      arcaneAudio.playCardDeal(idx, idx % 2 === 1, baseDelay + Math.round(stepMs * idx));
    }
    return;
  }

  if (ev.kind === 'pass') {
    arcaneAudio.play('pass_check', {
      volume: ev.actor_is_me ? 0.72 : 0.64,
      pan: ev.actor_is_me ? -0.1 : 0.12,
    });
    if (ev.expired_silence) {
      arcaneAudio.play('power_silencio_expire', { volume: 0.72, delayMs: isFast ? 60 : 140 });
    }
    return;
  }

  if (ev.kind === 'concentrate') {
    arcaneAudio.play('concentrate_cast', {
      volume: 0.80,
      pan: ev.actor_is_me ? -0.15 : 0.15,
    });
    arcaneAudio.play('arcana_gain', {
      volume: 0.86,
      pan: ev.actor_is_me ? -0.15 : 0.15,
      delayMs: isFast ? 55 : 130,
    });
    if (ev.expired_silence) {
      arcaneAudio.play('power_silencio_expire', { volume: 0.7, delayMs: isFast ? 95 : 220 });
    }
    return;
  }

  if (ev.kind === 'power_announced') {
    if (ev.actor_is_me === false) {
      arcaneAudio.duckAmbient(1000);
      arcaneAudio.play('reaction_alert', { volume: 0.92 });
    } else {
      arcaneAudio.play('ui_select', { volume: 0.68 });
    }
    return;
  }

  if (ev.kind === 'power_started') {
    if (
      effPid === 'escolha_arcana' ||
      effPid === 'oraculo' ||
      effPid === 'investida_arcana' ||
      effPid === 'eco_do_passado' ||
      effPid === 'transmutacao'
    ) {
      arcaneAudio.play(ev.actor_is_me === false ? 'card_shuffle' : 'private_choice_open', {
        volume: 0.76,
      });
    } else {
      arcaneAudio.play('ui_select', { volume: 0.76 });
    }
    return;
  }

  if (ev.kind === 'reaction_passed') {
    arcaneAudio.play('ui_cancel', { volume: 0.56 });
    return;
  }

  if (ev.kind === 'reaction_blocked') {
    arcaneAudio.playReactionBlock(ev.ward_applied);
    return;
  }

  if (ev.kind === 'power_resolved') {
    const isOpp = ev.actor_is_me === false;
    if (ev.power_id === 'espelho' && effPid && effPid !== 'espelho') {
      arcaneAudio.play('power_espelho', { volume: 0.88, pan: isOpp ? 0.14 : -0.12 });
      arcaneAudio.playPower(effPid, isOpp, { volume: 0.76, delayMs: isFast ? 110 : 250 });
    } else if (effPid) {
      arcaneAudio.playPower(effPid, isOpp, { volume: 0.90 });
    }
    if (
      ev.arcana_before != null &&
      ev.arcana_after != null &&
      ev.arcana_after < ev.arcana_before
    ) {
      arcaneAudio.play('arcana_spend', {
        volume: 0.44,
        pan: isOpp ? 0.14 : -0.14,
        delayMs: isFast ? 35 : 80,
      });
    }
    if (ev.focus_gained) {
      arcaneAudio.play('focus_gain', { volume: 0.74, delayMs: isFast ? 120 : 270 });
    }
    return;
  }

  if (ev.kind === 'phase_advance') {
    if (ev.to_phase === 'revelacao') {
      arcaneAudio.play('phase_revelacao', { volume: 0.88 });
    } else if (ev.to_phase === 'convergencia') {
      arcaneAudio.play('phase_convergencia', { volume: 0.90 });
    } else if (ev.to_phase === 'ascensao') {
      arcaneAudio.play('phase_ascensao', { volume: 0.92 });
    } else if (ev.to_phase === 'river' || ev.to_phase === 'destino') {
      arcaneAudio.play('phase_river', { volume: 0.92 });
    } else {
      arcaneAudio.play('phase_turn', { volume: 0.88 });
    }
    if (ev.was_predicted) {
      arcaneAudio.play('focus_gain', { volume: 0.65, delayMs: isFast ? 110 : 270 });
    }
    return;
  }

  if (ev.kind === 'sealed_reveal') {
    arcaneAudio.play('sealed_unseal', { volume: 0.92, pan: -0.06 });
    arcaneAudio.play('card_flip', { volume: 0.78, pan: -0.1, delayMs: isFast ? 65 : 140 });
    arcaneAudio.play('focus_gain', { volume: 0.58, delayMs: isFast ? 130 : 280 });
    return;
  }

  if (ev.kind === 'showdown') {
    arcaneAudio.duckAmbient(1400);
    arcaneAudio.play('showdown_reveal', { volume: 0.86 });
    arcaneAudio.play('card_flip', {
      volume: 0.80,
      pan: -0.15,
      delayMs: isFast ? 75 : 170,
    });
    arcaneAudio.play('card_flip', {
      volume: 0.80,
      pan: 0.15,
      delayMs: Math.max(isFast ? 140 : 280, beats.oppCardFlipStaggerMs),
    });
  }
}

/**
 * Legacy v0.5.1 playback compiler kept strictly intact for baseline video comparison.
 */
function compileLegacyV051Sequence(
  events: StepEventDTO[],
  initialPreSnapshot: StepSnapshotDTO | null,
  speed: AnimationSpeed,
  willReturnPriorityToPlayer: boolean,
  preset: PacingPreset,
  initialLogSeq: number,
): PlaybackBeat[] {
  const beatsCfg = getBeatsForSpeed(speed, preset);
  const out: PlaybackBeat[] = [];
  const pushBeat = (partial: Omit<PlaybackBeat, 'beatIndex'>) => {
    out.push({ ...partial, beatIndex: out.length });
  };

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const prevEv = i > 0 ? events[i - 1] : undefined;
    const nextEv = i + 1 < events.length ? events[i + 1] : undefined;
    const preSnapshot = prevEv?.snapshot ?? initialPreSnapshot ?? ev.snapshot ?? null;
    const preLogSeq = prevEv ? prevEv.log_seq : initialLogSeq;
    const isOpp = ev.actor_is_me === false;

    const isSameSpellFollowup =
      prevEv?.kind === 'power_started' &&
      ev.kind === 'power_resolved' &&
      prevEv.actor_is_me === ev.actor_is_me &&
      prevEv.power_id === ev.power_id;

    if (
      preset.useSegmentedBeats &&
      prevEv &&
      prevEv.actor_is_me === false &&
      isOpp &&
      !isSameSpellFollowup &&
      beatsCfg.consecutiveOppGapMs > 0
    ) {
      pushBeat({
        eventIndex: i,
        event: prevEv,
        phase: 'breath',
        durationMs: beatsCfg.consecutiveOppGapMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: false,
        cumulativeMode: true,
        playAudio: false,
      });
    }

    if (
      preset.useSegmentedBeats &&
      ev.kind === 'phase_advance' &&
      prevEv &&
      (prevEv.kind === 'power_resolved' || prevEv.kind === 'reaction_blocked') &&
      beatsCfg.prePhaseClearingGapMs > 0
    ) {
      pushBeat({
        eventIndex: i,
        event: prevEv,
        phase: 'breath',
        durationMs: beatsCfg.prePhaseClearingGapMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: false,
        cumulativeMode: true,
        playAudio: false,
      });
    }

    if (
      preset.useSegmentedBeats &&
      ev.kind === 'showdown' &&
      prevEv &&
      (prevEv.actor_is_me === false || prevEv.kind === 'power_resolved' || prevEv.kind === 'reaction_blocked') &&
      beatsCfg.preShowdownAfterOppActionMs > 0
    ) {
      pushBeat({
        eventIndex: i,
        event: prevEv,
        phase: 'breath',
        durationMs: beatsCfg.preShowdownAfterOppActionMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: false,
        cumulativeMode: true,
        playAudio: false,
      });
    }

    const shouldAddOppIntent =
      preset.useSegmentedBeats &&
      isOpp &&
      !isSameSpellFollowup &&
      ev.kind !== 'showdown' &&
      ev.kind !== 'reaction_passed' &&
      ev.kind !== 'pass' &&
      beatsCfg.oppTurnEntryIntentMs > 0;

    if (shouldAddOppIntent) {
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'opp_intent',
        durationMs: beatsCfg.oppTurnEntryIntentMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: false,
        cumulativeMode: i > 0,
        playAudio: false,
      });
    }

    if (
      preset.useSegmentedBeats &&
      ev.kind === 'power_resolved' &&
      isOpp &&
      beatsCfg.oppPowerTravelMs > 0
    ) {
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_launch',
        durationMs: beatsCfg.oppPowerTravelMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: true,
        cumulativeMode: i > 0,
        playAudio: true,
        preserveBeam: false,
      });
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_impact',
        durationMs: beatsCfg.oppPowerImpactSettleMs,
        snapshot: ev.snapshot,
        logSeq: ev.log_seq,
        applyVisuals: true,
        cumulativeMode: true,
        playAudio: false,
        preserveBeam: true,
      });
      continue;
    }

    if (
      preset.useSegmentedBeats &&
      ev.kind === 'reaction_blocked' &&
      beatsCfg.reactionBlockedTravelMs > 0
    ) {
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_launch',
        durationMs: beatsCfg.reactionBlockedTravelMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: true,
        cumulativeMode: i > 0,
        playAudio: true,
        preserveBeam: false,
      });
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_impact',
        durationMs: beatsCfg.reactionBlockedSettleMs,
        snapshot: ev.snapshot,
        logSeq: ev.log_seq,
        applyVisuals: true,
        cumulativeMode: true,
        playAudio: false,
        preserveBeam: true,
      });
      continue;
    }

    let durationMs = beatsCfg.playerConcentrateMs;
    if (ev.kind === 'hand_start') {
      durationMs = nextEv?.actor_is_me === false ? beatsCfg.handStartOppOpensMs : beatsCfg.handStartPlayerOpensMs;
    } else if (ev.kind === 'pass') {
      if (isOpp) {
        durationMs = beatsCfg.oppPassMs;
      } else if (nextEv?.kind === 'phase_advance') {
        durationMs = beatsCfg.playerPassToPhaseMs;
      } else if (nextEv?.kind === 'showdown') {
        durationMs = beatsCfg.playerPassToShowdownMs;
      } else if (nextEv) {
        durationMs = beatsCfg.playerPassToOppMs;
      } else {
        durationMs = beatsCfg.playerPassAloneMs;
      }
    } else if (ev.kind === 'concentrate') {
      durationMs = isOpp ? beatsCfg.oppConcentrateResolveMs : beatsCfg.playerConcentrateMs;
    } else if (ev.kind === 'power_announced') {
      durationMs = isOpp ? beatsCfg.oppPowerAnnouncedMs : beatsCfg.playerPowerAnnouncedMs;
    } else if (ev.kind === 'power_started') {
      durationMs = isOpp ? beatsCfg.oppPowerStartedMs : beatsCfg.playerPowerStartedMs;
    } else if (ev.kind === 'reaction_passed') {
      durationMs = beatsCfg.reactionPassedMs;
    } else if (ev.kind === 'reaction_blocked') {
      durationMs = beatsCfg.reactionBlockedSettleMs;
    } else if (ev.kind === 'power_resolved') {
      durationMs = isOpp ? beatsCfg.oppPowerImpactSettleMs : beatsCfg.playerPowerResolvedMs;
    } else if (ev.kind === 'phase_advance') {
      durationMs = nextEv?.actor_is_me === false ? beatsCfg.phaseAdvanceBeforeOppMs : beatsCfg.phaseAdvanceMs;
    } else if (ev.kind === 'showdown') {
      durationMs = beatsCfg.showdownTableRevealMs;
    }

    const keepBeamFromPrev =
      ev.kind === 'reaction_passed' ||
      (ev.kind === 'power_resolved' && prevEv?.kind === 'reaction_passed');

    pushBeat({
      eventIndex: i,
      event: ev,
      phase: 'event',
      durationMs,
      snapshot: ev.snapshot,
      logSeq: ev.log_seq,
      applyVisuals: true,
      cumulativeMode: i > 0,
      playAudio: true,
      preserveBeam: keepBeamFromPrev && ev.kind === 'reaction_passed',
      beamMode: ev.kind === 'power_announced' ? 'aim' : 'cast',
    });
  }

  const lastEv = events[events.length - 1];
  if (
    preset.useSegmentedBeats &&
    willReturnPriorityToPlayer &&
    lastEv &&
    lastEv.kind !== 'showdown' &&
    lastEv.kind !== 'hand_start' &&
    lastEv.actor_is_me === false &&
    beatsCfg.handoffToPlayerPauseMs > 0
  ) {
    pushBeat({
      eventIndex: events.length - 1,
      event: lastEv,
      phase: 'handoff_pause',
      durationMs: beatsCfg.handoffToPlayerPauseMs,
      snapshot: lastEv.snapshot,
      logSeq: lastEv.log_seq,
      applyVisuals: false,
      cumulativeMode: true,
      playAudio: false,
    });
  }

  return out;
}

/**
 * v0.5.3 Cognitive UX & Reading-Time Budget Playback Compiler:
 *
 * Drives EVERY textual beat from the centralized `computeReadingBudget()` model:
 *   - Enter settling overhead is added ON TOP of the target steady legible reading duration.
 *   - Exit dissipation (`action_close`) runs AFTER the legible window finishes so fades never steal reading time.
 *   - Consecutive actions by the same opponent use a calm, non-verbal crest/horizon boundary
 *     (`opp_chain_step`) instead of flashing unreadable sub-fixation text.
 *   - Decouples physical animation kinematics (deal/flip/beam travel) from text reading durations.
 */
export function compilePlaybackSequence(
  t: Translate,
  viewerId: number,
  events: StepEventDTO[],
  initialPreSnapshot: StepSnapshotDTO | null,
  speed: AnimationSpeed,
  willReturnPriorityToPlayer: boolean,
  preset: PacingPreset = resolveActivePacingPreset(),
  initialLogSeq = -1,
  willOpenReactionWindow = false,
  transitionDir: TransitionDirectionProfile = resolveActiveTransitionDirection(),
  powersMap: Record<string, PowerCatalogItem> = {},
  enemyName = 'Adversário',
  readingProfile: CognitiveReadingProfile = resolveActiveReadingProfile(),
): PlaybackBeat[] {
  if (speed === 'reduced' || events.length === 0) return [];

  if (!transitionDir.useTransitionPipeline) {
    return compileLegacyV051Sequence(
      events,
      initialPreSnapshot,
      speed,
      willReturnPriorityToPlayer,
      preset,
      initialLogSeq,
    );
  }

  const activeReading = speed === 'fast' ? FAST_READING_PROFILE : readingProfile;
  const beatsCfg = speed === 'fast' ? transitionDir.beatsFast : transitionDir.beatsNormal;
  const out: PlaybackBeat[] = [];
  const pushBeat = (partial: Omit<PlaybackBeat, 'beatIndex'>) => {
    out.push({ ...partial, beatIndex: out.length });
  };

  let oppActionsInCurrentTurn = 0;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const prevEv = i > 0 ? events[i - 1] : undefined;
    const preSnapshot = prevEv?.snapshot ?? initialPreSnapshot ?? ev.snapshot ?? null;
    const preLogSeq = prevEv ? prevEv.log_seq : initialLogSeq;
    const isOpp = ev.actor_is_me === false;

    const isSameSpellFollowup =
      prevEv?.kind === 'power_started' &&
      ev.kind === 'power_resolved' &&
      prevEv.actor_is_me === ev.actor_is_me &&
      prevEv.power_id === ev.power_id;

    const isReactionResolutionFollowup =
      (ev.kind === 'reaction_passed' || ev.kind === 'reaction_blocked') &&
      prevEv?.kind === 'power_announced';

    const isSpellAfterReactionPass =
      ev.kind === 'power_resolved' && prevEv?.kind === 'reaction_passed';

    const isNewMacroBoundary =
      ev.kind === 'phase_advance' || ev.kind === 'showdown' || ev.kind === 'sealed_reveal';

    const oppContinuingSameTurn =
      isOpp &&
      prevEv !== undefined &&
      prevEv.actor_is_me === false &&
      !isNewMacroBoundary &&
      prevEv.kind !== 'phase_advance' &&
      prevEv.kind !== 'sealed_reveal' &&
      prevEv.kind !== 'hand_start' &&
      prevEv.kind !== 'showdown' &&
      ev.kind !== 'showdown';

    if (!isOpp || isNewMacroBoundary) {
      oppActionsInCurrentTurn = 0;
    }

    // 1. Visual Action Closure & Calm Neutral Rest BEFORE a new distinct action or macro phase boundary
    if (
      prevEv &&
      !isSameSpellFollowup &&
      !isReactionResolutionFollowup &&
      !isSpellAfterReactionPass
    ) {
      const prevWasTrivialPass = prevEv.kind === 'pass';
      const closeDuration = prevWasTrivialPass
        ? Math.round(activeReading.actionCloseMs * 0.78)
        : activeReading.actionCloseMs;

      if (closeDuration > 0) {
        pushBeat({
          eventIndex: i - 1,
          event: prevEv,
          phase: 'action_close',
          durationMs: closeDuration,
          snapshot: preSnapshot,
          logSeq: preLogSeq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
        });
      }

      const needsNeutralRest =
        activeReading.neutralRestMs > 0 &&
        (isNewMacroBoundary ||
          (!oppContinuingSameTurn &&
            !prevWasTrivialPass &&
            prevEv.kind !== 'hand_start' &&
            prevEv.kind !== 'phase_advance' &&
            prevEv.kind !== 'sealed_reveal'));

      if (needsNeutralRest) {
        pushBeat({
          eventIndex: i,
          event: prevEv,
          phase: 'neutral_rest',
          durationMs: isNewMacroBoundary
            ? activeReading.neutralRestMs
            : Math.round(activeReading.neutralRestMs * 0.82),
          snapshot: preSnapshot,
          logSeq: preLogSeq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
        });
      }
    }

    // 2. Genuine Priority Transfer to Opponent OR Calm Non-Verbal Consecutive Action Cadence
    if (
      isOpp &&
      !isSameSpellFollowup &&
      !isReactionResolutionFollowup &&
      !isSpellAfterReactionPass &&
      ev.kind !== 'showdown' &&
      ev.kind !== 'reaction_passed'
    ) {
      if (oppContinuingSameTurn) {
        // Same opponent executing a follow-up action (e.g., instant Presságio -> Concentrar/Silêncio):
        // Calm non-verbal pulse on rival crest & horizon rail — ZERO flashing sub-fixation text!
        oppActionsInCurrentTurn += 1;
        if (activeReading.consecutiveChainRestMs > 0) {
          pushBeat({
            eventIndex: i,
            event: ev,
            phase: 'opp_chain_step',
            durationMs: activeReading.consecutiveChainRestMs,
            snapshot: preSnapshot,
            logSeq: preLogSeq,
            applyVisuals: true,
            cumulativeMode: true,
            playAudio: false,
            chainActionIndex: oppActionsInCurrentTurn,
          });
        }
      } else {
        oppActionsInCurrentTurn = 1;
        const isOpeningPhase = prevEv?.kind === 'phase_advance' || prevEv?.kind === 'hand_start';
        const prioTitle = t('game.rivalTurn', { enemy: enemyName });
        const prioSub = isOpeningPhase ? t('game.opensPhase') : undefined;
        const prioBudget = computeReadingBudget(
          {
            text: prioTitle,
            secondaryText: prioSub,
            category: 'priority_transfer',
            complexity: 'low',
            familiarity: 'high',
            visualCompetition: 'low',
            gazeShift: 'short',
            hasPersistentFallback: true,
            enterUnreadableMs: 140,
          },
          activeReading,
          speed,
        );

        if (prioBudget.nominalBeatMs > 0) {
          pushBeat({
            eventIndex: i,
            event: ev,
            phase: 'turn_to_opp',
            durationMs: prioBudget.nominalBeatMs,
            snapshot: preSnapshot,
            logSeq: preLogSeq,
            applyVisuals: true,
            cumulativeMode: i > 0,
            playAudio: false,
            transitionSubtitle: prioSub,
            cognitiveMeta: {
              category: 'priority_transfer',
              headline: prioTitle,
              detail: prioSub,
              charCount: prioBudget.charCount,
              plannedLegibleMs: prioBudget.targetLegibleMs,
              enterOverheadMs: prioBudget.enterOverheadMs,
              effectiveCps: prioBudget.effectiveCps,
            },
          });
        }
      }
    }

    // 3. Macro Phase Transition (Flop/Despertar -> ... -> River/Destino): Establish Phase BEFORE Revealing Card (Zero Spoilers)
    if (ev.kind === 'phase_advance') {
      const targetPhase = (ev.to_phase || ev.phase) as Phase;
      const phaseTitle = phaseName(t, targetPhase).toUpperCase();
      const revealedCount = ev.revealed_cards?.length ?? (ev.revealed_card ? 1 : 0);
      const slotNum = ev.community_slot != null ? ev.community_slot + 1 : null;
      const phaseSub =
        revealedCount > 1
          ? t('game.cardsAdded', { count: revealedCount })
          : targetPhase === 'river' || targetPhase === 'destino'
          ? t('game.lastCard')
          : slotNum
          ? t('game.cardInSlot', { slot: slotNum })
          : t('game.newCard');
      const introBudget = computeReadingBudget(
        {
          text: phaseTitle,
          secondaryText: phaseSub,
          category: 'phase_ceremony',
          complexity: 'low',
          familiarity: 'medium',
          visualCompetition: 'medium',
          gazeShift: 'short',
          hasPersistentFallback: true,
          enterUnreadableMs: 150,
        },
        activeReading,
        speed,
      );

      const formattedReveal = formatStepEvent(ev, powersMap, enemyName, t, viewerId);
      // Card reveal competes with 3D card slide+flip (~320ms settling overhead before steady text reading)
      const revealBudget = computeReadingBudget(
        buildCognitiveSpecForEvent(ev, formattedReveal, {
          enterUnreadableMs: speed === 'fast' ? 120 : 320,
          visualCompetition: 'high',
        }),
        activeReading,
        speed,
      );

      if (introBudget.nominalBeatMs > 0) {
        pushBeat({
          eventIndex: i,
          event: ev,
          phase: 'phase_intro',
          durationMs: introBudget.nominalBeatMs,
          snapshot: preSnapshot,
          logSeq: preLogSeq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: true,
          transitionPhaseTarget: targetPhase,
          transitionSubtitle: phaseSub,
          cognitiveMeta: {
            category: 'phase_ceremony',
            headline: phaseTitle,
            detail: phaseSub,
            charCount: introBudget.charCount,
            plannedLegibleMs: introBudget.targetLegibleMs,
            enterOverheadMs: introBudget.enterOverheadMs,
            effectiveCps: introBudget.effectiveCps,
          },
        });
        pushBeat({
          eventIndex: i,
          event: ev,
          phase: 'phase_reveal',
          durationMs: revealBudget.nominalBeatMs,
          snapshot: ev.snapshot,
          logSeq: ev.log_seq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
          transitionPhaseTarget: targetPhase,
          cognitiveMeta: {
            category: 'card_reveal',
            headline: formattedReveal.title,
            detail: formattedReveal.detail,
            charCount: revealBudget.charCount,
            plannedLegibleMs: revealBudget.targetLegibleMs,
            enterOverheadMs: revealBudget.enterOverheadMs,
            effectiveCps: revealBudget.effectiveCps,
          },
        });
      } else {
        pushBeat({
          eventIndex: i,
          event: ev,
          phase: 'event',
          durationMs: revealBudget.nominalBeatMs,
          snapshot: ev.snapshot,
          logSeq: ev.log_seq,
          applyVisuals: true,
          cumulativeMode: i > 0,
          playAudio: true,
          transitionPhaseTarget: targetPhase,
          cognitiveMeta: {
            category: 'card_reveal',
            headline: formattedReveal.title,
            detail: formattedReveal.detail,
            charCount: revealBudget.charCount,
            plannedLegibleMs: revealBudget.targetLegibleMs,
            enterOverheadMs: revealBudget.enterOverheadMs,
            effectiveCps: revealBudget.effectiveCps,
          },
        });
      }
      continue;
    }

    // 4. Macro Showdown Ceremony: Establish Stage BEFORE Flipping Opponent Cards (Zero Verdict Spoiler)
    if (ev.kind === 'showdown') {
      const sdTitle = phaseName(t, 'showdown').toUpperCase();
      const sdSub = t('game.cardsRevealed');
      const sdIntroBudget = computeReadingBudget(
        {
          text: sdTitle,
          secondaryText: sdSub,
          category: 'phase_ceremony',
          complexity: 'low',
          familiarity: 'medium',
          visualCompetition: 'low',
          gazeShift: 'short',
          hasPersistentFallback: true,
          enterUnreadableMs: 160,
        },
        activeReading,
        speed,
      );

      if (sdIntroBudget.nominalBeatMs > 0) {
        pushBeat({
          eventIndex: i,
          event: ev,
          phase: 'showdown_intro',
          durationMs: sdIntroBudget.nominalBeatMs,
          snapshot: preSnapshot,
          logSeq: preLogSeq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
          transitionPhaseTarget: 'showdown',
          transitionSubtitle: sdSub,
          cognitiveMeta: {
            category: 'phase_ceremony',
            headline: sdTitle,
            detail: sdSub,
            charCount: sdIntroBudget.charCount,
            plannedLegibleMs: sdIntroBudget.targetLegibleMs,
            enterOverheadMs: sdIntroBudget.enterOverheadMs,
            effectiveCps: sdIntroBudget.effectiveCps,
          },
        });
      }

      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'showdown_reveal',
        durationMs: activeReading.showdownTableRevealMs,
        snapshot: ev.snapshot,
        logSeq: preLogSeq,
        applyVisuals: true,
        cumulativeMode: true,
        playAudio: true,
        transitionPhaseTarget: 'showdown',
      });
      continue;
    }

    // 5. Segmented Opponent Spell (Causal Vector Travel -> Full Steady Legible Impact Window)
    if (ev.kind === 'power_resolved' && isOpp && beatsCfg.oppPowerTravelMs > 0) {
      const formatted = formatStepEvent(ev, powersMap, enemyName, t, viewerId);
      // Headline enters during spell_launch beam travel; impact beat delivers full steady legible exposure!
      const impactBudget = computeReadingBudget(
        buildCognitiveSpecForEvent(ev, formatted, {
          enterUnreadableMs: formatted.detail ? 100 : 0,
        }),
        activeReading,
        speed,
      );

      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_launch',
        durationMs: beatsCfg.oppPowerTravelMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: true,
        cumulativeMode: i > 0,
        playAudio: true,
        preserveBeam: false,
      });
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_impact',
        durationMs: impactBudget.nominalBeatMs,
        snapshot: ev.snapshot,
        logSeq: ev.log_seq,
        applyVisuals: true,
        cumulativeMode: true,
        playAudio: false,
        preserveBeam: true,
        cognitiveMeta: {
          category: impactBudget.category,
          headline: formatted.title,
          detail: formatted.detail,
          charCount: impactBudget.charCount,
          plannedLegibleMs: impactBudget.targetLegibleMs,
          enterOverheadMs: impactBudget.enterOverheadMs,
          effectiveCps: impactBudget.effectiveCps,
        },
      });
      continue;
    }

    // 6. Segmented Defensive Reaction Block (Intercept Travel -> Full Steady Legible Barrier Settle)
    if (ev.kind === 'reaction_blocked' && beatsCfg.reactionBlockedTravelMs > 0) {
      const formatted = formatStepEvent(ev, powersMap, enemyName, t, viewerId);
      const blockBudget = computeReadingBudget(
        buildCognitiveSpecForEvent(ev, formatted, { enterUnreadableMs: 80 }),
        activeReading,
        speed,
      );

      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_launch',
        durationMs: beatsCfg.reactionBlockedTravelMs,
        snapshot: preSnapshot,
        logSeq: preLogSeq,
        applyVisuals: true,
        cumulativeMode: i > 0,
        playAudio: true,
        preserveBeam: false,
      });
      pushBeat({
        eventIndex: i,
        event: ev,
        phase: 'spell_impact',
        durationMs: blockBudget.nominalBeatMs,
        snapshot: ev.snapshot,
        logSeq: ev.log_seq,
        applyVisuals: true,
        cumulativeMode: true,
        playAudio: false,
        preserveBeam: true,
        cognitiveMeta: {
          category: blockBudget.category,
          headline: formatted.title,
          detail: formatted.detail,
          charCount: blockBudget.charCount,
          plannedLegibleMs: blockBudget.targetLegibleMs,
          enterOverheadMs: blockBudget.enterOverheadMs,
          effectiveCps: blockBudget.effectiveCps,
        },
      });
      continue;
    }

    // 7. Standard Event Beat (Hand Start, Pass/Concentrate, Power Announced/Started, Player Spell)
    const formatted = formatStepEvent(ev, powersMap, enemyName, t, viewerId);
    const enterMs =
      ev.kind === 'hand_start'
        ? speed === 'fast'
          ? 120
          : 280
        : ev.kind === 'sealed_reveal'
        ? speed === 'fast'
          ? 135
          : 360
        : speed === 'fast'
        ? 75
        : 170;

    // Player self-pass followed immediately by opponent or phase transition stays nimble
    const isSwiftSelfPass = ev.kind === 'pass' && ev.actor_is_me === true;
    const budget = computeReadingBudget(
      buildCognitiveSpecForEvent(ev, formatted, {
        enterUnreadableMs: enterMs,
        visualCompetition: ev.kind === 'hand_start' ? 'high' : undefined,
      }),
      activeReading,
      speed,
    );
    const durationMs = isSwiftSelfPass
      ? Math.max(speed === 'fast' ? 140 : 520, Math.round(budget.nominalBeatMs * 0.62))
      : budget.nominalBeatMs;

    const keepBeamFromPrev =
      ev.kind === 'reaction_passed' ||
      (ev.kind === 'power_resolved' && prevEv?.kind === 'reaction_passed');

    pushBeat({
      eventIndex: i,
      event: ev,
      phase: 'event',
      durationMs,
      snapshot: ev.snapshot,
      logSeq: ev.log_seq,
      applyVisuals: true,
      cumulativeMode: i > 0,
      playAudio: true,
      preserveBeam: keepBeamFromPrev && ev.kind === 'reaction_passed',
      beamMode: ev.kind === 'power_announced' ? 'aim' : 'cast',
      cognitiveMeta: {
        category: budget.category,
        headline: formatted.title,
        detail: formatted.detail,
        charCount: budget.charCount,
        plannedLegibleMs: Math.max(0, durationMs - budget.enterOverheadMs),
        enterOverheadMs: budget.enterOverheadMs,
        effectiveCps:
          budget.charCount > 0 && durationMs > budget.enterOverheadMs
            ? Number(((budget.charCount * 1000) / (durationMs - budget.enterOverheadMs)).toFixed(2))
            : budget.effectiveCps,
      },
    });
  }

  // 8. Final Boundary: Close Last Action & Hand Priority Cleanly to Player (or Open Reaction Window)
  const lastEv = events[events.length - 1];
  if (lastEv && lastEv.kind !== 'showdown') {
    const playerRetainedInstantPriority =
      lastEv.actor_is_me === true && lastEv.consumes_phase_action === false;
    const playerSubDecisionPending =
      lastEv.actor_is_me === true && lastEv.kind === 'power_started';

    if (willOpenReactionWindow) {
      const reactBudget = computeReadingBudget(
        {
          text: t('game.defend'),
          category: 'priority_transfer',
          complexity: 'low',
          familiarity: 'medium',
          visualCompetition: 'low',
          gazeShift: 'short',
          hasPersistentFallback: true,
          enterUnreadableMs: 120,
        },
        activeReading,
        speed,
      );
      if (reactBudget.nominalBeatMs > 0) {
        pushBeat({
          eventIndex: events.length - 1,
          event: lastEv,
          phase: 'reaction_cue',
          durationMs: Math.round(reactBudget.nominalBeatMs * 0.72),
          snapshot: lastEv.snapshot,
          logSeq: lastEv.log_seq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
          preserveBeam: true,
          cognitiveMeta: {
            category: 'priority_transfer',
            headline: t('game.defend'),
            charCount: reactBudget.charCount,
            plannedLegibleMs: Math.round(reactBudget.targetLegibleMs * 0.72),
            enterOverheadMs: reactBudget.enterOverheadMs,
            effectiveCps: reactBudget.effectiveCps,
          },
        });
      }
    } else if (
      willReturnPriorityToPlayer &&
      !playerRetainedInstantPriority &&
      !playerSubDecisionPending &&
      (lastEv.actor_is_me === false ||
        lastEv.kind === 'phase_advance' ||
        lastEv.kind === 'sealed_reveal' ||
        lastEv.kind === 'hand_start')
    ) {
      if (activeReading.actionCloseMs > 0 && lastEv.kind !== 'hand_start') {
        pushBeat({
          eventIndex: events.length - 1,
          event: lastEv,
          phase: 'action_close',
          durationMs: activeReading.actionCloseMs,
          snapshot: lastEv.snapshot,
          logSeq: lastEv.log_seq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
        });
      }

      const isPhaseOpener =
        lastEv.kind === 'phase_advance' ||
        lastEv.kind === 'sealed_reveal' ||
        lastEv.kind === 'hand_start';
      const meTitle = t('game.yourTurn');
      const meSub = isPhaseOpener ? t('game.myOpener') : undefined;
      const meBudget = computeReadingBudget(
        {
          text: meTitle,
          secondaryText: meSub,
          category: 'priority_transfer',
          complexity: 'low',
          familiarity: 'high',
          visualCompetition: 'low',
          gazeShift: 'short',
          hasPersistentFallback: true,
          enterUnreadableMs: 130,
        },
        activeReading,
        speed,
      );

      if (meBudget.nominalBeatMs > 0) {
        pushBeat({
          eventIndex: events.length - 1,
          event: lastEv,
          phase: 'turn_to_me',
          durationMs: meBudget.nominalBeatMs,
          snapshot: lastEv.snapshot,
          logSeq: lastEv.log_seq,
          applyVisuals: true,
          cumulativeMode: true,
          playAudio: false,
          transitionSubtitle: meSub,
          cognitiveMeta: {
            category: 'priority_transfer',
            headline: meTitle,
            detail: meSub,
            charCount: meBudget.charCount,
            plannedLegibleMs: meBudget.targetLegibleMs,
            enterOverheadMs: meBudget.enterOverheadMs,
            effectiveCps: meBudget.effectiveCps,
          },
        });
      }
    }
  }

  return out;
}
