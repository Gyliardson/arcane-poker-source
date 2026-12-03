"""P03.2A rules, historical replay, and viewer noninterference."""

import hashlib
import json
from pathlib import Path
import random

from fastapi.testclient import TestClient
import pytest

from arcane_poker.api.app import create_app
from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import ALL_POWER_IDS, PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A, DecisionType, IllegalActionError
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.power_catalog import CONDITIONS
from arcane_poker.lab.variants import resolve_power_condition, resolve_variant_config
from arcane_poker.lab.policies import LabStrategicPolicy


PASS = Action(A.PASS)
DECLINE = Action(A.REACT_PASS)
LEGACY_TRIO = (P.ORACULO, P.ANCORA, P.TRANSMUTACAO)


def cast(power, slot=None):
    return Action(A.USE_POWER, power, target_slot=slot)


def start(condition, kit, rival=LEGACY_TRIO, *, seat=0, seed=40):
    kits = (kit, rival) if seat == 0 else (rival, kit)
    return E.create_match(resolve_power_condition(condition), *kits, seed, seat)


def pass_to(state, phase=None):
    while not (state.awaiting_next_hand or state.is_finished):
        if phase is not None and state.current_hand.phase_index == phase:
            return
        actor, decision = E.get_decision_context(state)
        E.step(state, actor, DECLINE if decision == DecisionType.REACTION else PASS)


def replay(state):
    return E.replay_match(
        state.config, *state.equipped_powers, state.match_seed, state.starting_player,
        state.scenario_id, state.action_trace, state.hand_number,
    )


