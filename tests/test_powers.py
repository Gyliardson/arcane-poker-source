"""Comprehensive unit tests for ALL 12 powers, Focus discount, Silence, Mirror, Echo, Reactions, and edge cases."""

from arcane_poker.config.balance import Phase, PowerId
from arcane_poker.engine import Action, ActionType, DecisionType, MatchEngine


def test_transmutacao_and_eco_do_passado_with_focus_discount():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ECO_DO_PASSADO],
        p1_powers=[PowerId.SILENCIO, PowerId.ESCUDO_ARCANO, PowerId.ANCORA],
        match_seed=10,
        starting_player=0,
    )
    h = state.current_hand
    orig_card0 = h.players[0].hand[0]
    top_before = h.deck[0]

    # Flop P0: Presságio (cost 1 -> arcana 3, Focus = 1, predicts top_before, instant prep keeps priority)
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    assert h.players[0].arcana == 3
    assert h.players[0].focus == 1
    assert h.phase == Phase.FLOP
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.NORMAL)
    view0 = MatchEngine.get_authorized_view(state, 0)
    assert len(view0.deck_predictions) == 1
    assert view0.deck_predictions[0].card == top_before
    assert view0.deck_predictions[0].offset_from_top == 0

    # P0 passes Flop, then P1 passes Flop -> Turn starts (top_before is dealt as Turn card!)
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    assert h.phase == Phase.TURN
    assert h.community[3] == top_before
    # Prediction consumed -> no longer active
    view0_turn = MatchEngine.get_authorized_view(state, 0)
    assert len(view0_turn.deck_predictions) == 0

    # Turn P1 passes -> P0 uses Transmutação (base cost 2, Focus -> 1! Arcana 3 -> 2)
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    next_deck_card = h.deck[0]
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.TRANSMUTACAO, target_slot=0))
    assert h.players[0].arcana == 2
    assert h.players[0].focus == 0  # Consumed!
    assert h.players[0].hand[0] == next_deck_card
    assert h.players[0].discarded_private == [orig_card0]
    assert h.players[0].powers_used_this_hand == 2  # Hit limit of 2

    # Verify Eco do Passado works cleanly in another hand where P0 used Transmutação on Flop
    state2 = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.ECO_DO_PASSADO, PowerId.PRESSAGIO],
        p1_powers=[PowerId.SILENCIO, PowerId.ESCUDO_ARCANO, PowerId.ANCORA],
        match_seed=11,
        starting_player=0,
    )
    h2 = state2.current_hand
    orig0 = h2.players[0].hand[0]
    MatchEngine.step(state2, 0, Action(ActionType.USE_POWER, PowerId.TRANSMUTACAO, target_slot=0))
    replaced_in_hand = h2.players[0].hand[0]
    MatchEngine.step(state2, 1, Action(ActionType.PASS))
    # Turn: P1 passes, P0 uses Eco do Passado to recover orig0 into slot 0
    MatchEngine.step(state2, 1, Action(ActionType.PASS))
    MatchEngine.step(
        state2,
        0,
        Action(ActionType.USE_POWER, PowerId.ECO_DO_PASSADO, target_slot=0, secondary_index=0),
    )
    assert h2.players[0].hand[0] == orig0
    assert h2.players[0].discarded_private == [replaced_in_hand]
    state2.assert_invariants()


def test_escolha_arcana_two_step_and_deck_partition():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.ESCOLHA_ARCANA, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        p1_powers=[PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.ANCORA],
        match_seed=22,
        starting_player=0,
    )
    h = state.current_hand
    d0, d1 = h.deck[0], h.deck[1]
    orig_slot1 = h.players[0].hand[1]

    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA))
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.ESCOLHA_ARCANA)
    # P0 sees both drawn cards; P1 does NOT!
    v0 = MatchEngine.get_authorized_view(state, 0)
    v1 = MatchEngine.get_authorized_view(state, 1)
    assert v0.pending_choice_cards == (d0, d1)
    assert v1.pending_choice_cards is None

    # P0 keeps d1 (secondary_index=1) into slot 1 (target_slot=1)
    MatchEngine.step(
        state,
        0,
        Action(ActionType.CHOOSE_ESCOLHA_ARCANA, target_slot=1, secondary_index=1),
    )
    assert h.players[0].hand[1] == d1
    assert orig_slot1 in h.players[0].discarded_private
    assert d0 in h.public_discard
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.NORMAL)
    state.assert_invariants()


