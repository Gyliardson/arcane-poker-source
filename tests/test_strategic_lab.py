"""Comprehensive validation suite for Strategic Gameplay Lab (Prototype 01)."""

from __future__ import annotations

import copy
import hashlib
import json
import random
from itertools import combinations

from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import ALL_POWER_IDS, MatchModifierId, PowerId
from arcane_poker.engine import Action, ActionType, DecisionType, MatchEngine
from arcane_poker.engine.cards import STANDARD_DECK, Card, verify_deck_partition
from arcane_poker.engine.evaluator import HandCategory, evaluate_hand
from arcane_poker.lab import (
    LAB_SCENARIOS,
    LAB_VARIANTS,
    ORDERED_SCENARIO_IDS,
    ORDERED_VARIANT_IDS,
    LabHeuristicPolicy,
    LabMatchEngine,
    LabRandomPolicy,
    compare_lab_hands,
    evaluate_exact_2_plus_3,
    resolve_variant_config,
)


def _brute_force_2_plus_3(private_cards, community_cards):
    best = None
    for p_pair in combinations(private_cards, 2):
        for c_triple in combinations(community_cards, 3):
            ev = evaluate_hand(p_pair + c_triple)
            if best is None or ev.score_tuple > best.score_tuple:
                best = ev
    return best


def test_evaluator_2_plus_3_matches_brute_force_and_edge_cases():
    # Edge cases: <3 community cards returns None
    p = [Card.from_code("AS"), Card.from_code("KS"), Card.from_code("2D")]
    assert evaluate_exact_2_plus_3(p, [Card.from_code("QS"), Card.from_code("JS")]) is None

    # Board-only Royal Flush CANNOT be used in 2+3!
    board_royal = [
        Card.from_code("TS"),
        Card.from_code("JS"),
        Card.from_code("QS"),
        Card.from_code("KS"),
        Card.from_code("AS"),
        Card.from_code("2D"),
    ]
    ev_p0 = evaluate_exact_2_plus_3(
        [Card.from_code("AD"), Card.from_code("KD"), Card.from_code("8H")],
        board_royal,
        sealed_slot_index=2,
    )
    assert ev_p0 is not None
    assert ev_p0.category == HandCategory.STRAIGHT  # A-K-Q-J-T broadway, NOT board Royal Flush
    assert len(ev_p0.used_private_cards) == 2
    assert len(ev_p0.used_community_cards) == 3
    assert len(ev_p0.unused_private_cards) == 1
    assert ev_p0.unused_private_cards[0].code == "8H"

    # Wheel straight A-2-3-4-5 under 2+3
    ev_wheel = evaluate_exact_2_plus_3(
        [Card.from_code("AH"), Card.from_code("2C"), Card.from_code("9D")],
        [Card.from_code("3S"), Card.from_code("4D"), Card.from_code("5H"), Card.from_code("KC"), Card.from_code("QD")],
        sealed_slot_index=2,
    )
    assert ev_wheel is not None
    assert ev_wheel.category == HandCategory.STRAIGHT
    assert ev_wheel.evaluation.tiebreakers == (5,)
    assert ev_wheel.sealed_card_used is False

    # 1,000 random deals (both 3/5 and 3/6) verified against independent brute-force
    rng = random.Random(20261124)
    for i in range(1000):
        sample = rng.sample(STANDARD_DECK, 9)
        priv = sample[:3]
        comm = sample[3 : 8 if i % 2 == 0 else 9]
        got = evaluate_exact_2_plus_3(priv, comm, sealed_slot_index=2)
        bf = _brute_force_2_plus_3(priv, comm)
        assert got is not None and bf is not None
        assert got.score_tuple == bf.score_tuple
        assert len(got.used_private_cards) == 2
        assert len(got.used_community_cards) == 3
        assert len(got.unused_private_cards) == 1
        assert {c.id for c in got.used_private_cards}.issubset({c.id for c in priv})
        assert {c.id for c in got.used_community_cards}.issubset({c.id for c in comm})


