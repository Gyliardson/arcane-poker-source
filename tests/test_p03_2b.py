"""P03.2B credit, marks, effect removal and historical catalog isolation."""

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A, IllegalActionError
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.lab.variants import resolve_power_condition


RULES = resolve_power_condition(GRIMOIRE_CONDITION)
KIT = (P.PACTO_ARCANO, P.MARCA_DO_DESTINO, P.DISSIPACAO, P.ESCUDO_ARCANO, P.ANCORA, P.ESPELHO)
RIVAL = (P.CATALISADOR, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ECO_DO_PASSADO, P.ANCORA, P.ESPELHO)
PASS = Action(A.PASS)
DECLINE = Action(A.REACT_PASS)


def cast(power, slot=None):
    return Action(A.USE_POWER, power, target_slot=slot)


def test_pact_public_sacrifice_private_draw_and_recovery_once():
    assert len(power_ids('grimorio')) == 14
    assert len(power_ids(GRIMOIRE_CONDITION)) >= 17
    state = E.create_match(RULES, KIT, RIVAL, 40)
    h = state.current_hand
    old_card, drawn = h.players[0].hand[0], h.deck[0]
    with pytest.raises(IllegalActionError):
        E.step(state, 0, cast(P.PACTO_ARCANO, 2))
    events = []
    E.step(state, 0, cast(P.PACTO_ARCANO, 0), events, 1)
    assert events[0]['public_discard_card']['id'] == old_card.id and events[0]['new_card'] is None
    assert h.players[0].hand[0] == drawn and old_card not in h.players[0].discarded_private
    assert E.get_authorized_view(state, 1).pact_credits == (0, 2)
    assert h.players[0].arcana == 3
    E.step(state, 1, PASS, events, 1)
    assert [event['kind'] for event in events[-2:]] == ['phase_advance', 'pact_recovery']
    assert h.players[0].arcana == 5 and h.players[0].pact_credit == 0
    restored = E.replay_match(RULES, KIT, RIVAL, 40, 0, 'random_free', state.action_trace)
    assert restored == state


@pytest.mark.parametrize('ward', [True, False])
def test_mark_reacts_without_reading_then_observes_one_replacement(ward):
    state = E.create_match(RULES, KIT, RIVAL, 40)
    h = state.current_hand
    E.step(state, 0, cast(P.MARCA_DO_DESTINO, 0))
    assert not h.players[0].known_opponent_slots
    reaction = Action(A.REACT_POWER, P.ESCUDO_ARCANO, target_slot=0) if ward else DECLINE
    E.step(state, 1, reaction)
    if ward:
        assert h.players[0].marked_opponent_slot is None and 0 in h.players[1].shielded_slots
        return
    assert h.players[0].marked_opponent_slot == 0
    E.step(state, 1, cast(P.TRANSMUTACAO, 0))
    assert h.players[0].marked_opponent_slot is None
    assert E.get_authorized_view(state, 0).opp_hand_visible[0] == h.players[1].hand[0]
    assert E.get_authorized_view(state, 1).my_known_by_opponent_slots == (0,)
    E.step(state, 1, Action(A.USE_POWER, P.ECO_DO_PASSADO, target_slot=0, secondary_index=0))
    assert not h.players[0].known_opponent_slots


def test_dispel_identifies_instances_and_removes_one():
    state = E.create_match(RULES, KIT, RIVAL, 40)
    h = state.current_hand
    E.step(state, 0, cast(P.ESCUDO_ARCANO, 0))
    E.step(state, 1, cast(P.CATALISADOR))
    E.step(state, 1, cast(P.ESCUDO_ARCANO, 1))
    view = E.get_authorized_view(state, 0)
    catalyst = next(effect for effect in view.effects if effect['power_id'] == P.CATALISADOR.value)
    events = []
    E.step(state, 0, cast(P.DISSIPACAO, catalyst['index']), events, 0)
    assert h.players[1].catalyst is None
    assert h.players[0].shielded_slots == {0} and h.players[1].shielded_slots == {1}
    assert events[0]['removed_power_id'] == P.CATALISADOR.value
    assert all(effect['power_id'] == P.ESCUDO_ARCANO.value for effect in events[0]['snapshot']['effects'])