def test_oraculo_reorders_deck_and_updates_predictions():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.ORACULO, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.SILENCIO, PowerId.ESCUDO_ARCANO, PowerId.ANCORA],
        match_seed=33,
        starting_player=0,
    )
    h = state.current_hand
    orig_top0, orig_top1 = h.deck[0], h.deck[1]

    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.ORACULO))
    assert MatchEngine.get_decision_context(state) == (0, DecisionType.ORACULO)
    assert MatchEngine.get_authorized_view(state, 0).pending_choice_cards == (orig_top0, orig_top1)
    assert MatchEngine.get_authorized_view(state, 1).pending_choice_cards is None

    # Swap order!
    MatchEngine.step(state, 0, Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=1))
    assert h.deck[0] == orig_top1
    assert h.deck[1] == orig_top0

    # Pass Flop -> Turn should deal orig_top1!
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    assert h.community[3] == orig_top1
    # Remaining prediction for River is orig_top0 at offset 0!
    v0 = MatchEngine.get_authorized_view(state, 0)
    assert len(v0.deck_predictions) == 1
    assert v0.deck_predictions[0].card == orig_top0
    assert v0.deck_predictions[0].offset_from_top == 0


def test_olho_arcano_desorientar_and_escudo_arcano_reaction():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.ESCUDO_ARCANO, PowerId.ANCORA, PowerId.PRESSAGIO],
        match_seed=44,
        starting_player=0,
    )
    h = state.current_hand
    p1_card0 = h.players[1].hand[0]

    # Flop P0 announces Olho Arcano on P1 slot 0 -> opens Escudo Arcano reaction window for P1!
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.OLHO_ARCANO, target_slot=0))
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.REACTION)
    assert h.pending_effect is not None
    assert h.pending_effect.allowed_reaction_power == PowerId.ESCUDO_ARCANO

    # P1 reacts with Escudo Arcano -> blocks Olho Arcano, consumes P1's Flop opportunity -> advances to Turn!
    MatchEngine.step(state, 1, Action(ActionType.REACT_POWER, PowerId.ESCUDO_ARCANO, target_slot=0))
    assert 0 in h.players[1].shielded_slots
    assert 0 not in h.players[0].known_opponent_slots  # Blocked!
    assert h.players[0].focus == 0  # Cancelled, no Focus!
    assert h.phase == Phase.TURN  # Both players consumed Flop opportunity!

    # On Turn, P1 acts first and passes; P0 can target slot 1 (unshielded) with Desorientar, NOT slot 0!
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    legal_p0 = MatchEngine.get_legal_actions(state, 0)
    assert Action(ActionType.USE_POWER, PowerId.DESORIENTAR, target_slot=0) not in legal_p0
    assert Action(ActionType.USE_POWER, PowerId.DESORIENTAR, target_slot=1) in legal_p0

    orig_p1_slot1 = h.players[1].hand[1]
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.DESORIENTAR, target_slot=1))
    # P1 already acted on Turn -> no reaction window, resolves immediately!
    assert h.players[1].hand[1] != orig_p1_slot1
    assert orig_p1_slot1 in h.players[1].discarded_private
    assert h.players[1].hand[0] == p1_card0


def test_reescrever_destino_and_ancora_reaction_and_pass():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.REESCREVER_DESTINO, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.ANCORA, PowerId.ESCUDO_ARCANO, PowerId.PRESSAGIO],
        match_seed=55,
        starting_player=1,  # So P0 acts FIRST on Turn!
    )
    # Flop: P1 pass, P0 pass -> Turn starts with P0 first
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    h = state.current_hand
    assert h.phase == Phase.TURN
    orig_comm0 = h.community[0]

    # P0 announces Reescrever Destino on community slot 0 -> P1 gets Ancora reaction window!
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.REESCREVER_DESTINO, target_slot=0))
    assert MatchEngine.get_decision_context(state) == (1, DecisionType.REACTION)
    # P1 reacts with Ancora -> blocks change & anchors slot 0!
    MatchEngine.step(state, 1, Action(ActionType.REACT_POWER, PowerId.ANCORA, target_slot=0))
    assert h.community[0] == orig_comm0
    assert 0 in h.anchored_community_slots
    assert h.phase == Phase.RIVER


