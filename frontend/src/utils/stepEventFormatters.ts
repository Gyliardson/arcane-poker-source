import type { Translate } from '../i18n';
import { formatChronicleMessage, handName, phaseName } from '../i18n/gameText';
import {
  computeReadingBudget,
  resolveActiveReadingProfile,
  type AnimationSpeed,
  type CognitiveMessageSpec,
  type CognitiveReadingProfile,
  type MessageCategory,
} from '../config/cognitiveTiming';
import type { HandEvalDTO, PowerCatalogItem, StepEventDTO } from '../types/game';

export interface EventPillState {
  title: string;
  detail?: string;
  actorSide: 'player' | 'opponent' | 'table';
  category: string;
  cognitiveCategory?: MessageCategory;
  powerId?: string | null;
  sourcePowerId?: string | null;
  isBlocked?: boolean;
  isTrivial?: boolean;
  exiting?: boolean;
  key: number;
}

export const PHASE_LIST = ['flop', 'turn', 'river'] as const;
export const SUIT_NAMES = { C: 'paus', D: 'ouros', H: 'copas', S: 'espadas' } as const;

export const PHASE_NAMES: Record<string, string> = {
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

const RANK_SHORT: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export function formatHandEvalDisplay(ev: HandEvalDTO, t: Translate): string {
  const name = handName(t, ev);
  const tb = ev.tiebreakers || [];
  const top = tb[0] ? RANK_SHORT[tb[0]] : '';
  const second = tb[1] ? RANK_SHORT[tb[1]] : '';
  if (ev.category === 0 && top) return `${name} (${top})`;
  if (ev.category === 1 && top) return `${name} (${top})`;
  if (ev.category === 2 && top && second) return `${name} (${top}, ${second})`;
  if (ev.category === 3 && top) return `${name} (${top})`;
  if (ev.category === 4 && tb[0]) return tb[0] === 5 ? `${name} (A-5)` : t('game.handHigh', { name, top });
  if (ev.category === 5 && top) return `${name} (${top})`;
  if (ev.category === 6 && top && second) return `${name} (${top}/${second})`;
  if (ev.category === 7 && top) return `${name} (${top})`;
  if (ev.category === 8 && tb[0]) return tb[0] === 5 ? `${name} (A-5)` : t('game.handHigh', { name, top });
  return name;
}

export function describeTargetLocation(ev: StepEventDTO, enemyName: string, t: Translate): string {
  const idx = ev.target_slot != null ? `#${ev.target_slot + 1}` : '';
  if (ev.target_zone === 'my_hand') return t('game.targetMine', { idx });
  if (ev.target_zone === 'opp_hand') return t('game.targetRival', { idx, enemy: enemyName });
  if (ev.target_zone === 'board') return t('game.targetBoard', { idx });
  if (ev.target_zone === 'deck') return t('game.targetDeck');
  if (ev.target_zone === 'opp_hero') return enemyName;
  if (ev.target_zone === 'my_hero') return t('game.targetYou');
  return t('game.targetTable');
}

export interface FormattedStepEvent {
  title: string;
  detail?: string;
  actorSide: 'player' | 'opponent' | 'table';
  category: string;
  cognitiveCategory: MessageCategory;
  powerId?: string | null;
  sourcePowerId?: string | null;
  isBlocked?: boolean;
}

/**
 * Formats StepEventDTO into concise, natural Portuguese sentences with zero redundant
 * multi-region repetition (v0.5.3 Cognitive UX Information Architecture).
 *
 * Mechanical details already shown spatially (target beam, card badges, HUD Arcana/Focus,
 * Priority Horizon Rail) are intentionally omitted from the primary callout while remaining
 * permanently accessible in the Chronicle, HUD, cards, and Codex.
 */
export function formatStepEvent(
  ev: StepEventDTO,
  powersMap: Record<string, PowerCatalogItem>,
  enemyName: string,
  t: Translate,
  viewerId: number,
): FormattedStepEvent {
  const actorSide: 'player' | 'opponent' | 'table' =
    ev.actor_is_me === true ? 'player' : ev.actor_is_me === false ? 'opponent' : 'table';
  const actorName = ev.actor_is_me === true ? t('game.you') : ev.actor_is_me === false ? enemyName : '';
  const mine = ev.actor_is_me ? 'yes' : 'no';
  const displayPower = (id: string) => t('content.power.' + id + '.name', {}, powersMap[id]?.name ?? id);
  const effPid = ev.effective_power_id || ev.power_id;
  const srcName = ev.power_id ? displayPower(ev.power_id) : '';
  const effName = effPid ? displayPower(effPid) : srcName;
  const isMirrorCopy = ev.power_id === 'espelho' && Boolean(effPid && effPid !== 'espelho');
  const spellCat = effPid && powersMap[effPid] ? powersMap[effPid].category : 'phase';

  if (ev.kind === 'hand_start') {
    const opener = ev.first_actor_is_me ? t('game.myOpener') : t('game.rivalOpener', { enemy: enemyName });
    return {
      title: t('game.handOpening', { number: ev.hand_number + 1, phase: phaseName(t, ev.phase) }),
      detail: opener,
      actorSide: 'table',
      category: 'phase',
      cognitiveCategory: 'phase_ceremony',
    };
  }

  if (ev.kind === 'pass') {
    return {
      title: t('game.pass', { actor: actorName, mine }),
      detail: ev.expired_silence ? t('game.silenceEnded') : undefined,
      actorSide,
      category: 'phase',
      cognitiveCategory: 'trivial_action',
    };
  }

  if (ev.kind === 'concentrate') {
    const gain = (ev.arcana_after ?? 0) - (ev.arcana_before ?? 0);
    const extra = [gain > 0 ? t('game.arcanaGain', { gain }) : '', ev.expired_silence ? t('game.silenceEnded') : ''].filter(Boolean).join(' · ');
    return {
      title: t('game.concentrate', { actor: actorName, mine }),
      detail: extra,
      actorSide,
      category: 'information',
      cognitiveCategory: 'trivial_action',
    };
  }

  if (ev.kind === 'pact_recovery') {
    const gained = (ev.arcana_after ?? 0) - (ev.arcana_before ?? 0);
    return {
      title: t('game.pactRecovery', { actor: actorName, gain: gained, mine }), actorSide,
      category: 'manipulation', cognitiveCategory: 'spell_cast', powerId: 'pacto_arcano',
    };
  }

  if (ev.kind === 'guardian_ability' && ev.log_message) {
    return { title: formatChronicleMessage(t, ev, powersMap, enemyName, viewerId), actorSide, category: 'information', cognitiveCategory: 'spell_cast' };
  }

  if (ev.kind === 'transmutation_scry_resolved') {
    const title = ev.actor_is_me
      ? ev.scry_kept_top ? t('game.keptTop') : t('game.sentBottom')
      : t('game.rivalScry', { actor: actorName });
    return { title, actorSide, category: 'information', cognitiveCategory: 'strategic_detail' };
  }

  if (ev.kind === 'power_announced') {
    const spellPhrase = isMirrorCopy ? t('game.powerViaMirror', { power: effName }) : srcName;
    return {
      title: t('game.aim', { actor: actorName, power: spellPhrase, mine }),
      detail: ev.requested_suit ? t('game.suitTarget', { target: describeTargetLocation(ev, enemyName, t), suit: t('game.suit.' + ev.requested_suit) }) :
        t('game.target', { target: describeTargetLocation(ev, enemyName, t) }),
      actorSide,
      category: spellCat,
      cognitiveCategory: 'strategic_detail',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'power_started') {
    return {
      title: t('game.started', { actor: actorName, power: srcName, mine }),
      detail: ev.actor_is_me ? t('game.chooseBelow') : t('game.rivalChoosing'),
      actorSide,
      category: spellCat,
      cognitiveCategory: 'spell_cast',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'reaction_passed') {
    return {
      title: t('game.reactionPassed', { actor: actorName, mine }),
      detail: t('game.reactionResumes', { power: effName }),
      actorSide,
      category: 'protection',
      cognitiveCategory: 'trivial_action',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'reaction_blocked') {
    const blockedName = ev.blocked_effective_power_id
      ? displayPower(ev.blocked_effective_power_id)
      : t('game.unknownPower');
    return {
      title: t('game.reactionBlocked', { actor: actorName, blocked: blockedName, power: srcName, mine }),
      actorSide,
      category: 'protection',
      cognitiveCategory: 'strategic_detail',
      powerId: effPid,
      sourcePowerId: ev.power_id,
      isBlocked: true,
    };
  }

  if (ev.kind === 'power_resolved') {
    const title = effPid === 'transposicao_arcana' && !ev.new_card ? t('game.transposeFailed') : ev.removed_power_id
      ? t('game.dispelled', { actor: actorName, power: displayPower(ev.removed_power_id), mine })
      : effPid === 'investida_arcana'
      ? ev.target_slot == null ? t('game.rushKeep', { actor: actorName, mine }) : t('game.rushSwap', { actor: actorName, mine })
      : isMirrorCopy ? t('game.mirrorCopy', { actor: actorName, power: effName, mine }) : t('game.cast', { actor: actorName, power: srcName, mine });

    const details: string[] = [];
    let cognitiveCategory: MessageCategory = 'spell_cast';

    // Show ONLY unguessable, non-redundant strategic outcomes in the secondary line
    if (ev.old_card && ev.new_card) {
      details.push(`${ev.old_card.label} → ${ev.new_card.label}`);
      if (effPid === 'desorientar' || effPid === 'reescrever_destino') {
        cognitiveCategory = 'strategic_detail';
      }
    } else if (effPid === 'olho_arcano') {
      cognitiveCategory = 'strategic_detail';
      const seenCard = ev.revealed_card || ev.new_card;
      if (ev.actor_is_me && seenCard) {
        details.push(t('game.cardSeen', { card: seenCard.label }));
      } else if (ev.actor_is_me === false && ev.target_slot != null) {
        details.push(t('game.yourCardSeen', { slot: ev.target_slot + 1 }));
      }
    } else if (effPid === 'silencio') {
      cognitiveCategory = 'strategic_detail';
      details.push(ev.actor_is_me ? t('game.rivalSilenced', { enemy: enemyName }) : t('game.youSilenced'));
    } else if (effPid === 'oraculo') {
      if (ev.invalidated_prediction) {
        cognitiveCategory = 'strategic_detail';
        details.push(t('game.deckPredictionLost'));
      } else if (ev.actor_is_me && ev.oracle_order_kept !== null) {
        details.push(ev.oracle_order_kept ? t('game.topSame') : t('game.topChanged'));
      }
    } else if (effPid === 'eco_do_passado' && ev.actor_is_me === false) {
      details.push(t('game.discardRecovered'));
    }

    if (ev.invalidated_prediction && effPid !== 'oraculo') {
      cognitiveCategory = 'strategic_detail';
      details.push(t('game.predictionLost'));
    }

    return {
      title,
      detail: details.length > 0 ? details.join(' · ') : undefined,
      actorSide,
      category: spellCat,
      cognitiveCategory,
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'phase_advance') {
    const toLabel = ev.to_phase ? phaseName(t, ev.to_phase) : '';
    const multi = ev.revealed_cards && ev.revealed_cards.length > 1
      ? ev.revealed_cards.map((c) => c.label).join(' · ')
      : ev.revealed_card?.label;
    const title = multi ? `${toLabel}: ${multi}` : toLabel;
    const detail = ev.was_predicted ? t('game.predictedCard') : undefined;
    return {
      title,
      detail,
      actorSide: 'table',
      category: 'phase',
      cognitiveCategory: 'card_reveal',
    };
  }

  if (ev.kind === 'sealed_reveal') {
    const label = ev.revealed_card?.label;
    return {
      title: label ? t('game.sealedCardRevealed', { card: label }) : t('game.sealedCardsOpened'),
      detail: label ? t('game.sealedAvailable') : t('game.sealedPrivate'),
      actorSide: label ? 'player' : 'table',
      category: 'phase',
      cognitiveCategory: 'card_reveal',
    };
  }

  if (ev.kind === 'showdown') {
    return {
      title: 'Showdown',
      detail: t('game.cardsRevealed'),
      actorSide: 'table',
      category: 'phase',
      cognitiveCategory: 'phase_ceremony',
    };
  }

  return {
    title: formatChronicleMessage(t, ev, powersMap, enemyName, viewerId),
    actorSide,
    category: 'phase',
    cognitiveCategory: 'spell_cast',
    powerId: effPid,
    sourcePowerId: ev.power_id,
  };
}

/**
 * Builds the structured CognitiveMessageSpec for a formatted StepEventDTO so every event's
 * exposure duration flows through the single centralized cognitive reading-time budget.
 */
export function buildCognitiveSpecForEvent(
  ev: StepEventDTO,
  formatted: FormattedStepEvent,
  options?: { enterUnreadableMs?: number; visualCompetition?: 'low' | 'medium' | 'high' },
): CognitiveMessageSpec {
  const isOpponent = ev.actor_is_me === false;
  const isSelf = ev.actor_is_me === true;

  const isTrivial = ev.kind === 'pass' || ev.kind === 'concentrate' || ev.kind === 'reaction_passed';
  const hasDetail = Boolean(formatted.detail);

  const complexity =
    formatted.cognitiveCategory === 'strategic_detail' || hasDetail
      ? formatted.cognitiveCategory === 'strategic_detail'
        ? 'high'
        : 'medium'
      : isTrivial
      ? 'low'
      : 'medium';

  const familiarity = isTrivial
    ? 'high'
    : formatted.cognitiveCategory === 'strategic_detail'
    ? 'low'
    : 'medium';

  const visualCompetition =
    options?.visualCompetition ??
    (ev.kind === 'phase_advance' || ev.kind === 'hand_start' || ev.kind === 'sealed_reveal'
      ? 'high'
      : ev.kind === 'power_resolved' || ev.kind === 'reaction_blocked'
      ? 'medium'
      : 'low');

  const gazeShift =
    ev.kind === 'phase_advance' || ev.kind === 'hand_start' || ev.kind === 'showdown' || ev.kind === 'sealed_reveal'
      ? 'short'
      : isOpponent
      ? 'far'
      : 'short';

  return {
    text: formatted.title,
    secondaryText: formatted.detail,
    category: formatted.cognitiveCategory,
    complexity,
    familiarity,
    visualCompetition,
    gazeShift,
    hasPersistentFallback: true,
    initiatedByPlayer: isSelf,
    enterUnreadableMs: options?.enterUnreadableMs ?? 160,
  };
}

/**
 * Computes standalone reading dwell for single-event responses (e.g., hand_start or single player action)
 * using the centralized cognitive reading-time engine.
 */
export function getStepDwellMs(
  t: Translate,
  viewerId: number,
  ev: StepEventDTO,
  _nextEv: StepEventDTO | undefined,
  speed: AnimationSpeed,
  powersMap: Record<string, PowerCatalogItem> = {},
  enemyName = 'Adversário',
  profile: CognitiveReadingProfile = resolveActiveReadingProfile(),
): number {
  if (speed === 'reduced') return 0;
  const formatted = formatStepEvent(ev, powersMap, enemyName, t, viewerId);
  const spec = buildCognitiveSpecForEvent(ev, formatted);
  return computeReadingBudget(spec, profile, speed).nominalBeatMs;
}