def test_frozen_p02_replay():
    fixture = json.loads((Path(__file__).parent / "fixtures/p02-replay-ef2301f.json").read_text())
    config = resolve_variant_config(
        "hybrid_5p_6c", hands_to_win_match=3, arcana_recovery=3, concentrate_mode="spend_focus",
    )
    state = E.replay_match(
        config, *[tuple(map(P, kit)) for kit in fixture["powers"]], fixture["seed"], 0,
        "random_free", fixture["trace"],
    )
    assert state.scores == fixture["scores"] and state.winner == fixture["winner"]
    for key, rows in (("hands", state.hand_history), ("log", state.public_log)):
        content = json.dumps([row.to_dict() for row in rows], ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        assert hashlib.sha256(content.encode()).hexdigest() == fixture[key + "_sha256"]
    assert len(ALL_POWER_IDS) == 12
    with pytest.raises(ValueError):
        E.create_match(config, (P.INVESTIDA_ARCANA,), LEGACY_TRIO, 40)


@pytest.mark.parametrize("seat", (0, 1))
@pytest.mark.parametrize("option", (0, 1, 2))
def test_investida_physical_deck_predictions_and_single_payment(seat, option):
    state = start("investida", (P.INVESTIDA_ARCANA, P.PRESSAGIO), seat=seat)
    h = state.current_hand
    viewer, rival = h.players[seat], h.players[1 - seat]
    old_deck, old_card = h.deck.copy(), viewer.hand[0]
    old_cursor = h.deck_cursor
    rival.known_deck_positions.update({old_cursor + i: old_deck[i] for i in (0, 1, 2)})
    E.step(state, seat, cast(P.PRESSAGIO))
    with pytest.raises(IllegalActionError):
        E.step(state, seat, cast(P.INVESTIDA_ARCANA, 2))
    ev = []
    E.step(state, seat, cast(P.INVESTIDA_ARCANA, 0), ev, 1 - seat)
    assert viewer.arcana == 1 and viewer.focus == 1 and h.deck == old_deck
    assert viewer.powers_used_this_hand == 2
    assert E.get_authorized_view(state, seat).pending_choice_cards == tuple(old_deck[:2])
    assert E.get_authorized_view(state, seat).pending_choice_target_slot == 0
    assert ev[0]["snapshot"]["private_intel"]["pending_choice_cards"] is None
    assert ev[0]["snapshot"]["private_intel"]["pending_choice_target_slot"] is None
    with pytest.raises(IllegalActionError):
        E.step(state, seat, Action(A.CHOOSE_INVESTIDA, target_slot=1, secondary_index=0))
    E.step(state, seat, Action(A.CHOOSE_INVESTIDA, secondary_index=option), ev, 1 - seat)
    assert viewer.arcana == 1 and viewer.powers_used_this_hand == 2
    assert ev[-1]["new_card"] is None and ev[-1]["old_card"] is None
    if option < 2:
        assert h.deck == [card for index, card in enumerate(old_deck) if index != option]
        assert viewer.hand[0] == old_deck[option] and viewer.discarded_private == [old_card]
        assert h.deck_cursor == old_cursor + 1
        assert rival.known_deck_positions == {old_cursor + 2: old_deck[2]}
        assert viewer.known_deck_positions == {h.deck_cursor: h.deck[0]}
    else:
        assert h.deck == old_deck and viewer.hand[0] == old_card
        assert h.deck_cursor == old_cursor and viewer.discarded_private == []
        assert viewer.known_deck_positions == {old_cursor: old_deck[0], old_cursor + 1: old_deck[1]}
    state.assert_invariants()


@pytest.mark.parametrize("seat", (0, 1))
@pytest.mark.parametrize("threat,ward,phase", ((P.OLHO_ARCANO, P.ESCUDO_ARCANO, 0), (P.REESCREVER_DESTINO, P.ANCORA, 1)))
@pytest.mark.parametrize("blocked", (False, True))
def test_reaction_metamorphic_no_ward_vs_decline_or_unpayable(seat, threat, ward, phase, blocked):
    outputs = []
    for equip in (False, True):
        starting = (seat + phase) % 2
        kits = ((threat,), (ward if equip else P.ORACULO,))
        if seat == 1:
            kits = kits[::-1]
        state = E.create_match(resolve_power_condition("control"), *kits, 40, starting)
        if phase:
            pass_to(state, phase)
        h = state.current_hand
        if blocked:
            h.players[1 - seat].arcana = 0
        if equip:
            # Vary hidden data without changing the attacker's observation.
            h.players[1 - seat].hand[1], h.deck[-1] = h.deck[-1], h.players[1 - seat].hand[1]
            state.match_seed = 99887766
        events = []
        before = E.get_authorized_view(state, seat).to_dict()
        E.step(state, seat, cast(threat, 0), events, seat)
        defender = E.get_authorized_view(state, 1 - seat)
        assert defender.pending_reaction_allowed_power == (ward if equip and not blocked else None)
        assert any(action.type == A.REACT_POWER for action in defender.legal_actions) == (equip and not blocked)
        assert not E.get_authorized_view(state, seat).pending_reaction_allowed_power
        E.step(state, 1 - seat, DECLINE, events, seat)
        outputs.append((before, serialize_authorized_step_events(events, seat), E.get_authorized_view(state, seat).to_dict()))
    assert outputs[0] == outputs[1]


def test_investida_second_and_first_are_indistinguishable_until_a_public_reveal():
    outputs = []
    for index in (0, 1):
        state = start("investida", (P.INVESTIDA_ARCANA,))
        events = []
        E.step(state, 0, cast(P.INVESTIDA_ARCANA, 0), events, 1)
        E.step(state, 0, Action(A.CHOOSE_INVESTIDA, secondary_index=index), events, 1)
        outputs.append(serialize_authorized_step_events(events, 1))
    assert outputs[0] == outputs[1]


@pytest.mark.parametrize("seat", (0, 1))
def test_catalisador_focus_then_cancel_and_second_distinct_phase(seat):
    state = start("catalisador", (P.CATALISADOR, P.TRANSMUTACAO, P.REESCREVER_DESTINO), (P.ANCORA,), seat=seat)
    h = state.current_hand
    player, enemy = h.players[seat], h.players[1 - seat]
    E.step(state, seat, cast(P.CATALISADOR))
    assert player.catalyst.charges == 2
    pass_to(state, 1)
    E.step(state, 1 - seat, PASS)
    player.focus = 1
    first = next(a for a in E.get_power_availability(state, seat) if a.power_id == P.TRANSMUTACAO)
    assert first.effective_cost == 1 and first.focus_discounted and not first.catalyst_discounted
    E.step(state, seat, cast(P.TRANSMUTACAO, 0))
    assert player.focus == 0 and player.catalyst.charges == 2
    assert h.phase_index == 2
    E.step(state, seat, cast(P.REESCREVER_DESTINO, 0))
    assert player.arcana == 0 and player.catalyst.charges == 1
    E.step(state, 1 - seat, Action(A.REACT_POWER, P.ANCORA, target_slot=0))
    assert enemy.arcana == 2 and player.catalyst.charges == 1
    assert h.telemetry[seat].catalyst_discounts == 1
    E.step(state, 1 - seat, PASS)
    E.step(state, seat, Action(A.CONCENTRATE))
    E.step(state, seat, cast(P.TRANSMUTACAO, 1))
    assert player.catalyst is None and h.telemetry[seat].catalyst_discounts == 2


@pytest.mark.parametrize("uses", (0, 1, 2))
def test_catalisador_expiration_silence_and_replay(uses):
    state = start("catalisador", (P.CATALISADOR, P.ORACULO, P.TRANSMUTACAO), (P.SILENCIO,))
    E.step(state, 0, cast(P.CATALISADOR))
    E.step(state, 1, cast(P.SILENCIO))
    E.step(state, 1, PASS)
    assert not next(a for a in E.get_power_availability(state, 0) if a.power_id == P.TRANSMUTACAO).available
    E.step(state, 0, Action(A.CONCENTRATE))
    for phase in (2, 3):
        if phase == 3:
            E.step(state, 1, PASS)
        if phase - 2 < uses:
            pid = P.ORACULO if phase == 2 else P.TRANSMUTACAO
            E.step(state, 0, cast(pid, 0 if pid == P.TRANSMUTACAO else None))
            if pid == P.ORACULO:
                E.step(state, 0, Action(A.CHOOSE_ORACULO_ORDER, secondary_index=0))
        else:
            E.step(state, 0, PASS)
        if phase == 2:
            E.step(state, 1, PASS)
    pass_to(state)
    assert state.current_hand.players[0].catalyst is None
    assert state.hand_telemetry_records[0]["catalyst_discounts"] == uses
    assert replay(state) == state
    E.start_next_hand(state)
    assert state.current_hand.players[0].catalyst is None


@pytest.mark.parametrize("condition,oracle,anchor", (("control", 3, 2), ("ancora_1", 3, 1), ("oraculo_2", 2, 2)))
def test_cost_conditions_are_isolated(condition, oracle, anchor):
    state = start(condition, LEGACY_TRIO)
    prices = {a.power_id: a.effective_cost for a in E.get_power_availability(state, 0)}
    assert prices[P.ORACULO] == oracle and prices[P.ANCORA] == anchor


def test_secret_api_resume_rejects_stale_action_and_telemetry_is_viewer_only(tmp_path):
    def post(client, payload, action):
        return client.post("/api/powers/action", json={**action, "decision_token": payload["decision_token"]})
    with TestClient(create_app(data_dir=tmp_path)) as client:
        secret = client.post("/api/powers/start", json={"power_condition": "investida", "opponent_policy_id": "passive"}).json()
        assert "seed" not in secret["config"] and secret["scenario"] is None
        assert client.post("/api/powers/start", json={"seed": 40}).status_code == 400
        pending = post(client, secret, cast(P.INVESTIDA_ARCANA, 0).to_dict()).json()
        assert pending["match"]["me"]["arcana"] == 2
        assert len(pending["match"]["private_intel"]["pending_choice_cards"]) == 2
        assert post(client, secret, cast(P.INVESTIDA_ARCANA, 0).to_dict()).status_code == 400
        assert not client.get("/api/lab/session").json()["active"]
        assert not client.get("/api/duel/session").json()["active"]

    with TestClient(create_app(data_dir=tmp_path)) as reload:
        restored = reload.get("/api/powers/session").json()
        assert restored["match"] == pending["match"]
        choice = Action(A.CHOOSE_INVESTIDA, secondary_index=2).to_dict()
        advanced = post(reload, restored, choice).json()
        assert advanced["match"]["me"]["arcana"] == 2
        while not advanced["match"]["awaiting_next_hand"]:
            advanced = post(reload, advanced, PASS.to_dict()).json()
        assert len(advanced["match_telemetry"]) == 1
        assert advanced["match_telemetry"][0]["investida_choice"] == 2
        assert "match_seed" not in json.dumps(advanced)
        assert post(reload, restored, choice).status_code == 400
        assert reload.get("/api/powers/session").json()["match"] == advanced["match"]
        opened = reload.post("/api/powers/start", json={"seed": 40, "open_reproduction": True}).json()
        assert opened["config"]["seed"] == 40 and opened["config"]["open_reproduction"]


def test_experimental_fuzz_and_replay():
    for seed in range(48):
        condition = tuple(CONDITIONS)[seed % len(CONDITIONS)]
        rng = random.Random(seed)
        kit = CONDITIONS[condition].example
        state = start(condition, kit, tuple(rng.sample(ALL_POWER_IDS, 3)), seat=seed % 2, seed=seed)
        actions = 0
        while not state.is_finished:
            if state.awaiting_next_hand:
                E.start_next_hand(state)
            actor, _ = E.get_decision_context(state)
            authorized = E.get_authorized_view(state, actor)
            action = rng.choice(authorized.legal_actions)
            if seed % 4 == 0:
                action = LabStrategicPolicy().select_action(authorized, rng)
            E.step(state, actor, action)
            assert E.get_authorized_view(state, 1 - actor).pending_choice_cards is None or (
                state.current_hand.pending_choice.actor_id == 1 - actor
            )
            actions += 1
            assert actions <= 8 * 32
        assert len(state.hand_history) <= 8 and state == replay(state)

def test_catalisador_is_not_shared_with_mirror_and_new_powers_are_not_copiable():
    state = start("aberturas", (P.CATALISADOR, P.ESPELHO), (P.CATALISADOR, P.ORACULO))
    h = state.current_hand
    E.step(state, 0, cast(P.CATALISADOR))
    E.step(state, 1, cast(P.CATALISADOR))
    unavailable = next(a for a in E.get_power_availability(state, 0) if a.power_id == P.ESPELHO)
    assert unavailable.copied_power_id is None and not unavailable.available
    E.step(state, 1, cast(P.ORACULO))
    E.step(state, 1, Action(A.CHOOSE_ORACULO_ORDER, secondary_index=0))
    available = next(a for a in E.get_power_availability(state, 0) if a.power_id == P.ESPELHO)
    assert available.copied_power_id == P.ORACULO
    assert available.effective_cost == 3 and not available.catalyst_discounted
    E.step(state, 0, cast(P.ESPELHO))
    E.step(state, 0, Action(A.CHOOSE_ORACULO_ORDER, secondary_index=0))
    assert h.players[0].arcana == 0 and h.players[0].catalyst.charges == 2
    assert h.players[1].catalyst.charges == 1


def test_oraculo_keep_or_swap_does_not_disclose_the_choice_through_predictions():
    outputs = []
    for choice in (0, 1):
        state = start("control", (P.ORACULO,), (P.PRESSAGIO,))
        h = state.current_hand
        h.players[1].known_deck_positions[h.deck_cursor] = h.deck[0]
        E.step(state, 0, cast(P.ORACULO))
        events = []
        E.step(state, 0, Action(A.CHOOSE_ORACULO_ORDER, secondary_index=choice), events, 1)
        assert E.get_authorized_view(state, 1).deck_predictions == ()
        outputs.append(serialize_authorized_step_events(events, 1))
    assert outputs[0] == outputs[1]


def test_failed_experimental_save_rolls_back_a_paid_action(tmp_path, monkeypatch):
    from arcane_poker.lab import session as session_module

    with TestClient(create_app(data_dir=tmp_path), raise_server_exceptions=False) as client:
        response = client.post("/api/powers/start", json={"power_condition": "investida", "opponent_policy_id": "passive"})
        assert response.status_code == 200
        started = response.json()
        action = {**cast(P.INVESTIDA_ARCANA, 0).to_dict(), "decision_token": started["decision_token"]}

        def fail_write(*args):
            raise OSError("simulated write failure")

        with monkeypatch.context() as fault:
            fault.setattr(session_module, "_atomic_write_json", fail_write)
            assert client.post("/api/powers/action", json=action).status_code == 500
        assert client.get("/api/powers/session").json()["match"] == started["match"]
        restored = client.post("/api/powers/action", json=action)
        assert restored.status_code == 200
        assert restored.json()["match"]["me"]["arcana"] == 2
