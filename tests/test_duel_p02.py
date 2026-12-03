from dataclasses import replace
import random

from fastapi.testclient import TestClient
import pytest

from arcane_poker.api.app import create_app
from arcane_poker.config.balance import PowerId
from arcane_poker.engine.actions import Action, ActionType, IllegalActionError
from arcane_poker.lab import LabHeuristicPolicy, LabMatchEngine as Engine, LabSessionManager, resolve_variant_config
from arcane_poker.lab.scenarios import materialize_hand_cards


POWERS = (PowerId.PRESSAGIO, PowerId.ESCOLHA_ARCANA, PowerId.ESCUDO_ARCANO)
OPPONENT = (PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO, PowerId.PRESSAGIO)


def create(seed=40, **overrides):
    rules = {"hands_to_win_match": 3, "arcana_recovery": 3, "concentrate_mode": "spend_focus"}
    rules.update(overrides)
    return Engine.create_match(resolve_variant_config("hybrid_5p_6c", **rules), POWERS, OPPONENT, seed)


def step(state, action_type, power_id=None):
    actor, _ = Engine.get_decision_context(state)
    action = next(a for a in Engine.get_legal_actions(state, actor) if a.type == action_type and a.power_id == power_id)
    Engine.step(state, actor, action)


def pass_to_showdown(state):
    while not state.current_hand.finished:
        step(state, ActionType.PASS)


def test_md5_allows_a_comeback_from_zero_two_with_three_equal_wins():
    state = create()
    for expected in [(0, 1), (0, 2), (1, 2), (2, 2), (3, 2)]:
        pass_to_showdown(state)
        assert tuple(state.scores) == expected
        if expected != (3, 2):
            assert state.awaiting_next_hand and not state.is_finished
            Engine.start_next_hand(state)
    assert state.is_finished and state.winner == 0 and not state.awaiting_next_hand
    for hand in state.hand_history:
        for evaluation in (hand.p0_eval, hand.p1_eval):
            assert len(evaluation.used_private_cards) == 2
            assert len(evaluation.used_community_cards) == 3
    with pytest.raises(IllegalActionError):
        Engine.start_next_hand(state)


@pytest.mark.parametrize(("first_seed", "starting_score"), [(213, (0, 0)), (1, (0, 1)), (6, (1, 0))])
def test_ties_award_no_wins_and_cap_never_assigns_a_winner(monkeypatch, first_seed, starting_score):
    # Use a real tied 2+3 deal after the opening hand.
    def tie_deals(config, match_seed, hand_number, scenario):
        return materialize_hand_cards(config, match_seed if hand_number == 0 else 213, 0, scenario)

    monkeypatch.setattr("arcane_poker.lab.engine.materialize_hand_cards", tie_deals)
    state = create(first_seed)
    for hand in range(8):
        pass_to_showdown(state)
        assert tuple(state.scores) == starting_score
        if hand < 7:
            assert state.awaiting_next_hand
            Engine.start_next_hand(state)
    assert state.is_finished and state.winner is None
    assert "terminou empatado" in state.public_log[-1].message


@pytest.mark.parametrize("banker", [0, 1])
def test_arcana_recovery_symmetric_and_only_arcana_carries(banker):
    state = Engine.create_match(create().config, POWERS, POWERS, 40, starting_player=banker)
    spender = 1 - banker
    step(state, ActionType.CONCENTRATE)
    step(state, ActionType.USE_POWER, PowerId.PRESSAGIO)
    step(state, ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA)
    step(state, ActionType.CHOOSE_ESCOLHA_ARCANA)
    step(state, ActionType.USE_POWER, PowerId.ESCUDO_ARCANO)
    step(state, ActionType.USE_POWER, PowerId.ESCOLHA_ARCANA)
    step(state, ActionType.CHOOSE_ESCOLHA_ARCANA)
    pass_to_showdown(state)
    ended = state.current_hand
    assert ended.players[banker].arcana == 2 and ended.players[spender].arcana == 0
    assert ended.players[spender].shielded_slots
    sink = []
    Engine.start_next_hand(state, event_sink=sink, event_viewer_id=banker)
    assert sink[0]["snapshot"]["arcana_refill"] == {
        "me": {"carried": 2, "recovered": 3}, "opponent": {"carried": 0, "recovered": 3},
    }
    assert state.current_hand.players[banker].arcana == 5
    assert state.current_hand.players[spender].arcana == 3
    for player in state.current_hand.players:
        assert not (player.focus or player.shielded_slots or player.silenced or player.known_deck_positions or player.used_powers)
    view = Engine.get_authorized_view(state, banker)
    assert view.my_hand[2] is None and view.opp_hand_visible == (None, None, None)
    with pytest.raises(IllegalActionError):
        Engine.start_next_hand(state)
    assert state.current_hand.players[spender].arcana == 3


