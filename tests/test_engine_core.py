"""Core rules tests: deck integrity, phases, alternating priority, Arcana, Concentrate, Bo3 match, replay."""

import pytest

from arcane_poker.config.balance import BALANCE, MatchModifierId, Phase, PowerId
from arcane_poker.engine import Action, ActionType, DecisionType, IllegalActionError, MatchEngine


def test_initial_deal_and_deck_integrity():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.PRESSAGIO, PowerId.ESCUDO_ARCANO],
        match_seed=42,
        starting_player=0,
    )
    h = state.current_hand
    assert h is not None
    assert h.phase == Phase.FLOP
    assert len(h.community) == 3
    assert len(h.deck) == 45  # 52 - 2 - 2 - 3, no burn cards
    assert h.players[0].arcana == 4
    assert h.players[1].arcana == 4
    state.assert_invariants()


def test_priority_alternates_across_phases_and_hands():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.PRESSAGIO, PowerId.ESCUDO_ARCANO],
        match_seed=101,
        starting_player=0,
    )
    # Hand 0: Flop -> P0, Turn -> P1, River -> P0
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.NORMAL)
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.NORMAL)
    MatchEngine.step(state, 1, Action(ActionType.PASS))

    assert state.current_hand.phase == Phase.TURN
    assert len(state.current_hand.community) == 4
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.NORMAL)
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    MatchEngine.step(state, 0, Action(ActionType.PASS))

    assert state.current_hand.phase == Phase.RIVER
    assert len(state.current_hand.community) == 5
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.NORMAL)
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    MatchEngine.step(state, 1, Action(ActionType.PASS))

    assert state.current_hand.phase == Phase.SHOWDOWN
    assert state.awaiting_next_hand is True
    assert sum(state.scores) in (0, 1)  # 0 if tie, 1 if decisive

    # Hand 1: Flop -> P1, Turn -> P0, River -> P1
    MatchEngine.start_next_hand(state)
    assert state.hand_number == 1
    assert state.current_hand.phase == Phase.FLOP
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.NORMAL)
    # Arcana & uses reset
    assert state.current_hand.players[0].arcana == BALANCE.starting_arcana
    assert state.current_hand.players[1].arcana == BALANCE.starting_arcana


def test_concentrate_cap_once_per_hand_and_not_counting_as_power():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.SILENCIO],
        p1_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.SILENCIO],
        match_seed=77,
        starting_player=0,
    )
    # P0 concentrates on Flop: 4 -> 5
    MatchEngine.step(state, 0, Action(ActionType.CONCENTRATE))
    p0 = state.current_hand.players[0]
    assert p0.arcana == 5
    assert p0.concentrated_this_hand is True
    assert p0.powers_used_this_hand == 0

    # P1 passes Flop -> Turn starts (P1 first)
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    MatchEngine.step(state, 1, Action(ActionType.PASS))

    # On Turn, P0 cannot Concentrate again even if Arcana < 5, and right now Arcana is 5 anyway
    legal = MatchEngine.get_legal_actions(state, 0)
    assert Action(ActionType.CONCENTRATE) not in legal

    # P0 casts Pressagio (cost 1 -> 4, +1 Focus) as Instant Prep on Turn: keeps turn and phase!
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    assert state.current_hand.players[0].powers_used_this_hand == 1
    assert state.current_hand.players[0].prep_powers_this_phase == 1
    assert state.current_hand.players[0].acted_this_phase is False
    assert state.current_hand.players[0].arcana == 4
    assert state.current_hand.phase == Phase.TURN
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.NORMAL)

    # Passing now closes Turn -> River begins (P0 opens River) and P0 can cast Silencio (2nd power of hand!)
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    assert state.current_hand.phase == Phase.RIVER
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.SILENCIO))
    assert state.current_hand.players[0].powers_used_this_hand == 2


def test_illegal_action_does_not_mutate_state():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.PRESSAGIO, PowerId.ESCUDO_ARCANO],
        match_seed=12,
        starting_player=0,
    )
    snap_arcana = state.current_hand.players[0].arcana
    snap_log_len = len(state.public_log)

    # Wrong player
    with pytest.raises(IllegalActionError):
        MatchEngine.step(state, 1, Action(ActionType.PASS))
    # Unequipped power
    with pytest.raises(IllegalActionError):
        MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))

    assert state.current_hand.players[0].arcana == snap_arcana
    assert len(state.public_log) == snap_log_len


