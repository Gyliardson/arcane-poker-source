import random
from dataclasses import replace

import pytest

from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A
from arcane_poker.engine.cards import Card, Suit
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.enemies import pick_enemy_for_node
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES
from arcane_poker.progression.models import NodeKind
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, compile_seat_modifiers

CONFIG = resolve_power_condition(GRIMOIRE_CONDITION)
WARD = (P.ANCORA, P.ESCUDO_ARCANO, P.CATALISADOR, P.TRANSMUTACAO, P.SILENCIO, P.ORACULO)


def test_guardian_catalog_has_six_abilities_with_persisted_formations():
    ids = set()
    for act in (1, 2, 3):
        used = set()
        for _ in range(2):
            boss = pick_enemy_for_node(random.Random(11), act=act, node_kind=NodeKind.BOSS, used_enemy_ids=used)
            ids.add(boss.guardian_ability)
            assert boss.to_public_dict()["guardian_ability"]["counterplay"]
    assert ids == set(GUARDIAN_ABILITIES)


@pytest.mark.parametrize("ability,cast,artifacts,expected_arcana", [
    ("bastiao", Action(A.USE_POWER, P.ESCUDO_ARCANO, target_slot=0), (), 1),
    ("lente", Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0), ("lente_astral",), 2),
    ("sacrificio", Action(A.USE_POWER, P.PACTO_ARCANO, target_slot=0), (), 1),
])
def test_guaranteed_ability_triggers_have_authorized_snapshots_and_replay(ability, cast, artifacts, expected_arcana):
    kit = (cast.power_id, P.PRESSAGIO, P.ESCOLHA_ARCANA, P.ORACULO, P.REESCREVER_DESTINO, P.ANCORA)
    mods = (DEFAULT_SEAT_MODIFIERS, replace(compile_seat_modifiers(artifacts), guardian_ability=ability))
    match = E.create_match(CONFIG, WARD, kit, 40, starting_player=1, seat_modifiers=mods)
    sink = []
    E.step(match, 1, cast, sink, 0)
    [event] = [e for e in serialize_authorized_step_events(sink) if e["kind"] == "guardian_ability"]
    assert event["arcana_after"] - event["arcana_before"] == expected_arcana
    assert event["snapshot"]["opponent"]["guardian_ready"] is False
    assert event["new_card"] is None and event["snapshot"]["private_intel"]["deck_predictions"] == []
    replay = E.replay_match(CONFIG, WARD, kit, 40, 1, "random_free", match.action_trace, seat_modifiers=mods)
    assert replay == match
    match.assert_invariants()


@pytest.mark.parametrize("blocked", [False, True])
def test_fenda_only_rewards_a_successful_swap(blocked):
    kit = (P.TRANSPOSICAO_ARCANA, P.PRESSAGIO, P.REESCREVER_DESTINO, P.ORACULO, P.ANCORA, P.DISSIPACAO)
    mods = (replace(DEFAULT_SEAT_MODIFIERS, guardian_ability="fenda"), DEFAULT_SEAT_MODIFIERS)
    match = E.create_match(CONFIG, kit, WARD, 40, starting_player=0, seat_modifiers=mods)
    h = match.current_hand
    while h.phase_index < 2:
        actor, _ = E.get_decision_context(match)
        E.step(match, actor, Action(A.PASS))
    original = h.community[0]
    swap = next(a for a in E.get_legal_actions(match, 0)
                if a.power_id == P.TRANSPOSICAO_ARCANA and a.target_slot == 0
                and Card(original.rank, Suit(a.secondary_index)) in h.deck)
    E.step(match, 0, swap)
    reactions = E.get_legal_actions(match, 1)
    E.step(match, 1, next(a for a in reactions if a.power_id == P.ANCORA) if blocked else Action(A.REACT_PASS))
    assert (h.community[0] == original) == blocked
    assert h.players[0].guardian_ability_spent == (not blocked)
    assert h.telemetry[0].guardian_activations == int(not blocked)
    match.assert_invariants()


def test_ultimo_grao_rewards_comeback_once_per_hand():
    mods = (replace(DEFAULT_SEAT_MODIFIERS, guardian_ability="ampulheta"), DEFAULT_SEAT_MODIFIERS)
    match = E.create_match(CONFIG, WARD, WARD, 40, starting_player=0, seat_modifiers=mods)
    player = match.current_hand.players[0]
    player.arcana, player.focus = 2, 1
    match.scores[:] = [0, 1]
    E.step(match, 0, Action(A.CONCENTRATE))
    assert player.arcana == 2 + CONFIG.concentrate_gain + 1
    assert player.guardian_ability_spent
    assert match.current_hand.telemetry[0].guardian_activations == 1


def test_fio_recolhido_requires_an_opponent_effect():
    kit = (P.DISSIPACAO, P.ESCUDO_ARCANO, P.TRANSMUTACAO, P.ORACULO, P.ANCORA, P.REESCREVER_DESTINO)
    mods = (replace(DEFAULT_SEAT_MODIFIERS, guardian_ability="tear"), DEFAULT_SEAT_MODIFIERS)
    match = E.create_match(CONFIG, kit, WARD, 40, starting_player=1, seat_modifiers=mods)
    E.step(match, 1, Action(A.USE_POWER, P.CATALISADOR))
    while E.get_decision_context(match)[0] != 0 or match.current_hand.phase_index < 1:
        actor, _ = E.get_decision_context(match)
        E.step(match, actor, Action(A.PASS))
    dispel = next(a for a in E.get_legal_actions(match, 0) if a.power_id == P.DISSIPACAO)
    E.step(match, 0, dispel)
    assert match.current_hand.players[1].catalyst is None
    assert match.current_hand.telemetry[0].guardian_activations == 1