@pytest.mark.parametrize("mode", ["once", "capacity", "spend_focus"])
def test_concentrate_capacity_reuse_and_focus_opportunity(mode):
    state = create(concentrate_mode=mode)
    step(state, ActionType.CONCENTRATE)
    step(state, ActionType.PASS)
    step(state, ActionType.PASS)
    assert Action(ActionType.CONCENTRATE) not in Engine.get_legal_actions(state, 0)
    step(state, ActionType.USE_POWER, PowerId.PRESSAGIO)
    assert state.current_hand.players[0].focus == 1
    if mode == "once":
        assert Action(ActionType.CONCENTRATE) not in Engine.get_legal_actions(state, 0)
        return
    step(state, ActionType.CONCENTRATE)
    assert state.current_hand.players[0].arcana == 5
    assert state.current_hand.players[0].focus == (0 if mode == "spend_focus" else 1)
    assert state.current_hand.telemetry[0].concentrate_count == 2


def test_cap_clamps_recovery_and_reset_variant_starts_fresh():
    for recovery, expected in [(3, 5), (None, 4)]:
        state = create(arcana_recovery=recovery)
        pass_to_showdown(state)
        Engine.start_next_hand(state)
        assert [p.arcana for p in state.current_hand.players] == [expected, expected]
        if recovery is not None:
            assert [t.arcana_recovered for t in state.current_hand.telemetry] == [1, 1]


def test_save_immediately_after_deal_restores_hand_even_without_actions(tmp_path):
    session = LabSessionManager(tmp_path)
    session.start_session({"seed": 40, "hands_to_win_match": 3, "arcana_recovery": 3, "opponent_policy_id": "passive"})
    for hand in range(2):
        while not session.active_match.awaiting_next_hand:
            session.submit_action({"type": "pass"})
        session.start_next_hand(hand)
    saved = session.build_payload()["match"]
    assert saved["hand_number"] == 2 and saved["me"]["arcana"] == 5
    assert not session.active_match.current_hand.telemetry[0].actions_by_phase
    resumed = LabSessionManager(tmp_path)
    assert resumed.build_payload()["match"] == saved
    with pytest.raises(IllegalActionError):
        resumed.start_next_hand(1)
    assert resumed.active_match.current_hand.players[0].arcana == 5


def test_heuristic_can_prioritize_intervention_when_facing_elimination():
    policy = LabHeuristicPolicy()
    for seed in range(1, 50):
        state = Engine.create_match(create().config, (PowerId.ESCOLHA_ARCANA,), POWERS, seed)
        for _ in range(8):
            step(state, ActionType.PASS)
        view = Engine.get_authorized_view(state, 0)
        ordinary = policy.select_action(view, random.Random(1), deterministic=True)
        decisive = policy.select_action(replace(view, scores=(0, 2)), random.Random(1), deterministic=True)
        if ordinary.type == ActionType.PASS and decisive.type == ActionType.USE_POWER:
            assert decisive in view.legal_actions
            break
    else:
        pytest.fail("Nenhuma mudança de decisão sob risco de eliminação.")


def test_duel_api_is_canonical_and_leaves_historical_save_intact(tmp_path):
    lab_dir = tmp_path / "lab_p01"
    app = create_app(data_dir=tmp_path, lab_data_dir=lab_dir)
    client = TestClient(app)
    old = client.post("/api/lab/start", json={"seed": 40, "single_use_powers_per_hand": True}).json()
    old_path = lab_dir / "active_lab_session.json"
    old_bytes = old_path.read_bytes()
    started = client.post("/api/duel/start", json={"seed": 40, "hands_to_win_match": 1, "arcana_recovery": 0}).json()
    assert started["variant"]["hands_to_win_match"] == 3
    assert started["variant"]["arcana_recovery"] == 3
    assert started["variant"]["concentrate_mode"] == "spend_focus"
    assert started["variant"]["max_powers_per_hand"] is None
    assert not started["variant"]["single_use_powers_per_hand"]
    assert old_path.read_bytes() == old_bytes
    assert client.get("/api/lab/session").json()["match"] == old["match"]
    assert client.get("/api/duel/session").json()["match"] == started["match"]
    action = {"type": "pass"}
    played = client.post("/api/duel/action", json=action).json()
    assert any(ev["actor_is_me"] is False for ev in played["step_events"])
    resumed_app = create_app(data_dir=tmp_path, lab_data_dir=lab_dir)
    assert resumed_app.state.duel_session._ai_rng.getstate() == app.state.duel_session._ai_rng.getstate()
    resumed = TestClient(resumed_app)
    assert resumed.get("/api/duel/session").json()["match"] == played["match"]
    assert resumed.post("/api/duel/action", json=action).json() == client.post("/api/duel/action", json=action).json()
