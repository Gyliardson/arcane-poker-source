"""Spell reuse through the same action masks, costs and step path used by both seats."""

from dataclasses import replace
import json
import random

import pytest
from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine import Action, ActionType as A, DecisionType, IllegalActionError
from arcane_poker.lab import LabHeuristicPolicy, LabMatchEngine as Engine, resolve_variant_config
from arcane_poker.lab.session import LabSessionManager


PASS = Action(A.PASS)


def cast(power, slot=None, index=None):
    return Action(A.USE_POWER, power, target_slot=slot, secondary_index=index)


def match(loadouts, *, starter=0, budget=4, variant="hybrid_5p_6c", scenario="random_free", **limits):
    cfg = resolve_variant_config(variant, **limits)
    # Use extra resources only in effect-isolation tests for powers costing >5 in two casts.
    if budget != cfg.starting_arcana:
        cfg = replace(cfg, starting_arcana=budget, max_arcana=max(budget, cfg.max_arcana))
    return Engine.create_match(cfg, *loadouts, match_seed=41101, starting_player=starter, scenario_id=scenario)


def advance_to(state, actor, phase):
    while state.current_hand.phase_index < phase or Engine.get_decision_context(state)[0] != actor:
        current, decision = Engine.get_decision_context(state)
        assert decision == DecisionType.NORMAL and state.current_hand.phase_index <= phase
        Engine.step(state, current, PASS)


@pytest.mark.parametrize("seat", [0, 1])
@pytest.mark.parametrize("variant", ["hybrid_4p_5c", "hybrid_5p_6c"])
def test_concentrate_and_repeat_pressagio_transmutation(variant, seat):
    loadout = (P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO)
    state = match((loadout, loadout), starter=seat, variant=variant)
    hand = state.current_hand
    player = hand.players[seat]
    events = []
    Engine.step(state, seat, Action(A.CONCENTRATE))
    assert player.arcana == 5

    # Two pairs at one Arcana per cast. In the five-phase variant, leave the second pair for Destino.
    last_phase = len(state.config.phases) - 1
    for phase in (1, last_phase):
        advance_to(state, seat, phase)
        if phase == last_phase:
            assert player.arcana == 2
        assert (cast(P.TRANSMUTACAO, 2) in Engine.get_legal_actions(state, seat)) == (phase >= 2)
        top = hand.deck[0]
        Engine.step(state, seat, cast(P.PRESSAGIO), events, seat)
        assert Engine.get_decision_context(state) == (seat, DecisionType.NORMAL)
        assert cast(P.PRESSAGIO) not in Engine.get_legal_actions(state, seat)
        with pytest.raises(IllegalActionError):
            Engine.step(state, seat, cast(P.PRESSAGIO))
        assert [(pred.offset_from_top, pred.card) for pred in Engine.get_authorized_view(state, seat).deck_predictions] == [(0, top)]
        assert not Engine.get_authorized_view(state, 1 - seat).deck_predictions
        Engine.step(state, seat, cast(P.TRANSMUTACAO, 0), events, seat)
        assert player.hand[0] == top and player.focus == 0
        assert not Engine.get_authorized_view(state, seat).deck_predictions
        if phase == 1:
            advance_to(state, seat, 2)
            Engine.step(state, seat, cast(P.ESCUDO_ARCANO, 1))

    if not hand.finished:
        actor, _ = Engine.get_decision_context(state)
        Engine.step(state, actor, PASS)
    assert hand.finished and not hand.pending_effect and not hand.pending_choice
    assert player.arcana == 0 and player.powers_used_this_hand == 5
    assert len(player.discarded_private) == 2
    assert [e["cost_paid"] for e in events if e["kind"] == "power_resolved"] == [1, 1, 1, 1]
    power_logs = [line for line in state.public_log if line.power_id in (P.PRESSAGIO, P.TRANSMUTACAO)]
    assert len(power_logs) == len({line.seq for line in power_logs}) == 4
    record = state.hand_telemetry_records[seat]
    assert record["repeat_casts"] == 2 and record["arcana_spent"] == 5
    assert record["concentrate_enabled_extra_cast"] is True


