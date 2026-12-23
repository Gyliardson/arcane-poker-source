"""Regression checks for the approved policy at the regular Journey entry points."""

import random
from dataclasses import replace

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.engine import LabLogEntry, LabMatchEngine
from arcane_poker.progression.artifacts import MAX_EQUIPPED_ARTIFACTS
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.map_generator import build_chronicle_act_map, generate_procedural_act_map
from arcane_poker.progression.models import NodeKind
from arcane_poker.progression.opponents import (
    get_calibrated_opponent,
    get_journey_opponent_policy,
    resolve_opponent_competence,
)
from r4_tactical_cases import CASES, make_position


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.id)
def test_calibrated_expert_solves_approved_positions(case):
    match = make_position(case)
    policy = get_calibrated_opponent("especialista")
    view = LabMatchEngine.get_authorized_view(match, 0)
    action = policy.select_action(view, random.Random(117), deterministic=True)
    assert action in case.expect
    LabMatchEngine.step(match, 0, action)
    match.assert_invariants()


def test_hidden_card_permutation_preserves_view_and_adaptive_choice():
    case = next(case for case in CASES if case.id == "known-investida")
    match = make_position(case)
    before = LabMatchEngine.get_authorized_view(match, 0)
    hand = match.current_hand
    hand.players[1].hand[1], hand.deck[-2] = hand.deck[-2], hand.players[1].hand[1]
    match.assert_invariants()
    after = LabMatchEngine.get_authorized_view(match, 0)
    policy = get_calibrated_opponent("especialista", "adaptacao")
    assert before == after
    assert policy.select_action(before, random.Random(1)) == policy.select_action(after, random.Random(1))


def test_reserve_choice_uses_relevant_scouting_and_observed_rival_casts():
    view = LabMatchEngine.get_authorized_view(make_position(CASES[0]), 0)
    formation = [P.PRESSAGIO, P.CATALISADOR, P.TRANSMUTACAO, P.OLHO_ARCANO, P.ESCUDO_ARCANO, P.ANCORA]
    quiet = replace(view, hand_number=3, opp_known_powers=(), public_log=(),
                    grimoire={"can_swap": True, "formation": [power.value for power in formation]})
    hostile = tuple(LabLogEntry(i, 2, "ascensao", 1, "power_resolved", "",
                                P.DESORIENTAR, P.DESORIENTAR, 0) for i in range(3))
    policy = get_calibrated_opponent("especialista", "adaptacao")
    assert policy.choose_reserve(quiet, random.Random(1)) is None
    assert policy.choose_reserve(replace(quiet, opp_known_powers=(P.PRESSAGIO,)), random.Random(1)) is None
    assert policy.choose_reserve(replace(quiet, opp_known_powers=(P.REESCREVER_DESTINO,)),
                                 random.Random(1)) == P.ANCORA
    assert policy.choose_reserve(replace(quiet, public_log=hostile), random.Random(1)) == P.ESCUDO_ARCANO
    own_casts = tuple(replace(entry, actor_id=0) for entry in hostile)
    assert policy.choose_reserve(replace(quiet, public_log=own_casts), random.Random(1)) is None


@pytest.mark.parametrize(("mode", "act", "kind", "tier"), (
    ("chronicle", 1, NodeKind.DUEL, None),
    ("chronicle", 2, NodeKind.BOSS, None),
    ("chronicle", 3, NodeKind.BOSS, "tatico"),
    ("expedition", 1, NodeKind.BOSS, None),
    ("expedition", 2, NodeKind.DUEL, "iniciante"),
    ("expedition", 2, NodeKind.BOSS, "tatico"),
    ("expedition", 3, NodeKind.DUEL, "tatico"),
    ("expedition", 3, NodeKind.BOSS, "veterano"),
    ("expedition", 24, NodeKind.BOSS, "especialista"),
    ("expedition", 400, NodeKind.DUEL, "veterano"),
))
def test_normal_journey_selects_tier_independently_of_personality(tmp_path, mode, act, kind, tier):
    manager = JourneySessionManager(tmp_path)
    act_map = (build_chronicle_act_map(f"chronicle_{act}") if mode == "chronicle"
               else generate_procedural_act_map(10, act, calibrated_encounters=True))
    node = next(node for node in act_map.nodes if node.enemy is not None and node.effective_kind == kind)
    style = node.enemy.strategy
    if tier is None:
        historical_tier = resolve_opponent_competence(mode, act, kind, node.node_id) if style else None
        assert manager._opponent_policy(mode, node) is get_journey_opponent_policy(style, historical_tier)
    else:
        assert manager._opponent_policy(mode, node) is get_calibrated_opponent(tier, style)
        for personality in ("pressao", "defesa"):
            rival = replace(node, enemy=replace(node.enemy, strategy=personality))
            assert manager._opponent_policy(mode, rival) is get_calibrated_opponent(tier, personality)


def test_echo_equipment_is_announced_bounded_and_varied():
    extra_relics = set()
    for seed in range(10, 17):
        for act in (1, 11, 12, 24, 160):
            old = generate_procedural_act_map(seed, act)
            new = generate_procedural_act_map(seed, act, calibrated_encounters=True)
            if act == 1:
                assert new == old
            assert [node.next_node_ids for node in new.nodes] == [node.next_node_ids for node in old.nodes]
            for base, candidate in zip(old.nodes, new.nodes, strict=True):
                if candidate.enemy is None:
                    continue
                enemy = candidate.enemy
                extra = set(enemy.artifacts) - set(base.enemy.artifacts)
                if extra:
                    assert act >= 12 and candidate.effective_kind != NodeKind.DUEL
                    assert len(extra) == 1 and len(enemy.artifacts) <= MAX_EQUIPPED_ARTIFACTS
                    assert extra.issubset(enemy.to_public_dict()["artifacts"])
                    extra_relics.update(extra)
                new_upgrades = set(enemy.power_upgrades) - set(base.enemy.power_upgrades)
                for power_id, _ in new_upgrades:
                    assert P(power_id) in enemy.scouted_powers
                if candidate.encounter_condition != base.encounter_condition:
                    assert act >= 10 and candidate.effective_kind == NodeKind.DUEL
    assert len(extra_relics) >= 2