def test_silencio_blocks_next_magic_and_disallowed_without_future_opportunity():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.SILENCIO, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.SILENCIO],
        match_seed=66,
        starting_player=0,
    )
    # Flop P0 casts Silêncio -> P1 cannot cast powers on Flop, only Pass/Concentrate
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.SILENCIO))
    legal_p1 = MatchEngine.get_legal_actions(state, 1)
    assert all(a.type in (ActionType.PASS, ActionType.CONCENTRATE) for a in legal_p1)
    assert Action(ActionType.CONCENTRATE) in legal_p1

    # P1 Concentrates -> Silêncio expires!
    MatchEngine.step(state, 1, Action(ActionType.CONCENTRATE))
    assert state.current_hand.players[1].silenced is False

    # Advance to River: Turn P1 pass, P0 pass; River P0 pass -> now P1 is last actor of River
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    MatchEngine.step(state, 0, Action(ActionType.PASS))
    MatchEngine.step(state, 0, Action(ActionType.PASS))

    # P1 acting second in River -> P0 has NO future opportunity -> Silêncio MUST be illegal!
    legal_p1_river = MatchEngine.get_legal_actions(state, 1)
    assert Action(ActionType.USE_POWER, PowerId.SILENCIO) not in legal_p1_river
    avail = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state, 1)}
    assert avail[PowerId.SILENCIO].available is False
    assert "oportunidade futura" in (avail[PowerId.SILENCIO].disabled_reason or "").lower()


def test_espelho_copies_last_power_respects_cost_and_blocks_recursion():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.OLHO_ARCANO, PowerId.ESPELHO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.ESPELHO, PowerId.TRANSMUTACAO, PowerId.PRESSAGIO],
        match_seed=88,
        starting_player=0,
    )
    h = state.current_hand

    # Flop P0 uses Olho Arcano (cost 1) on P1 slot 0
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.OLHO_ARCANO, target_slot=0))
    assert 0 in h.players[0].known_opponent_slots

    # Flop P1 can use Espelho copying Olho Arcano -> effective cost = max(2, 1) = 2!
    avail_p1 = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state, 1)}
    assert avail_p1[PowerId.ESPELHO].available is True
    assert avail_p1[PowerId.ESPELHO].copied_power_id == PowerId.OLHO_ARCANO
    assert avail_p1[PowerId.ESPELHO].effective_cost == 2

    MatchEngine.step(state, 1, Action(ActionType.USE_POWER, PowerId.ESPELHO, target_slot=1))
    assert h.players[1].arcana == 2  # Paid 2!
    assert 1 in h.players[1].known_opponent_slots
    assert h.players[1].focus == 1  # Copied Olho Arcano's Focus effect!
    # Crucially, P1's last_non_mirror_power is still None, so P0 CANNOT mirror P1's Espelho!
    assert h.players[1].last_non_mirror_power is None

    # Turn: P1 passes, P0 checks Espelho -> unavailable (cannot recursively copy Espelho!)
    MatchEngine.step(state, 1, Action(ActionType.PASS))
    avail_p0 = {pa.power_id: pa for pa in MatchEngine.get_power_availability(state, 0)}
    assert avail_p0[PowerId.ESPELHO].available is False


def test_oraculo_swap_invalidates_opponent_predictions_ach002():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.ORACULO, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO],
        p1_powers=[PowerId.PRESSAGIO, PowerId.SILENCIO, PowerId.ESCUDO_ARCANO],
        match_seed=177,
        starting_player=1,
    )
    h = state.current_hand
    orig_top0, orig_top1 = h.deck[0], h.deck[1]

    # P1 uses Pressagio and learns orig_top0, then passes Flop
    MatchEngine.step(state, 1, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    assert MatchEngine.get_authorized_view(state, 1).deck_predictions[0].card == orig_top0
    MatchEngine.step(state, 1, Action(ActionType.PASS))

    # P0 casts Oraculo and swaps top 2 cards -> P1's stale offset-0 prediction MUST be invalidated!
    # Also verify P1's event sink receives invalidated_prediction=True while P0's sink does NOT leak P1's secret prediction!
    sink_p0: list[dict] = []
    sink_p1: list[dict] = []
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.ORACULO), event_sink=sink_p0, event_viewer_id=0)
    MatchEngine.step(
        state,
        0,
        Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=1),
        event_sink=sink_p1,
        event_viewer_id=1,
    )
    # Turn card dealt right after Oraculo finishes Flop -> Turn card MUST be orig_top1, River top MUST be orig_top0
    assert h.phase == Phase.TURN
    assert h.community[3] == orig_top1
    assert h.deck[0] == orig_top0
    assert MatchEngine.get_authorized_view(state, 1).deck_predictions == ()
    assert [p.card for p in MatchEngine.get_authorized_view(state, 0).deck_predictions] == [orig_top0]
    assert any(ev.get("invalidated_prediction") is True for ev in sink_p1)
    assert all(not ev.get("invalidated_prediction") for ev in sink_p0)


