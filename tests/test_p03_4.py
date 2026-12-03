"""Integrated 18-power catalog, experimental conditions and replay fuzzing."""

from collections import Counter
import random

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A, IllegalActionError
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, GRIMOIRE_V1_CONTROL, power_ids, power_spec
from arcane_poker.lab.variants import resolve_power_condition


V2 = resolve_power_condition(GRIMOIRE_CONDITION)
V1 = resolve_power_condition(GRIMOIRE_V1_CONTROL)
BUILD = BUILDS['hibrida'][1]
RIVAL = BUILDS['risco'][1]
PASS = Action(A.PASS)
KEEP = Action(A.CHOOSE_INVESTIDA, secondary_index=2)


@pytest.mark.parametrize('phase,expected', [(0, 1), (1, 2)])
def test_investida_v2_requires_replacement_and_keeps_the_other_card_on_top(phase, expected):
    state = E.create_match(V2, BUILD, RIVAL, 40)
    h = state.current_hand
    while h.phase_index < phase or E.get_decision_context(state)[0] != 0:
        actor, _ = E.get_decision_context(state)
        E.step(state, actor, PASS)
    h.players[0].focus = 1
    cards = h.deck[:2]
    current = h.players[0].hand[0]
    E.step(state, 0, Action(A.USE_POWER, P.INVESTIDA_ARCANA, target_slot=0))
    assert h.players[0].arcana == 4 - expected and h.players[0].focus == 1
    assert E.get_authorized_view(state, 1).pending_choice_cards is None
    with pytest.raises(IllegalActionError):
        E.step(state, 0, KEEP)
    E.step(state, 0, Action(A.CHOOSE_INVESTIDA, secondary_index=1))
    assert h.players[0].hand[0] == cards[1]
    assert h.players[0].discarded_private == [current]
    if h.phase_index == phase:
        assert h.deck[0] == cards[0]
        assert h.players[0].known_deck_positions[h.deck_cursor] == cards[0]
    else:
        # When Investida closes Revelação the known top is dealt immediately at Convergência.
        assert h.community[-1] == cards[0]


def test_cost_pilots_are_isolated_and_v1_still_allows_declining():
    state = E.create_match(V1, BUILD, RIVAL, 40)
    E.step(state, 0, Action(A.USE_POWER, P.INVESTIDA_ARCANA, target_slot=0))
    assert state.current_hand.players[0].arcana == 2
    assert KEEP in E.get_legal_actions(state, 0)
    for pilot, changed, value in (('grimorio-oraculo2', P.ORACULO, 2), ('grimorio-ancora1', P.ANCORA, 1)):
        assert power_spec(changed, pilot).base_cost == value
        assert all(power_spec(power, pilot) == power_spec(power, GRIMOIRE_CONDITION)
                   for power in power_ids(pilot) if power != changed)


def test_random_legal_actions_preserve_all_cards_economy_and_replay():
    pool = power_ids(GRIMOIRE_CONDITION)
    seen = Counter()
    for seed in range(36):
        rng = random.Random(seed ^ 0x0304)
        kits = tuple(tuple(rng.sample(pool, 6)) for _ in range(2))
        state = E.create_match(V2, *kits, seed, seed % 2)
        for _ in range(320):
            if state.is_finished:
                break
            if state.awaiting_next_hand:
                hand = state.hand_number
                for seat in (1, 0) if seed % 2 else (0, 1):
                    view = E.get_authorized_view(state, seat)
                    options = (None, *state.grimoires[seat].reserves) if view.grimoire['can_swap'] else (None,)
                    E.confirm_grimoire(state, seat, hand, rng.choice(options))
                continue
            seat, _ = E.get_decision_context(state)
            action = rng.choice(E.get_legal_actions(state, seat))
            if action.power_id:
                seen[action.power_id] += 1
            E.step(state, seat, action)
            state.assert_invariants()
        assert state.is_finished and len(state.hand_history) <= 8
        assert state.winner is None or state.scores[state.winner] == 3
        for hand in state.hand_telemetry_records:
            assert hand['arcana_initial'] + hand['arcana_gained_concentrate'] + hand['arcana_gained_pact'] - hand['arcana_spent'] == hand['arcana_remaining']
            assert 0 <= hand['arcana_remaining'] <= 5
            assert 0 <= hand['arcana_gained_pact'] <= 2 and 0 <= hand['catalyst_discounts'] <= 2
        replay = E.replay_match(V2, *kits, seed, seed % 2, 'random_free', state.action_trace)
        assert replay == state
    assert set(seen) == set(pool)
