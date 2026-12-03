"""Strict information-hiding audit ensuring zero hidden card or RNG leakage in AuthorizedPlayerView."""

import copy

from arcane_poker.config.balance import PowerId
from arcane_poker.engine import Action, ActionType, MatchEngine


def test_authorized_view_hides_opponent_cards_deck_and_unrevealed_powers():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.SILENCIO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO],
        match_seed=314159,
        starting_player=0,
        p1_initial_scouted_powers=[PowerId.DESORIENTAR],
    )
    view0_orig = MatchEngine.get_authorized_view(state, 0).to_dict()

    # Check only scouted power of P1 is visible
    assert view0_orig["opponent"]["known_powers"] == [PowerId.DESORIENTAR.value]
    assert view0_orig["opponent"]["hand_visible"] == [None, None]
    assert view0_orig["private_intel"]["deck_predictions"] == []
    assert view0_orig["private_intel"]["pending_choice_cards"] is None

    # Mutate opponent's hidden hole cards, deck ordering, and match_seed -> view for P0 MUST remain 100% identical!
    mutated = copy.deepcopy(state)
    mutated.match_seed = 987654321
    h = mutated.current_hand
    # Swap opponent's hole cards with hidden cards deeper in the deck
    h.players[1].hand[0], h.deck[5] = h.deck[5], h.players[1].hand[0]
    h.players[1].hand[1], h.deck[6] = h.deck[6], h.players[1].hand[1]
    h.deck.reverse()
    mutated.assert_invariants()

    view0_mutated = MatchEngine.get_authorized_view(mutated, 0).to_dict()
    assert view0_orig == view0_mutated


def test_pending_choice_cards_hidden_from_opponent():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.ESCOLHA_ARCANA, PowerId.ORACULO, PowerId.SILENCIO],
        p1_powers=[PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.ESCUDO_ARCANO],
        match_seed=777,
        starting_player=0,
    )
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA))
    v0 = MatchEngine.get_authorized_view(state, 0).to_dict()
    v1 = MatchEngine.get_authorized_view(state, 1).to_dict()
    assert v0["private_intel"]["pending_choice_cards"] is not None
    assert len(v0["private_intel"]["pending_choice_cards"]) == 2
    assert v1["private_intel"]["pending_choice_cards"] is None


def test_step_events_hide_opponent_cards_deck_and_future_choices():
    from arcane_poker.api.events import serialize_authorized_step_events

    base_state = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.OLHO_ARCANO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.TRANSMUTACAO, PowerId.ORACULO],
        match_seed=9191,
        starting_player=1,
        p1_initial_scouted_powers=[PowerId.ESCOLHA_ARCANA, PowerId.TRANSMUTACAO],
    )

    mutated = copy.deepcopy(base_state)
    mutated.match_seed = 123456789
    hm = mutated.current_hand
    # Swap hidden opponent hole cards and deeper deck cards (slots >= 4 so community Flop stays identical)
    hm.players[1].hand[0], hm.deck[5] = hm.deck[5], hm.players[1].hand[0]
    hm.players[1].hand[1], hm.deck[6] = hm.deck[6], hm.players[1].hand[1]
    sub = hm.deck[4:]
    sub.reverse()
    hm.deck[4:] = sub
    mutated.assert_invariants()

    def _run_opponent_sequence(st):
        sink: list[dict] = []
        # Opponent (P1) uses Escolha Arcana, chooses kept card 0 -> slot 0, then passes
        MatchEngine.step(st, 1, Action(ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA), event_sink=sink, event_viewer_id=0)
        MatchEngine.step(
            st,
            1,
            Action(ActionType.CHOOSE_ESCOLHA_ARCANA, target_slot=0, secondary_index=0),
            event_sink=sink,
            event_viewer_id=0,
        )
        return serialize_authorized_step_events(sink)

    ev_orig = _run_opponent_sequence(base_state)
    ev_mut = _run_opponent_sequence(mutated)
    assert len(ev_orig) > 0
    # Zero hidden opponent card or drawn private-choice info may differ for P0!
    assert ev_orig == ev_mut
    for ev in ev_orig:
        assert ev["old_card"] is None
        assert ev["new_card"] is None
        assert ev["revealed_card"] is None
        if ev["snapshot"]:
            assert ev["snapshot"]["opponent"]["hand_visible"] == [None, None]
            assert ev["snapshot"]["private_intel"]["pending_choice_cards"] is None

