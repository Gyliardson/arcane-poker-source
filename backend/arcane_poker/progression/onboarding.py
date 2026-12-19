"""Reproducible practice using the Chronicles rules, without a journey or economy."""

from dataclasses import replace
from random import Random

from arcane_poker.config.balance import PowerId
from arcane_poker.engine.actions import Action, DecisionType, IllegalActionError
from arcane_poker.lab.engine import LabMatchEngine, LabMatchState
from arcane_poker.lab.policies import LabPassivePolicy
from arcane_poker.lab.variants import resolve_journey_duel_rules

# Keep this recipe stable for saved command traces. Bump the API/storage version if it changes.
PRACTICE_VERSION = 1
PRACTICE_SEED = 1
MAX_PRACTICE_COMMANDS = 128
CHRONICLES_RULES = resolve_journey_duel_rules()
PRACTICE_RULES = replace(
    CHRONICLES_RULES, hands_to_win_match=1, max_tied_hands_safety=CHRONICLES_RULES.hand_limit,
)
PRACTICE_FORMATION = (
    PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO,
    PowerId.ESCUDO_ARCANO, PowerId.ANCORA, PowerId.ORACULO,
)


def replay_practice(
    history: list[Action | tuple[int, PowerId | None]],
    command: Action | tuple[int, PowerId | None] | None = None,
) -> tuple[LabMatchState, list[dict]]:
    if len(history) + (command is not None) > MAX_PRACTICE_COMMANDS:
        raise IllegalActionError("A prática atingiu o limite de ações.")

    events: list[dict] = []
    state = LabMatchEngine.create_match(
        PRACTICE_RULES, PRACTICE_FORMATION, PRACTICE_FORMATION, PRACTICE_SEED,
        event_sink=events if not history and command is None else None,
        event_viewer_id=0,
    )
    rival = LabPassivePolicy()
    rng = Random(PRACTICE_SEED)

    def apply(choice: Action | tuple[int, PowerId | None], sink: list[dict] | None) -> None:
        if state.is_finished:
            raise IllegalActionError("A prática já terminou.")
        if isinstance(choice, Action):
            LabMatchEngine.step(state, 0, choice, sink, 0)
        else:
            hand_number, reserve = choice
            if not state.awaiting_next_hand or hand_number != state.hand_number:
                raise IllegalActionError("A próxima mão ainda não está disponível.")
            LabMatchEngine.confirm_grimoire(state, 1, hand_number, None, sink, 0)
            LabMatchEngine.confirm_grimoire(state, 0, hand_number, reserve, sink, 0)

        while not state.is_finished and not state.awaiting_next_hand:
            actor, decision = LabMatchEngine.get_decision_context(state)
            if actor == 0 and decision == DecisionType.REACTION:
                actions = LabMatchEngine.get_legal_actions(state, 0)
                if len(actions) == 1:
                    LabMatchEngine.step(state, 0, actions[0], sink, 0)
                    continue
            if actor != 1:
                break
            view = LabMatchEngine.get_authorized_view(state, viewer_id=1)
            LabMatchEngine.step(state, 1, rival.select_action(view, rng), sink, 0)

    for previous in history:
        apply(previous, None)
    if command is not None:
        apply(command, events)
    return state, events