def test_focus_cap_log_known_by_opponent_and_reaction_origin_ach003_ach004_ach005_ach008():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.PRESSAGIO, PowerId.OLHO_ARCANO, PowerId.ESPELHO],
        p1_powers=[PowerId.REESCREVER_DESTINO, PowerId.ANCORA, PowerId.OLHO_ARCANO],
        match_seed=309,
        starting_player=0,
    )
    # P0 gains Focus via Pressagio, then casts Olho Arcano on P1 slot 0 while Focus is already 1/1
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    assert state.current_hand.players[0].focus == 1
    sink: list[dict] = []
    MatchEngine.step(
        state,
        0,
        Action(ActionType.USE_POWER, PowerId.OLHO_ARCANO, target_slot=0),
        event_sink=sink,
        event_viewer_id=0,
    )
    # ACH-005: Focus already at 1/1 -> log says max reached & event reports focus_capped=True
    assert any("1/1" in entry.message for entry in state.public_log)
    assert any(ev.get("focus_capped") is True for ev in sink)
    # ACH-004: P1's authorized view now tells P1 that slot 0 is known by opponent!
    assert MatchEngine.get_authorized_view(state, 1).my_known_by_opponent_slots == (0,)
    # ACH-003: public log clearly identifies target side
    assert any("Adversário" in entry.message for entry in state.public_log)

    # Fresh match to verify Espelho(Reescrever Destino) reaction origin & REACT_PASS cost telemetry (ACH-006/ACH-008)
    state2 = MatchEngine.create_match(
        p0_powers=[PowerId.ESPELHO, PowerId.TRANSMUTACAO, PowerId.PRESSAGIO],
        p1_powers=[PowerId.REESCREVER_DESTINO, PowerId.ANCORA, PowerId.OLHO_ARCANO],
        match_seed=310,
        starting_player=0,
    )
    # Flop (P0 first): P0 pass, P1 concentrates (+1 Arcana -> 5) -> Turn starts with P1 first!
    MatchEngine.step(state2, 0, Action(ActionType.PASS))
    MatchEngine.step(state2, 1, Action(ActionType.CONCENTRATE))
    assert state2.current_hand.phase == Phase.TURN
    # Turn: P1 uses Reescrever Destino (cost 3 -> 2 Arcana left, plenty for Ancora cost 2!), then P0 passes -> River starts!
    MatchEngine.step(state2, 1, Action(ActionType.USE_POWER, PowerId.REESCREVER_DESTINO, target_slot=0))
    MatchEngine.step(state2, 0, Action(ActionType.PASS))
    assert state2.current_hand.phase == Phase.RIVER
    assert MatchEngine.get_decision_context(state2) == (0, DecisionType.NORMAL)
    # P0 opens River by mirroring Reescrever Destino on slot 1 BEFORE P1 acts -> opens Ancora reaction window for P1!
    MatchEngine.step(state2, 0, Action(ActionType.USE_POWER, PowerId.ESPELHO, target_slot=1))
    assert MatchEngine.get_decision_context(state2) == (1, DecisionType.REACTION)
    v1 = MatchEngine.get_authorized_view(state2, 1)
    assert v1.pending_reaction_source_power == PowerId.ESPELHO
    assert v1.pending_reaction_power == PowerId.REESCREVER_DESTINO

    # ACH-006: REACT_PASS records non-null cost_paid on the resolved power event!
    sink_p1: list[dict] = []
    MatchEngine.step(state2, 1, Action(ActionType.REACT_PASS), event_sink=sink_p1, event_viewer_id=1)
    resolved = [ev for ev in sink_p1 if ev.get("kind") == "power_resolved"]
    assert len(resolved) >= 1
    assert resolved[0]["cost_paid"] is not None
    assert resolved[0]["cost_paid"] > 0