def test_arcana_blocks_second_transmutation_even_with_focus():
    powers = (P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO)
    state = match((powers, powers))
    Engine.step(state, 0, cast(P.PRESSAGIO))
    Engine.step(state, 0, cast(P.TRANSMUTACAO, 0))
    advance_to(state, 0, 1)
    Engine.step(state, 0, cast(P.ESCUDO_ARCANO, 1))
    advance_to(state, 0, 2)
    Engine.step(state, 0, cast(P.PRESSAGIO))
    avail = next(p for p in Engine.get_power_availability(state, 0) if p.power_id == P.TRANSMUTACAO)
    assert not avail.available and avail.effective_cost == 1
    assert "Arcana insuficiente" in avail.disabled_reason


@pytest.mark.parametrize("power, phases, targets, cost", [
    (P.ESCOLHA_ARCANA, (1, 2), (None, None), 3),
    (P.REESCREVER_DESTINO, (1, 2), (0, 0), 3),
    (P.ECO_DO_PASSADO, (1, 2), (0, 0), 2),
    (P.OLHO_ARCANO, (0, 1), (0, 1), 1),
    (P.ORACULO, (0, 1), (None, None), 3),
    (P.DESORIENTAR, (0, 1), (0, 0), 3),
    (P.ESCUDO_ARCANO, (0, 1), (0, 1), 1),
    (P.ANCORA, (0, 1), (0, 1), 2),
])
def test_repeat_powers_resolve_again_against_current_targets(power, phases, targets, cost):
    state = match(((power, P.TRANSMUTACAO), (P.PRESSAGIO,)), budget=6)
    hand = state.current_hand
    player, opponent = hand.players
    events = []
    if power == P.ECO_DO_PASSADO:
        assert cast(power, 0, 0) not in Engine.get_legal_actions(state, 0)
        Engine.step(state, 0, cast(P.TRANSMUTACAO, 0))
    initial_arcana = player.arcana

    for i, (phase, slot) in enumerate(zip(phases, targets, strict=True)):
        advance_to(state, 0, phase)
        top_two = tuple(hand.deck[:2])
        if i == 1 and power in (P.ANCORA, P.ESCUDO_ARCANO, P.OLHO_ARCANO):
            assert cast(power, 0) not in Engine.get_legal_actions(state, 0)
        if power in (P.DESORIENTAR, P.OLHO_ARCANO):
            assert cast(power, 2) not in Engine.get_legal_actions(state, 0)
        discarded = tuple(player.discarded_private)
        old_slot = player.hand[0]

        Engine.step(state, 0, cast(power, slot, 0 if power == P.ECO_DO_PASSADO else None), events, 1)
        if power in (P.ESCOLHA_ARCANA, P.ORACULO):
            player_view = Engine.get_authorized_view(state, 0)
            assert player_view.pending_choice_cards == top_two
            assert Engine.get_authorized_view(state, 1).pending_choice_cards is None
            assert all(a.type != A.USE_POWER for a in player_view.legal_actions)
            choice = (Action(A.CHOOSE_ESCOLHA_ARCANA, target_slot=0, secondary_index=i)
                      if power == P.ESCOLHA_ARCANA else Action(A.CHOOSE_ORACULO_ORDER, secondary_index=1))
            Engine.step(state, 0, choice, events, 1)
            assert hand.pending_choice is None
            if power == P.ESCOLHA_ARCANA:
                assert player.hand[0] == top_two[i] and top_two[1 - i] in hand.public_discard
            else:
                for pred in Engine.get_authorized_view(state, 0).deck_predictions:
                    assert pred.card == hand.deck[pred.offset_from_top]
        elif power == P.ECO_DO_PASSADO:
            assert player.hand[0] == discarded[0] and player.discarded_private == [old_slot]
        elif power == P.REESCREVER_DESTINO:
            assert hand.community[0] == top_two[0]
        elif power == P.DESORIENTAR:
            assert opponent.hand[0] == top_two[0]
        elif power == P.OLHO_ARCANO:
            assert player.known_opponent_slots[slot] == opponent.hand[slot] and player.focus == 1
        elif power == P.ESCUDO_ARCANO:
            assert player.shielded_slots == set(targets[:i + 1])
        elif power == P.ANCORA:
            assert hand.anchored_community_slots == set(targets[:i + 1])
        assert player.arcana == initial_arcana - (i + 1) * cost
    casts = [e for e in events if e.get("power_id") == power.value and e.get("cost_paid") is not None]
    assert len(casts) == 2
    if power in (P.ECO_DO_PASSADO, P.OLHO_ARCANO, P.ORACULO, P.ESCOLHA_ARCANA):
        assert all(event.get("new_card") is None for event in events if event.get("power_id") == power.value)