def test_best_of_three_completion_and_deterministic_replay():
    p0 = [PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.SILENCIO]
    p1 = [PowerId.ESCOLHA_ARCANA, PowerId.OLHO_ARCANO, PowerId.ESCUDO_ARCANO]
    state = MatchEngine.create_match(p0, p1, match_seed=2026, starting_player=0, modifier_id=MatchModifierId.FLUXO_ABUNDANTE)

    while not state.is_finished:
        if state.awaiting_next_hand:
            MatchEngine.start_next_hand(state)
        actor, _ = MatchEngine.get_decision_context(state)
        legal = MatchEngine.get_legal_actions(state, actor)
        # Always pick last legal action to exercise powers deterministically
        MatchEngine.step(state, actor, legal[-1])

    assert state.winner in (0, 1)
    assert max(state.scores) == 2

    replayed = MatchEngine.replay_match(
        p0_powers=p0,
        p1_powers=p1,
        match_seed=2026,
        starting_player=0,
        modifier_id=MatchModifierId.FLUXO_ABUNDANTE,
        action_trace=state.action_trace,
    )
    assert replayed.is_finished is True
    assert replayed.winner == state.winner
    assert replayed.scores == state.scores
    assert len(replayed.hand_history) == len(state.hand_history)


def test_pressagio_instant_prep_preserves_priority_and_allows_immediate_combo_for_both_players():
    # Test symmetrically for starting_player=0 (P0 opens) and starting_player=1 (P1 opens)
    for starter in (0, 1):
        state = MatchEngine.create_match(
            p0_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.SILENCIO],
            p1_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.SILENCIO],
            match_seed=910 + starter,
            starting_player=starter,
        )
        h = state.current_hand
        top_before = h.deck[0]
        MatchEngine.step(state, starter, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))

        # Still Flop, same player retains decision priority, prediction available immediately
        assert h.phase == Phase.FLOP
        assert MatchEngine.get_decision_context(state) == (starter, DecisionType.NORMAL)
        assert h.players[starter].acted_this_phase is False
        assert h.players[starter].prep_powers_this_phase == 1
        assert h.players[starter].powers_used_this_hand == 1
        assert h.players[starter].focus == 1
        assert h.players[starter].arcana == 3

        view_actor = MatchEngine.get_authorized_view(state, starter)
        assert len(view_actor.deck_predictions) == 1
        assert view_actor.deck_predictions[0].card == top_before

        # Prep limit: cannot cast another Pressagio in the same phase (unavailable, no infinite prep loops)
        avail = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state, starter)}
        assert avail[PowerId.PRESSAGIO].available is False
        assert avail[PowerId.TRANSMUTACAO].available is True
        assert avail[PowerId.TRANSMUTACAO].effective_cost == 1  # Discounted immediately by Pressagio Focus!

        # Actor immediately leverages information + Focus with Transmutacao on slot 0 in the SAME phase!
        MatchEngine.step(state, starter, Action(ActionType.USE_POWER, PowerId.TRANSMUTACAO, target_slot=0))
        assert h.players[starter].acted_this_phase is True
        assert h.players[starter].normal_powers_this_phase == 1
        assert h.players[starter].powers_used_this_hand == 2
        assert h.players[starter].hand[0] == top_before  # Drew the exact predicted top card!
        state.assert_invariants()


def test_pressagio_and_espelho_symmetry_blocks_loops_and_respects_silence():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.SILENCIO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.ESPELHO, PowerId.TRANSMUTACAO, PowerId.PRESSAGIO],
        match_seed=404,
        starting_player=0,
    )
    # P0 opens with Pressagio (instant prep -> keeps turn) then casts Silencio
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.SILENCIO))

    # P1 is Silenced -> neither Espelho(Pressagio) nor own Pressagio is legal
    avail_p1 = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state, 1)}
    assert avail_p1[PowerId.PRESSAGIO].available is False
    assert avail_p1[PowerId.ESPELHO].available is False
    MatchEngine.step(state, 1, Action(ActionType.PASS))  # Expires silence -> Turn begins (P1 first)

    # Fresh Turn: P1 can now test Espelho on another non-silenced hand where P0 last used Pressagio
    state2 = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO],
        p1_powers=[PowerId.ESPELHO, PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO],
        match_seed=505,
        starting_player=0,
    )
    MatchEngine.step(state2, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    MatchEngine.step(state2, 0, Action(ActionType.PASS))

    # P1 sees Espelho copying Pressagio -> instant prep (consumes_phase_action=False), cost 2
    avail2 = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state2, 1)}
    assert avail2[PowerId.ESPELHO].available is True
    assert avail2[PowerId.ESPELHO].copied_power_id == PowerId.PRESSAGIO
    assert avail2[PowerId.ESPELHO].consumes_phase_action is False
    assert avail2[PowerId.ESPELHO].effective_cost == 2

    MatchEngine.step(state2, 1, Action(ActionType.USE_POWER, PowerId.ESPELHO))
    assert state2.current_hand.phase == Phase.FLOP
    assert MatchEngine.get_decision_context(state2) == (1, DecisionType.NORMAL)
    assert state2.current_hand.players[1].acted_this_phase is False
    assert state2.current_hand.players[1].prep_powers_this_phase == 1
    assert len(MatchEngine.get_authorized_view(state2, 1).deck_predictions) == 1
    # P1 can now still act normally in Flop!
    MatchEngine.step(state2, 1, Action(ActionType.PASS))
    assert state2.current_hand.phase == Phase.TURN