def test_original_control_matches_production_engine_parity():
    cfg = resolve_variant_config("original_control")
    pol_lab = LabRandomPolicy()
    for seed in range(100, 125):
        p0 = [PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO]
        p1 = [PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.ANCORA]
        prod = MatchEngine.create_match(p0, p1, seed, starting_player=seed % 2, modifier_id=MatchModifierId.NONE)
        lab = LabMatchEngine.create_match(cfg, p0, p1, seed, starting_player=seed % 2, scenario_id="random_free")

        rng_p = random.Random(seed ^ 0x999)
        rng_l = random.Random(seed ^ 0x999)
        while not prod.is_finished:
            if prod.awaiting_next_hand:
                MatchEngine.start_next_hand(prod)
                LabMatchEngine.start_next_hand(lab)
            ap_p, dt_p = MatchEngine.get_decision_context(prod)
            ap_l, dt_l = LabMatchEngine.get_decision_context(lab)
            assert (ap_p, dt_p) == (ap_l, dt_l)
            vp = MatchEngine.get_authorized_view(prod, ap_p)
            vl = LabMatchEngine.get_authorized_view(lab, ap_l)
            assert [c.id for c in vp.my_hand] == [c.id for c in vl.my_hand if c is not None]
            assert [c.id for c in vp.community] == [c.id for c in vl.community]
            assert [a.to_dict() for a in vp.legal_actions] == [a.to_dict() for a in vl.legal_actions]
            act = rng_p.choice(vp.legal_actions)
            _ = rng_l.choice(vl.legal_actions)
            MatchEngine.step(prod, ap_p, act)
            LabMatchEngine.step(lab, ap_l, act)

        assert prod.winner == lab.winner
        assert prod.scores == lab.scores


def test_all_variants_fuzz_invariants_determinism_and_double_reveal():
    heur = LabHeuristicPolicy()
    rand_pol = LabRandomPolicy()

    for vid in ORDERED_VARIANT_IDS:
        cfg = resolve_variant_config(vid)
        for trial in range(15):
            seed = 5000 + trial
            rng_p = random.Random(seed)
            p0 = tuple(rng_p.sample(list(ALL_POWER_IDS), 3))
            p1 = tuple(rng_p.sample(list(ALL_POWER_IDS), 3))
            st = LabMatchEngine.create_match(cfg, p0, p1, seed, starting_player=trial % 2)
            step_count = 0
            while not st.is_finished:
                if st.awaiting_next_hand:
                    LabMatchEngine.start_next_hand(st)
                actor, _ = LabMatchEngine.get_decision_context(st)
                assert actor in (0, 1)
                view = LabMatchEngine.get_authorized_view(st, actor)
                pol = heur if (actor == 0 or trial % 2 == 0) else rand_pol
                act = pol.select_action(view, rng_p, deterministic=False)
                LabMatchEngine.step(st, actor, act)
                st.assert_invariants()
                step_count += 1
                assert step_count < 250, f"Possible non-terminating loop in {vid}"

            replayed = LabMatchEngine.replay_match(
                cfg, p0, p1, seed, starting_player=trial % 2, scenario_id="random_free", action_trace=st.action_trace
            )
            assert replayed.winner == st.winner
            assert replayed.scores == st.scores
            assert len(replayed.hand_history) == len(st.hand_history)

    # Verify double reveal in hybrid_4p_6c_double (2 -> 4 -> 5 -> 6)
    cfg_dbl = resolve_variant_config("hybrid_4p_6c_double")
    st_dbl = LabMatchEngine.create_match(
        cfg_dbl,
        [PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO],
        [PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.ANCORA],
        match_seed=4242,
    )
    assert len(st_dbl.current_hand.community) == 2
    sink = []
    LabMatchEngine.step(st_dbl, 0, Action(ActionType.PASS), event_sink=sink, event_viewer_id=0)
    LabMatchEngine.step(st_dbl, 1, Action(ActionType.PASS), event_sink=sink, event_viewer_id=0)
    assert st_dbl.current_hand.phase_index == 1
    assert len(st_dbl.current_hand.community) == 4
    adv_evs = [e for e in sink if e["kind"] == "phase_advance"]
    assert len(adv_evs) == 1 and len(adv_evs[0]["revealed_cards"]) == 2


