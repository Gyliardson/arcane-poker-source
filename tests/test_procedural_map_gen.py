"""Tests for Checkpoint 02: Procedural map generation across 200 seeds, Acts 1-5 & Chronicle I."""

from arcane_poker.progression.map_generator import (
    build_chronicle_act_map,
    generate_procedural_act_map,
    validate_generated_act_map,
)
from arcane_poker.progression.models import NodeKind


def test_procedural_generation_200_seeds_acts_1_to_3_and_deep_acts():
    signatures_act1 = set()
    for i in range(200):
        seed = 10_000 + i * 97
        for act in (1, 2, 3):
            m = generate_procedural_act_map(seed, act)
            validate_generated_act_map(m)
            assert m.is_procedural is True
            assert len(m.nodes) in (12, 13)
            assert len(m.entry_node_ids) == 2
            if act == 1:
                sig = tuple((n.kind.value, n.next_node_ids) for n in m.nodes)
                signatures_act1.add(sig)

    # Strong structural & node-type variety across seeds
    assert len(signatures_act1) >= 120

    # Deep acts (unbounded continuity: Act 4, 5, 6) work cleanly
    for act in (4, 5, 6):
        m = generate_procedural_act_map(77777, act)
        validate_generated_act_map(m)
        assert m.act_number == act


def test_procedural_determinism_and_act_variety():
    m_a = generate_procedural_act_map(424242, 1)
    m_b = generate_procedural_act_map(424242, 1)
    assert m_a.to_storage_dict() == m_b.to_storage_dict()

    m_act2 = generate_procedural_act_map(424242, 2)
    m_act3 = generate_procedural_act_map(424242, 3)
    assert m_a.domain_theme == "emerald"
    assert m_act2.domain_theme == "amber"
    assert m_act3.domain_theme == "amethyst"
    assert [n.kind for n in m_a.nodes] != [n.kind for n in m_act2.nodes] or m_a.map_seed != m_act2.map_seed


def test_chronicle_1_handcrafted_map_integrity():
    c1 = build_chronicle_act_map("chronicle_1")
    c1.validate_graph()
    assert c1.is_procedural is False
    assert len(c1.nodes) == 9
    assert c1.entry_node_ids == ("c1_gate",)
    assert c1.boss_node_id == "c1_guardian"
    kinds = {n.kind for n in c1.nodes}
    assert {NodeKind.DUEL, NodeKind.PREPARATION, NodeKind.EVENT, NodeKind.MERCHANT, NodeKind.ELITE, NodeKind.SANCTUARY, NodeKind.RELIC, NodeKind.BOSS} <= kinds
