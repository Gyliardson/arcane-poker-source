import type { ActionDTO, MatchViewDTO, StepEventDTO } from '../types/game';

export type GuideAnchor = 'score' | 'cards' | 'codex' | 'omen' | 'transmute' | 'pass' | 'sealed' | 'powers';

type Step =
  | { id: 'goal' | 'table' | 'codex'; anchor: GuideAnchor; kind: 'read' }
  | { id: 'ranking'; anchor: GuideAnchor; kind: 'quiz' }
  | { id: 'omen' | 'transmute' | 'reveal'; anchor: GuideAnchor; kind: 'action'; action: ActionDTO };

export const guidedSteps: readonly Step[] = [
  { id: 'goal', anchor: 'score', kind: 'read' },
  { id: 'table', anchor: 'cards', kind: 'read' },
  { id: 'ranking', anchor: 'cards', kind: 'quiz' },
  { id: 'codex', anchor: 'codex', kind: 'read' },
  { id: 'omen', anchor: 'omen', kind: 'action', action: { type: 'use_power', power_id: 'pressagio' } },
  { id: 'transmute', anchor: 'transmute', kind: 'action', action: {
    type: 'use_power', power_id: 'transmutacao', target_slot: 0,
  } },
  { id: 'reveal', anchor: 'pass', kind: 'action', action: { type: 'pass' } },
];

export function matchesAction(action: ActionDTO, expected: ActionDTO) {
  return action.type === expected.type
    && (action.power_id ?? null) === (expected.power_id ?? null)
    && (action.target_slot ?? null) === (expected.target_slot ?? null)
    && (action.secondary_index ?? null) === (expected.secondary_index ?? null);
}

export function guidedStep(index: number | undefined, match: MatchViewDTO) {
  // Saves from the previous practice version retain their original freedom of play.
  if (index === undefined || match.is_finished || match.awaiting_next_hand) return;
  const step = guidedSteps[index];
  return step?.kind !== 'action' || match.legal_actions.some(action => matchesAction(action, step.action))
    ? step : undefined;
}

export function confirmedStep(
  step: Extract<Step, { kind: 'action' }>, match: MatchViewDTO, events: StepEventDTO[],
) {
  return events.some(event => step.id === 'reveal'
    ? event.kind === 'sealed_reveal' && match.phase === 'convergencia'
    : event.kind === 'power_resolved' && event.actor_is_me && event.power_id === step.action.power_id);
}