def test_sealed_card_zero_leakage_metamorphic_invariants():
    cfg = resolve_variant_config("hybrid_5p_6c")
    p0_pow = [PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO]
    p1_pow = [PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO, PowerId.ESCOLHA_ARCANA]
    base = LabMatchEngine.create_match(cfg, p0_pow, p1_pow, match_seed=7777, starting_player=0)

    # Dealt sealed card identity must remain fixed until reveal
    dealt_p0_sealed = base.current_hand.players[0].hand[2]
    dealt_p1_sealed = base.current_hand.players[1].hand[2]

    # Build mutated world swapping BOTH sealed cards + deeper deck (after future board cards)
    mut = copy.deepcopy(base)
    hm = mut.current_hand
    hm.players[0].hand[2], hm.deck[10] = hm.deck[10], hm.players[0].hand[2]
    hm.players[1].hand[2], hm.deck[11] = hm.deck[11], hm.players[1].hand[2]
    hm.deck[4:] = list(reversed(hm.deck[4:]))
    mut.assert_invariants()

    heur = LabHeuristicPolicy()
    for seat in (0, 1):
        vb = LabMatchEngine.get_authorized_view(base, seat)
        vm = LabMatchEngine.get_authorized_view(mut, seat)
        assert vb.to_dict() == vm.to_dict()
        assert vb.my_hand[2] is None
        assert vb.my_sealed_slots == (2,)
        assert vb.opp_sealed_slots == (2,)
        assert vb.my_current_eval is None
        # Closed sealed slot 2 must NOT be targetable by common powers!
        for act in vb.legal_actions:
            if act.type == ActionType.USE_POWER and act.target_slot is not None and act.power_id in (
                PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO
            ):
                assert act.target_slot in (0, 1)
        assert heur.select_action(vb, random.Random(1), deterministic=True) == heur.select_action(
            vm, random.Random(1), deterministic=True
        )

    # Advance through Despertar & Revelação -> enter Convergência where Sealed Card opens for owner only!
    sink_base: list[dict] = []
    sink_mut: list[dict] = []
    for _ in range(2):  # 2 phases x 2 players = 4 passes -> Convergência
        for actor in (0, 1) if base.current_hand.first_actor_of_phase() == 0 else (1, 0):
            LabMatchEngine.step(base, actor, Action(ActionType.PASS), event_sink=sink_base, event_viewer_id=0)
            LabMatchEngine.step(mut, actor, Action(ActionType.PASS), event_sink=sink_mut, event_viewer_id=0)

    assert base.current_hand.phase_index == 2  # Convergência
    assert base.current_hand.sealed_revealed is True
    v0_after = LabMatchEngine.get_authorized_view(base, 0)
    assert v0_after.my_hand[2] == dealt_p0_sealed
    assert v0_after.my_sealed_slots == ()
    assert v0_after.opp_hand_visible == (None, None, None)

    # Sealed reveal event exposed ONLY P0's card, never P1's
    sealed_evs = [e for e in serialize_authorized_step_events(sink_base) if e["kind"] == "sealed_reveal"]
    assert len(sealed_evs) == 1
    assert sealed_evs[0]["revealed_card"]["id"] == dealt_p0_sealed.id

    # Now verify P1's newly opened slot 2 is STILL completely hidden from P0!
    mut2 = copy.deepcopy(base)
    hm2 = mut2.current_hand
    hm2.players[1].hand[2], hm2.deck[12] = hm2.deck[12], hm2.players[1].hand[2]
    hm2.deck[3:] = list(reversed(hm2.deck[3:]))
    mut2.assert_invariants()
    assert LabMatchEngine.get_authorized_view(base, 0).to_dict() == LabMatchEngine.get_authorized_view(mut2, 0).to_dict()
    assert base.current_hand.players[1].hand[2] == dealt_p1_sealed

    # Slot 2 IS now legally targetable by P0's Transmutacao
    trans_slots = {
        a.target_slot
        for a in LabMatchEngine.get_authorized_view(base, 0).legal_actions
        if a.power_id == PowerId.TRANSMUTACAO
    }
    assert trans_slots == {0, 1, 2}


