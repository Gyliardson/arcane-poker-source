"""Versioned grimoire decisions, authorized views, and recovery."""

import random

from fastapi.testclient import TestClient
import pytest

from arcane_poker.api.app import create_app
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType, IllegalActionError
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.power_catalog import GRIMOIRE, GRIMOIRE_CONDITION, GRIMOIRE_LEGACY_CD2
from arcane_poker.lab.scenarios import materialize_hand_cards
from arcane_poker.lab.session import LabSessionConfig
from arcane_poker.lab.variants import resolve_power_condition


RULES = resolve_power_condition(GRIMOIRE_CONDITION)
LEGACY_RULES = resolve_power_condition(GRIMOIRE_LEGACY_CD2)
FORMATION = GRIMOIRE.example
PASS = Action(ActionType.PASS)


def finish_hand(state):
    while not (state.is_finished or state.awaiting_next_hand):
        actor, _ = E.get_decision_context(state)
        E.step(state, actor, PASS)


def test_independent_confirmation_replay_and_per_hand_adaptation():
    state = E.create_match(RULES, FORMATION, FORMATION, 40)
    E.step(state, 0, Action(ActionType.USE_POWER, P.PRESSAGIO))
    finish_hand(state)
    before = E.get_authorized_view(state, 1).to_dict()
    assert not E.confirm_grimoire(state, 0, 0, P.ORACULO)
    assert E.get_authorized_view(state, 1).to_dict() == before
    partial = E.replay_match(RULES, FORMATION, FORMATION, 40, 0, 'random_free', state.action_trace, 0)
    assert E.get_authorized_view(partial, 0).grimoire['confirmed_reserve'] == P.ORACULO.value
    assert E.confirm_grimoire(state, 1, 0, None)
    assert state.equipped_powers[0] == (*FORMATION[:3], P.ORACULO)
    assert not E.confirm_grimoire(state, 0, 0, P.ORACULO)
    with pytest.raises(IllegalActionError):
        E.confirm_grimoire(state, 0, 0, P.ANCORA)
    view = E.get_authorized_view(state, 1)
    assert view.opp_power_history == ((P.PRESSAGIO, 0),)
    assert not view.opp_used_powers
    finish_hand(state)
    # Homologated P03 rule: adaptable slot can be swapped again immediately after hand 1
    assert E.get_authorized_view(state, 0).grimoire['can_swap']
    assert E.get_authorized_view(state, 0).grimoire['adaptation_min_hands'] == 1
    E.confirm_grimoire(state, 0, 1, P.ANCORA)
    E.confirm_grimoire(state, 1, 1, None)
    assert state.equipped_powers[0] == (*FORMATION[:3], P.ANCORA)
    restored = E.replay_match(RULES, FORMATION, FORMATION, 40, 0, 'random_free', state.action_trace)
    assert restored == state


def test_legacy_two_hand_cooldown_preserved():
    state = E.create_match(LEGACY_RULES, FORMATION, FORMATION, 40)
    finish_hand(state)
    E.confirm_grimoire(state, 0, 0, P.ORACULO)
    E.confirm_grimoire(state, 1, 0, None)
    finish_hand(state)
    view = E.get_authorized_view(state, 0)
    assert not view.grimoire['can_swap']
    assert view.grimoire['next_swap_hand'] == 4
    with pytest.raises(IllegalActionError):
        E.confirm_grimoire(state, 0, 1, P.ANCORA)
    E.confirm_grimoire(state, 0, 1, None)
    E.confirm_grimoire(state, 1, 1, None)
    finish_hand(state)
    if not state.is_finished:
        assert E.get_authorized_view(state, 0).grimoire['can_swap']
    legacy_cfg = LabSessionConfig(
        power_condition=GRIMOIRE_CONDITION,
        rules_version="lab-p03:4",
        p0_powers=FORMATION,
    )
    assert legacy_cfg.resolve_rules().adaptation_min_hands == 2


def test_grimoire_api_reload_and_retry(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path))
    path = '/api/grimoire'
    catalog = client.get(f'{path}/catalog').json()
    formation = list(catalog['example'])
    random.Random(40).shuffle(formation)
    data = client.post(f'{path}/start', json={'p0_powers': formation, 'opponent_policy_id': 'passive'}).json()
    assert data['match']['me']['equipped_powers'] == formation[:4]
    assert 'seed' not in data['config'] and 'opponent_powers' not in data['config']
    assert client.get('/api/powers/session').json()['active'] is False
    while not data['match']['awaiting_next_hand']:
        response = client.post(f'{path}/action', json={'type': 'pass', 'decision_token': data['decision_token']})
        assert response.status_code == 200
        data = response.json()
    command = {'hand_number': 0, 'decision_token': data['grimoire_token'], 'reserve_power': formation[4]}
    next_hand = client.post(f'{path}/next-hand', json=command)
    assert next_hand.status_code == 200
    assert next_hand.json()['match']['me']['equipped_powers'] == [*formation[:3], formation[4]]
    resumed = TestClient(create_app(data_dir=tmp_path))
    replay = resumed.post(f'{path}/next-hand', json=command)
    assert replay.status_code == 200 and replay.json()['match'] == next_hand.json()['match']
    assert resumed.post(f'{path}/next-hand', json={**command, 'reserve_power': formation[5]}).status_code == 400
    started = resumed.post(f'{path}/start', json={}).json()
    assert started['match']['me']['equipped_powers'] == formation[:4]
    assert resumed.post(f'{path}/next-hand', json=command).status_code == 400


def test_tied_hands_count_towards_adaptation_and_next_deal_is_independent(monkeypatch):
    def deals(config, match_seed, hand_number, scenario):
        return materialize_hand_cards(config, 213, 0, scenario)

    monkeypatch.setattr('arcane_poker.lab.engine.materialize_hand_cards', deals)
    swap, control = (E.create_match(RULES, FORMATION, FORMATION, 213) for _ in range(2))
    for hand in range(3):
        for state in (swap, control):
            finish_hand(state)
            assert state.hand_history[-1].winner == -1 and state.scores == [0, 0]
        # Tied hands remain immediately eligible for adaptation in homologated P03
        assert E.get_authorized_view(swap, 0).grimoire['can_swap']
        for state in (swap, control):
            E.confirm_grimoire(state, 0, hand, P.ORACULO if hand == 0 and state is swap else None)
            E.confirm_grimoire(state, 1, hand, None)
        assert swap.current_hand == control.current_hand