@pytest.mark.parametrize("attack, ward, first_phase", [
    (P.OLHO_ARCANO, P.ESCUDO_ARCANO, 0),
    (P.REESCREVER_DESTINO, P.ANCORA, 1),
])
def test_reuse_reaction_consumes_opportunity_and_only_charges_once(attack, ward, first_phase):
    state = match(((attack,), (ward,)), starter=first_phase, budget=6)
    hand = state.current_hand
    events = []
    for slot in (0, 1):
        phase = first_phase + slot * 2
        advance_to(state, 0, phase)
        Engine.step(state, 0, cast(attack, slot), events, 1)
        assert Engine.get_decision_context(state) == (1, DecisionType.REACTION)
        Engine.step(state, 1, Action(A.REACT_POWER, ward, target_slot=slot), events, 1)
        assert hand.pending_effect is None and hand.phase_index == phase + 1
        assert slot in (hand.players[1].shielded_slots if ward == P.ESCUDO_ARCANO else hand.anchored_community_slots)
    blocked = [e for e in events if e["kind"] == "reaction_blocked"]
    assert len(blocked) == 2
    assert hand.players[1].arcana == 6 - len(blocked) * blocked[0]["cost_paid"]
    assert all(e.get("new_card") is None for e in blocked)


@pytest.mark.parametrize("attack, ward", [(P.OLHO_ARCANO, P.ESCUDO_ARCANO), (P.REESCREVER_DESTINO, P.ANCORA)])
def test_restored_individual_limit_blocks_reaction_after_proactive_ward(attack, ward):
    state = match(((attack,), (ward,)), starter=1, single_use_powers_per_hand=True)
    Engine.step(state, 1, cast(ward, 0))
    advance_to(state, 0, 1)
    Engine.step(state, 0, cast(attack, 1))
    assert state.current_hand.pending_effect is None
    assert Engine.get_decision_context(state) == (1, DecisionType.NORMAL)


def test_mirror_reuse_recomputes_copy_cost_and_action_type():
    state = match(((P.ESPELHO,), (P.ESCUDO_ARCANO, P.PRESSAGIO)), starter=1)
    hand = state.current_hand
    assert cast(P.ESPELHO) not in Engine.get_legal_actions(state, 0)
    Engine.step(state, 1, cast(P.ESCUDO_ARCANO, 0))
    Engine.step(state, 0, cast(P.ESPELHO, 1))
    advance_to(state, 1, 2)
    Engine.step(state, 1, cast(P.PRESSAGIO))
    Engine.step(state, 1, PASS)
    assert cast(P.ESPELHO) in Engine.get_legal_actions(state, 0)
    Engine.step(state, 0, cast(P.ESPELHO))
    assert Engine.get_decision_context(state) == (0, DecisionType.NORMAL)
    assert hand.players[0].arcana == 0 and hand.players[0].focus == 1
    assert hand.players[0].shielded_slots == {1}
    assert hand.players[0].last_non_mirror_power is None
    assert [e.effective_power_id for e in state.public_log if e.power_id == P.ESPELHO] == [P.ESCUDO_ARCANO, P.PRESSAGIO]


