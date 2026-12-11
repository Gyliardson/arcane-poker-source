"""Generated checks for evaluator and replay contracts with shrinking on failure."""

import json
from itertools import combinations

import pytest

from arcane_poker.config.balance import PowerId
from arcane_poker.engine.cards import STANDARD_DECK
from arcane_poker.engine.evaluator import evaluate_hand
from arcane_poker.lab import LabMatchEngine, evaluate_exact_2_plus_3, resolve_variant_config

pytest.importorskip("hypothesis", reason="install requirements-ci.txt to run generated invariants")
from hypothesis import HealthCheck, given, settings, strategies as st  # noqa: E402


# These properties check game rules. A shared Windows runner can deschedule a single draw long enough to trip the generation health check.
@given(st.lists(st.sampled_from(STANDARD_DECK), min_size=7, max_size=7, unique=True))
@settings(max_examples=80, derandomize=True, suppress_health_check=[HealthCheck.too_slow])
def test_holdem_score_matches_best_five_and_cannot_drop_as_cards_arrive(deal):
    five, six, seven = [evaluate_hand(deal[:size]) for size in (5, 6, 7)]

    assert five.score_tuple <= six.score_tuple <= seven.score_tuple
    assert seven.score_tuple == max(
        evaluate_hand(combo).score_tuple for combo in combinations(deal, 5)
    )
    assert len(set(seven.best_five)) == 5
    assert set(seven.best_five) <= set(deal)
    assert evaluate_hand(seven.best_five).score_tuple == seven.score_tuple


@given(
    deal=st.lists(st.sampled_from(STANDARD_DECK), min_size=9, max_size=9, unique=True),
    sealed_slot=st.integers(0, 2),
)
@settings(max_examples=80, derandomize=True, suppress_health_check=[HealthCheck.too_slow])
def test_exact_recipe_and_sealed_card_tracking_survive_board_growth(deal, sealed_slot):
    private, board = deal[:3], deal[3:]
    flop = evaluate_exact_2_plus_3(private, board[:3], sealed_slot_index=sealed_slot)
    full = evaluate_exact_2_plus_3(private, board, sealed_slot_index=sealed_slot)
    assert flop is not None and full is not None
    assert flop.score_tuple <= full.score_tuple
    assert len(set(full.used_private_cards)) == 2
    assert len(set(full.used_community_cards)) == 3
    assert set(full.used_private_cards) <= set(private)
    assert set(full.used_community_cards) <= set(board)
    assert evaluate_hand(full.used_private_cards + full.used_community_cards).score_tuple == full.score_tuple

    sealed = private[sealed_slot]
    assert full.sealed_card_used == (sealed in full.used_private_cards)
    assert full.sealed_card_in_any_optimum == any(
        evaluate_hand((sealed, card) + triple).score_tuple == full.score_tuple
        for card in private
        if card != sealed
        for triple in combinations(board, 3)
    )


@given(
    seed=st.integers(0, 2**32 - 1),
    starting_player=st.integers(0, 1),
    decisions=st.lists(st.integers(0, 255), min_size=1, max_size=32),
)
@settings(max_examples=50, derandomize=True, suppress_health_check=[HealthCheck.too_slow])
def test_legal_trace_preserves_deck_partition_and_replays_midmatch(seed, starting_player, decisions):
    config = resolve_variant_config("hybrid_5p_6c")
    left_kit = (PowerId.TRANSMUTACAO, PowerId.ESCOLHA_ARCANA, PowerId.ESCUDO_ARCANO)
    right_kit = (PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.ANCORA)
    match = LabMatchEngine.create_match(config, left_kit, right_kit, seed, starting_player=starting_player)
    match.assert_invariants()

    for index in decisions:
        if match.is_finished:
            break
        if match.awaiting_next_hand:
            LabMatchEngine.start_next_hand(match)
        actor, _ = LabMatchEngine.get_decision_context(match)
        actions = LabMatchEngine.get_legal_actions(match, actor)
        LabMatchEngine.step(match, actor, actions[index % len(actions)])
        match.assert_invariants()

    restored = LabMatchEngine.replay_match(
        config, left_kit, right_kit, seed, starting_player, "random_free",
        json.loads(json.dumps(match.action_trace)),
        hand_number=match.hand_number,
    )
    restored.assert_invariants()
    assert restored == match