def test_more_than_two_powers_concentrate_and_all_scenarios():
    # Test casting 3 powers in a single hand when global cap is removed (cap=None)
    cfg_nocap = resolve_variant_config("hybrid_5p_6c", hands_to_win_match=1)
    sc = LAB_SCENARIOS["concentrate_three_powers"]
    st = LabMatchEngine.create_match(
        cfg_nocap,
        sc.recommended_p0_powers,
        sc.recommended_opponent_powers,
        match_seed=sc.default_seed,
        starting_player=0,
        scenario_id=sc.scenario_id,
    )
    # Phase 0 (Despertar): Concentrate (+1 -> 5)
    LabMatchEngine.step(st, 0, Action(ActionType.CONCENTRATE))
    LabMatchEngine.step(st, 1, Action(ActionType.PASS))
    # Phase 1 (Revelacao, P1 opens): P1 passes; P0 uses Pressagio (cost 1 -> 4, +1 Focus), then Escolha Arcana (cost 2 -> 2)
    LabMatchEngine.step(st, 1, Action(ActionType.PASS))
    LabMatchEngine.step(st, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    LabMatchEngine.step(st, 0, Action(ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA))
    LabMatchEngine.step(st, 0, Action(ActionType.CHOOSE_ESCOLHA_ARCANA, target_slot=0, secondary_index=0))
    # Phase 2 (Convergencia, P0 opens): wait P0 has 2 Arcana; wait Reescrever costs 3 -> if P0 didn't pass, wait!
    # Verify P0 already cast 2 powers and with cap=None can cast a 3rd if affordable (e.g., with Pressagio+Transmutacao+Eco or Focus)!
    assert st.current_hand.players[0].powers_used_this_hand == 2

    # Test 3 casts directly with Pressagio (1) -> Transmutacao (1 w/ Focus) -> Eco (2) -> total cost 4!
    st3 = LabMatchEngine.create_match(
        cfg_nocap,
        (PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ECO_DO_PASSADO),
        (PowerId.ANCORA, PowerId.ESCUDO_ARCANO, PowerId.SILENCIO),
        match_seed=12345,
        starting_player=0,
    )
    LabMatchEngine.step(st3, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    LabMatchEngine.step(st3, 0, Action(ActionType.USE_POWER, PowerId.TRANSMUTACAO, target_slot=0))
    LabMatchEngine.step(st3, 1, Action(ActionType.PASS))
    # Phase 1 (Revelacao): P1 opens
    LabMatchEngine.step(st3, 1, Action(ActionType.PASS))
    LabMatchEngine.step(st3, 0, Action(ActionType.USE_POWER, PowerId.ECO_DO_PASSADO, target_slot=0, secondary_index=0))
    assert st3.current_hand.players[0].powers_used_this_hand == 3

    # With cap=2 override, 3rd power MUST be blocked!
    cfg_cap2 = resolve_variant_config("hybrid_5p_6c", max_powers_per_hand=2)
    st_cap = LabMatchEngine.create_match(
        cfg_cap2,
        (PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ECO_DO_PASSADO),
        (PowerId.ANCORA, PowerId.ESCUDO_ARCANO, PowerId.SILENCIO),
        match_seed=12345,
        starting_player=0,
    )
    LabMatchEngine.step(st_cap, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO))
    LabMatchEngine.step(st_cap, 0, Action(ActionType.USE_POWER, PowerId.TRANSMUTACAO, target_slot=0))
    LabMatchEngine.step(st_cap, 1, Action(ActionType.PASS))
    LabMatchEngine.step(st_cap, 1, Action(ActionType.PASS))
    v0_cap = LabMatchEngine.get_authorized_view(st_cap, 0)
    assert all(a.type != ActionType.USE_POWER for a in v0_cap.legal_actions)

    # All scenarios materialize cleanly across all variants without duplicate cards
    for sid in ORDERED_SCENARIO_IDS:
        sc_obj = LAB_SCENARIOS[sid]
        for vid in ORDERED_VARIANT_IDS:
            vcfg = resolve_variant_config(vid)
            m = LabMatchEngine.create_match(
                vcfg,
                sc_obj.recommended_p0_powers,
                sc_obj.recommended_opponent_powers,
                match_seed=sc_obj.default_seed,
                starting_player=sc_obj.starting_player,
                scenario_id=sid,
            )
            m.assert_invariants()

    # Verify tie_structure_contrast scenario actually ties in original_control (free) and resolves decisively in 2+3!
    sc_tie = LAB_SCENARIOS["tie_structure_contrast"]
    st_orig = LabMatchEngine.create_match(
        resolve_variant_config("original_control", hands_to_win_match=1),
        sc_tie.recommended_p0_powers, sc_tie.recommended_opponent_powers,
        match_seed=sc_tie.default_seed, scenario_id=sc_tie.scenario_id,
    )
    st_23 = LabMatchEngine.create_match(
        resolve_variant_config("hybrid_5p_6c", hands_to_win_match=1),
        sc_tie.recommended_p0_powers, sc_tie.recommended_opponent_powers,
        match_seed=sc_tie.default_seed, scenario_id=sc_tie.scenario_id,
    )
    for st_x in (st_orig, st_23):
        while not st_x.current_hand.finished:
            actor, _ = LabMatchEngine.get_decision_context(st_x)
            LabMatchEngine.step(st_x, actor, Action(ActionType.PASS))
    assert st_orig.hand_history[0].winner == -1
    assert st_23.hand_history[0].winner == 0


def test_lab_api_and_isolated_persistence(tmp_path):
    data_dir = tmp_path / "data"
    lab_dir = tmp_path / "lab_p01"
    data_dir.mkdir(parents=True, exist_ok=True)
    # Seed fake stable active_run.json and profile.json to prove Lab NEVER mutates them!
    stable_run = data_dir / "active_run.json"
    stable_prof = data_dir / "profile.json"
    stable_run.write_text('{"sentinel": "stable_run_intact"}', encoding="utf-8")
    stable_prof.write_text('{"sentinel": "stable_profile_intact"}', encoding="utf-8")
    run_sha = hashlib.sha256(stable_run.read_bytes()).hexdigest()
    prof_sha = hashlib.sha256(stable_prof.read_bytes()).hexdigest()

    app = create_app(
        data_dir=data_dir,
        checkpoint_dir=tmp_path / "ckpts",
        reports_dir=tmp_path / "reports",
        lab_data_dir=lab_dir,
    )
    client = TestClient(app)

    cat = client.get("/api/lab/catalog").json()
    assert len(cat["variants"]) == 5
    assert len(cat["scenarios"]) == 9
    assert all("recommended_opponent_powers" not in s for s in cat["scenarios"])

    started = client.post("/api/lab/start", json={
        "variant_id": "hybrid_5p_6c",
        "scenario_id": "weak_start_sealed_rescue",
        "hands_to_win_match": 1,
        "opponent_policy_id": "passive",
    }).json()
    assert started["active"] is True
    assert "opponent_powers" not in started["config"]
    assert started["match"]["phase"] == "despertar"
    assert started["match"]["me"]["sealed_slots"] == [2]
    assert started["match"]["me"]["hand"][2] is None
    assert started["match"]["me"]["current_eval"] is None

    # Play through hand to showdown
    cur = started
    while not cur["match"]["is_finished"]:
        cur = client.post("/api/lab/action", json={"type": "pass"}).json()

    assert cur["match"]["phase"] == "showdown"
    assert cur["match"]["last_hand_result"]["composition_mode"] == "exact_2_plus_3"
    assert (lab_dir / "active_lab_session.json").exists()
    assert (lab_dir / "telemetry.jsonl").exists()

    tel = client.get("/api/lab/telemetry").json()
    assert tel["total_hand_records"] == 1
    assert tel["by_variant"][0]["variant_id"] == "hybrid_5p_6c"

    # Switch variant keeps seed & scenario
    switched = client.post("/api/lab/switch-variant", json={"variant_id": "hybrid_4p_5c"}).json()
    assert switched["variant"]["variant_id"] == "hybrid_4p_5c"
    assert switched["config"]["scenario_id"] == "weak_start_sealed_rescue"

    # Stable files remained 100% untouched!
    assert hashlib.sha256(stable_run.read_bytes()).hexdigest() == run_sha
    assert hashlib.sha256(stable_prof.read_bytes()).hexdigest() == prof_sha