def test_silence_can_be_reapplied_after_expiry_and_opponent_can_use_same_grimoire():
    state = match(((P.SILENCIO,), (P.ESCUDO_ARCANO,)), starter=1)
    Engine.step(state, 1, cast(P.ESCUDO_ARCANO, 0))
    Engine.step(state, 0, cast(P.SILENCIO))
    assert state.current_hand.players[1].silenced
    advance_to(state, 1, 1)
    assert all(a.type != A.USE_POWER for a in Engine.get_legal_actions(state, 1))
    Engine.step(state, 1, PASS)
    assert not state.current_hand.players[1].silenced
    advance_to(state, 0, 2)
    Engine.step(state, 0, cast(P.SILENCIO))
    assert state.current_hand.players[1].silenced
    assert state.current_hand.players[0].arcana == 0


def test_heuristic_reuses_shield_on_new_threat_using_only_authorized_view():
    state = match(((P.ESCUDO_ARCANO,), (P.OLHO_ARCANO,)), starter=1, scenario="strong_start_interference")
    policy = LabHeuristicPolicy()
    for slot in (0, 1):
        advance_to(state, 1, slot * 2)
        Engine.step(state, 1, cast(P.OLHO_ARCANO, slot))
        view = Engine.get_authorized_view(state, 0)
        action = policy.select_action(view, random.Random(0), deterministic=True)
        assert action == Action(A.REACT_POWER, P.ESCUDO_ARCANO, target_slot=slot)
        Engine.step(state, 0, action)


def test_limits_api_and_p01_replay_compatibility(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path / "stable", lab_data_dir=tmp_path / "lab"))
    config = {"scenario_id": "spellcasting_freedom", "opponent_policy_id": "passive"}
    for variant, cap, single_use, expected in (
        ("hybrid_5p_6c", 2, True, (2, True)),
        ("hybrid_5p_6c", None, True, (None, True)),
        ("hybrid_5p_6c", None, False, (None, False)),
        ("hybrid_5p_6c", 2, False, (2, False)),
        ("original_control", None, False, (2, True)),
    ):
        response = client.post("/api/lab/start", json={
            **config, "variant_id": variant, "max_powers_per_hand": cap, "single_use_powers_per_hand": single_use,
        })
        assert response.is_success
        payload = response.json()
        for obj in (payload["variant"], payload["match"]):
            assert (obj["max_powers_per_hand"], obj["single_use_powers_per_hand"]) == expected
        restored = LabSessionManager(tmp_path / "lab")
        assert restored.active_match.config.single_use_powers_per_hand == expected[1]
    assert client.post("/api/lab/start", json={**config, "single_use_powers_per_hand": "false"}).status_code == 422

    assert client.post("/api/lab/start", json=config).json()["variant"]["single_use_powers_per_hand"] is False
    assert client.post("/api/lab/action", json=cast(P.PRESSAGIO).to_dict()).is_success
    active_file = tmp_path / "lab" / "active_lab_session.json"
    stored = json.loads(active_file.read_text(encoding="utf-8"))
    del stored["config"]["single_use_powers_per_hand"]
    active_file.write_text(json.dumps(stored), encoding="utf-8")
    legacy = LabSessionManager(tmp_path / "lab")
    assert legacy.active_match.config.single_use_powers_per_hand is True
    legacy.submit_action(PASS.to_dict())
    pressagio = next(p for p in Engine.get_power_availability(legacy.active_match, 0) if p.power_id == P.PRESSAGIO)
    assert not pressagio.available and "Já utilizado" in pressagio.disabled_reason
    assert legacy.restart_session()["variant"]["single_use_powers_per_hand"] is True
