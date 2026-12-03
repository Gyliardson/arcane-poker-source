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

export interface CausalSummaryItem {
  seq: number;
  text: string;
  category: string;
  powerId?: string | null;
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

export function formatHandEvalDisplay(ev: HandEvalDTO): string {
  const tb = ev.tiebreakers || [];
  const top = tb[0] ? RANK_SHORT[tb[0]] : '';
  const second = tb[1] ? RANK_SHORT[tb[1]] : '';
  if (ev.category === 0 && top) return `${ev.name} (${top})`;
  if (ev.category === 1 && top) return `${ev.name} (${top})`;
  if (ev.category === 2 && top && second) return `${ev.name} (${top}, ${second})`;
  if (ev.category === 3 && top) return `${ev.name} (${top})`;
  if (ev.category === 4 && tb[0]) return tb[0] === 5 ? `${ev.name} (A-5)` : `${ev.name} (até ${top})`;
  if (ev.category === 5 && top) return `${ev.name} (${top})`;
  if (ev.category === 6 && top && second) return `${ev.name} (${top}/${second})`;
  if (ev.category === 7 && top) return `${ev.name} (${top})`;
  if (ev.category === 8 && tb[0]) return tb[0] === 5 ? `${ev.name} (A-5)` : `${ev.name} (até ${top})`;
  return ev.name;
}

export function describeTargetLocation(ev: StepEventDTO, enemyName: string): string {
  const idx = ev.target_slot != null ? `#${ev.target_slot + 1}` : '';
  if (ev.target_zone === 'my_hand') return `sua carta ${idx}`.trim();
  if (ev.target_zone === 'opp_hand') return `carta ${idx} de ${enemyName}`.trim();
  if (ev.target_zone === 'board') return `carta ${idx} da mesa`.trim();
  if (ev.target_zone === 'deck') return 'o baralho';
  if (ev.target_zone === 'opp_hero') return enemyName;
  if (ev.target_zone === 'my_hero') return 'você';
  return 'a mesa';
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
): FormattedStepEvent {
  const actorSide: 'player' | 'opponent' | 'table' =
    ev.actor_is_me === true ? 'player' : ev.actor_is_me === false ? 'opponent' : 'table';
  const actorName = ev.actor_is_me === true ? 'Você' : ev.actor_is_me === false ? enemyName : '';
  const effPid = ev.effective_power_id || ev.power_id;
  const srcName = ev.power_id ? powersMap[ev.power_id]?.name || ev.power_id : '';
  const effName = effPid ? powersMap[effPid]?.name || effPid : srcName;
  const isMirrorCopy = ev.power_id === 'espelho' && Boolean(effPid && effPid !== 'espelho');
  const spellCat = effPid && powersMap[effPid] ? powersMap[effPid].category : 'phase';

  if (ev.kind === 'hand_start') {
    const opener = ev.first_actor_is_me ? 'Você começa' : `${enemyName} começa`;
    return {
      title: `Mão #${ev.hand_number + 1} · ${PHASE_NAMES[ev.phase] || ev.phase}`,
      detail: opener,
      actorSide: 'table',
      category: 'phase',
      cognitiveCategory: 'phase_ceremony',
    };
  }

  if (ev.kind === 'pass') {
    return {
      title: `${actorName} passou a vez.`,
      detail: ev.expired_silence ? 'Silêncio encerrado' : undefined,
      actorSide,
      category: 'phase',
      cognitiveCategory: 'trivial_action',
    };
  }

  if (ev.kind === 'concentrate') {
    const extra = ev.expired_silence ? '+1 Arcana · Silêncio encerrado' : '+1 Arcana';
    return {
      title: `${actorName} concentrou.`,
      detail: extra,
      actorSide,
      category: 'information',
      cognitiveCategory: 'trivial_action',
    };
  }

  if (ev.kind === 'pact_recovery') {
    const gained = (ev.arcana_after ?? 0) - (ev.arcana_before ?? 0);
    return {
      title: `${actorName} recuperou ${gained} Arcana com Pacto Arcano.`, actorSide,
      category: 'manipulation', cognitiveCategory: 'spell_cast', powerId: 'pacto_arcano',
    };
  }

  if (ev.kind === 'guardian_ability' && ev.log_message) {
    return { title: ev.log_message, actorSide, category: 'information', cognitiveCategory: 'spell_cast' };
  }

  if (ev.kind === 'transmutation_scry_resolved') {
    const title = ev.actor_is_me
      ? ev.scry_kept_top ? 'Você manteve a carta no topo.' : 'Você enviou a carta ao fundo.'
      : `${actorName} concluiu sua previsão.`;
    return { title, actorSide, category: 'information', cognitiveCategory: 'strategic_detail' };
  }

  if (ev.kind === 'power_announced') {
    const spellPhrase = isMirrorCopy ? `${effName} via Espelho` : srcName;
    return {
      title: `${actorName} mira ${spellPhrase}.`,
      detail: ev.requested_suit ? `${describeTargetLocation(ev, enemyName)} · ${SUIT_NAMES[ev.requested_suit]}` :
        `Alvo: ${describeTargetLocation(ev, enemyName)}`,
      actorSide,
      category: spellCat,
      cognitiveCategory: 'strategic_detail',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'power_started') {
    return {
      title: `${actorName} ativou ${srcName}.`,
      detail: ev.actor_is_me ? 'Escolha uma opção abaixo' : 'Escolhendo no baralho',
      actorSide,
      category: spellCat,
      cognitiveCategory: 'spell_cast',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'reaction_passed') {
    return {
      title: `${actorName} não reagiu.`,
      detail: `${effName} continua`,
      actorSide,
      category: 'protection',
      cognitiveCategory: 'trivial_action',
      powerId: effPid,
      sourcePowerId: ev.power_id,
    };
  }

  if (ev.kind === 'reaction_blocked') {
    const blockedName = ev.blocked_effective_power_id
      ? powersMap[ev.blocked_effective_power_id]?.name || ev.blocked_effective_power_id
      : 'a magia';
    return {
      title: `${actorName} bloqueou ${blockedName} com ${srcName}.`,
      actorSide,
      category: 'protection',
      cognitiveCategory: 'strategic_detail',
      powerId: effPid,
      sourcePowerId: ev.power_id,
      isBlocked: true,
    };
  }

  if (ev.kind === 'power_resolved') {
    const title = effPid === 'transposicao_arcana' && !ev.new_card ? 'A troca de Transposição Arcana não se completou.' : ev.removed_power_id
      ? `${actorName} dissipou ${powersMap[ev.removed_power_id]?.name}.`
      : effPid === 'investida_arcana'
      ? ev.target_slot == null ? `${actorName} conservou a carta.` : `${actorName} substituiu uma privada.`
      : isMirrorCopy ? `${actorName} copiou ${effName} com Espelho.` : `${actorName} usou ${srcName}.`;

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
        details.push(`Revelou ${seenCard.label}`);
      } else if (ev.actor_is_me === false && ev.target_slot != null) {
        details.push(`Viu sua carta #${ev.target_slot + 1}`);
      }
    } else if (effPid === 'silencio') {
      cognitiveCategory = 'strategic_detail';
      details.push(ev.actor_is_me ? `${enemyName}: próxima magia bloqueada` : 'Sua próxima magia foi bloqueada');
    } else if (effPid === 'oraculo') {
      if (ev.invalidated_prediction) {
        cognitiveCategory = 'strategic_detail';
        details.push('Sua previsão do baralho foi anulada');
      } else if (ev.actor_is_me && ev.oracle_order_kept !== null) {
        details.push(ev.oracle_order_kept ? 'Ordem do topo mantida' : 'Ordem do topo invertida');
      }
    } else if (effPid === 'eco_do_passado' && ev.actor_is_me === false) {
      details.push('Recuperou uma carta do descarte');
    }

    if (ev.invalidated_prediction && effPid !== 'oraculo') {
      cognitiveCategory = 'strategic_detail';
      details.push('Previsão anterior anulada');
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
    const toLabel = PHASE_NAMES[ev.to_phase || ''] || ev.to_phase || '';
    const multi = ev.revealed_cards && ev.revealed_cards.length > 1
      ? ev.revealed_cards.map((c) => c.label).join(' · ')
      : ev.revealed_card?.label;
    const title = multi ? `${toLabel}: ${multi}` : toLabel;
    const detail = ev.was_predicted ? 'Carta prevista confirmada' : undefined;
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
      title: label ? `Carta Selada revelada: ${label}` : 'Cartas Seladas abertas.',
      detail: label ? 'Integrada à sua mão e combinação 2+3' : 'Abertura privada na Convergência',
      actorSide: label ? 'player' : 'table',
      category: 'phase',
      cognitiveCategory: 'card_reveal',
    };
  }

  if (ev.kind === 'showdown') {
    return {
      title: 'Showdown',
      detail: 'Revelação das cartas',
      actorSide: 'table',
      category: 'phase',
      cognitiveCategory: 'phase_ceremony',
    };
  }

  return {
    title: ev.log_message || 'Acontecimento na mesa',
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
  ev: StepEventDTO,
  _nextEv: StepEventDTO | undefined,
  speed: AnimationSpeed,
  powersMap: Record<string, PowerCatalogItem> = {},
  enemyName = 'Adversário',
  profile: CognitiveReadingProfile = resolveActiveReadingProfile(),
): number {
  if (speed === 'reduced') return 0;
  const formatted = formatStepEvent(ev, powersMap, enemyName);
  const spec = buildCognitiveSpecForEvent(ev, formatted);
  return computeReadingBudget(spec, profile, speed).nominalBeatMs;
}
