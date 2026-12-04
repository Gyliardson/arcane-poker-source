import type { HandEvalDTO, PowerAvailabilityDTO, PowerCatalogItem, PublicLogEntryDTO, StepEventDTO } from '../types/game';
import type { Translate } from './index';

export function powerName(t: Translate, power: PowerCatalogItem): string {
  return t(`content.power.${power.id}.name`, {}, power.name);
}

export function powerCopy(t: Translate, power: PowerCatalogItem, field: 'summary' | 'rules_detail'): string {
  return t(`content.power.${power.text_id ?? power.id}.${field}`, {}, power[field]);
}

export function powerUnavailable(t: Translate, availability?: PowerAvailabilityDTO): string | null {
  if (!availability) return null;
  return availability.disabled_reason_key
    ? t(availability.disabled_reason_key, availability.disabled_reason_params, availability.disabled_reason ?? undefined)
    : availability.disabled_reason;
}

export function phaseName(t: Translate, phase: string, legacyLabel = phase): string {
  return t(`game.phase.${phase}`, {}, legacyLabel);
}

export function handName(t: Translate, evaluation: HandEvalDTO): string {
  return t(`game.hand.${evaluation.category_key.toLowerCase()}`, {}, evaluation.name);
}

const handCategories = ['high_card', 'one_pair', 'two_pair', 'three_of_a_kind', 'straight', 'flush',
  'full_house', 'four_of_a_kind', 'straight_flush', 'royal_flush'] as const;

export function formatChronicleMessage(
  t: Translate,
  event: PublicLogEntryDTO | StepEventDTO,
  powers: Record<string, PowerCatalogItem>,
  enemy: string,
  viewerId: number,
): string {
  const isLog = 'actor_id' in event;
  const legacy = isLog ? event.message : event.log_message;
  if (!event.message_key) return legacy ?? t('game.tableEvent');
  const seatName = (seat: number) => seat === viewerId ? t('game.you') : enemy;
  const nameForPower = (id: string | null) => id ? t(`content.power.${id}.name`, {}, powers[id]?.name) : t('game.unknownPower');
  const params = event.message_params ?? {};
  const actorIsYou = isLog ? event.actor_id === viewerId : event.actor_is_me === true;
  const firstActorSeat = typeof params.firstActorSeat === 'number' ? params.firstActorSeat : null;
  const actor = isLog
    ? event.actor_id === null ? t('game.table') : seatName(event.actor_id)
    : event.actor_is_me === null ? t('game.table') : event.actor_is_me ? t('game.you') : enemy;
  const phase = phaseName(t, (!isLog && event.to_phase) || event.phase);
  const isCopy = event.power_id === 'espelho' && event.effective_power_id && event.effective_power_id !== 'espelho';
  const power = isCopy
    ? t('game.powerViaMirror', { power: nameForPower(event.effective_power_id) })
    : nameForPower(event.power_id ?? event.effective_power_id);
  return t(event.message_key, {
    ...params,
    actor,
    actorIsYou: actorIsYou ? 'yes' : 'no',
    phase,
    power,
    firstActor: firstActorSeat === null ? actor : seatName(firstActorSeat),
    firstActorIsYou: (firstActorSeat === null ? actorIsYou : firstActorSeat === viewerId) ? 'yes' : 'no',
    seat0: seatName(0),
    seat1: seatName(1),
    winner: typeof params.winnerSeat === 'number' ? seatName(params.winnerSeat) : actor,
    blockedPower: nameForPower(isLog ? event.effective_power_id : event.blocked_effective_power_id ?? event.effective_power_id),
    removedPower: nameForPower(typeof params.removedPowerId === 'string' ? params.removedPowerId : null),
    guardian: typeof params.guardianId === 'string' ? t(`content.guardian.${params.guardianId}.name`) : actor,
    winningHand: typeof params.winningCategory === 'number' ? t(`game.hand.${handCategories[params.winningCategory]}`) : '',
    losingHand: typeof params.losingCategory === 'number' ? t(`game.hand.${handCategories[params.losingCategory]}`) : '',
    suit: typeof params.suit === 'string' ? t(`game.suit.${params.suit}`, {}, params.suit) : '',
  }, legacy ?? t('game.tableEvent'));
}
