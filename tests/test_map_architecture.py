"""Unit tests for Checkpoint 01: Map architecture, validation, travel rules & hidden-info sanitization."""

import pytest

from arcane_poker.config.balance import ArchetypeId, PowerId as P
from arcane_poker.progression.map_models import ActMapState, get_domain_for_act
from arcane_poker.progression.models import JourneyEnemySpec, JourneyNode, NodeKind


def _sample_enemy(eid: str, kind: NodeKind = NodeKind.DUEL) -> JourneyEnemySpec:
    return JourneyEnemySpec(
        enemy_id=eid,
        name=f"Rival {eid}",
        title="Sentinela",
        act=1,
        node_kind=kind,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.PRESSAGIO, P.OLHO_ARCANO, P.ESCUDO_ARCANO, P.TRANSMUTACAO, P.ANCORA, P.CATALISADOR),
        scouted_powers=(P.PRESSAGIO,),
        artifacts=("lente_astral",),
    )


def _sample_map() -> ActMapState:
    dom = get_domain_for_act(1)
    nodes = [
        JourneyNode("e1", 0, 1, NodeKind.DUEL, "Entrada Norte", "Combate", enemy=_sample_enemy("e1"),
                    next_node_ids=("m1", "ev1"), layer=0, lane=0, x=0.1, y=0.25),
        JourneyNode("e2", 1, 1, NodeKind.MERCHANT, "Entrada Sul", "Empório",
                    next_node_ids=("ev1",), layer=0, lane=1, x=0.1, y=0.75),
        JourneyNode("m1", 2, 1, NodeKind.MYSTERY, "Névoa Arcana", "Mistério",
                    next_node_ids=("b1",), layer=1, lane=0, x=0.5, y=0.25,
                    resolved_kind=NodeKind.ELITE, enemy=_sample_enemy("secret_elite", NodeKind.ELITE)),
        JourneyNode("ev1", 3, 1, NodeKind.EVENT, "Câmara Antiga", "Evento",
                    next_node_ids=("b1",), layer=1, lane=1, x=0.5, y=0.75, event_id="espelho_cartografico"),
        JourneyNode("b1", 4, 1, NodeKind.BOSS, "Guardião", "Chefe", enemy=_sample_enemy("b1", NodeKind.BOSS),
                    next_node_ids=(), layer=2, lane=0, x=0.9, y=0.5),
    ]
    return ActMapState(
        act_number=1,
        domain_id=dom.domain_id,
        domain_name=dom.name,
        domain_subtitle=dom.subtitle,
        domain_theme=dom.theme,
        domain_lore=dom.lore,
        domain_modifier_id=dom.modifier_id,
        domain_modifier_name=dom.modifier_name,
        domain_modifier_summary=dom.modifier_summary,
        is_procedural=True,
        map_seed=12345,
        total_layers=3,
        nodes=nodes,
        entry_node_ids=("e1", "e2"),
        boss_node_id="b1",
    )


def test_map_graph_validation_and_storage_roundtrip():
    m = _sample_map()
    m.validate_graph()

    restored = ActMapState.from_storage_dict(m.to_storage_dict())
    restored.validate_graph()
    assert restored.to_storage_dict() == m.to_storage_dict()

    # Cycle rejected
    bad_cycle = _sample_map()
    bad_cycle.nodes[2].next_node_ids = ("e1",)
    with pytest.raises(ValueError, match="retrocesso"):
        bad_cycle.validate_graph()

    # Missing target rejected
    bad_target = _sample_map()
    bad_target.nodes[0].next_node_ids = ("nao_existe",)
    with pytest.raises(ValueError, match="inexistente"):
        bad_target.validate_graph()

    # Orphan node rejected
    bad_orphan = _sample_map()
    bad_orphan.nodes.append(
        JourneyNode("orphan", 5, 1, NodeKind.RELIC, "Órfão", "Sem entrada", next_node_ids=("b1",), layer=1, lane=2)
    )
    with pytest.raises(ValueError, match="órfão"):
        bad_orphan.validate_graph()


def test_travel_rules_and_information_sanitization():
    m = _sample_map()
    assert set(m.get_available_next_node_ids()) == {"e1", "e2"}
    assert m.can_travel_to("e1") is True
    assert m.can_travel_to("b1") is False

    # Before entering e1: b1 is distant combat (type_only -> enemy hidden), m1 is Mystery (veiled)
    pub0 = m.to_public_dict()
    by_id0 = {n["node_id"]: n for n in pub0["nodes"]}
    assert by_id0["e1"]["enemy"] is not None  # available entry node is revealed
    assert by_id0["b1"]["enemy"] is None      # distant boss dossier hidden until adjacent/revealed
    assert by_id0["m1"]["kind"] == "mystery"  # resolved_kind NOT leaked!
    assert by_id0["m1"]["enemy"] is None

    # Enter e1 (unresolved) -> cannot travel elsewhere until e1 completed
    m.current_node_id = "e1"
    m.visited_path.append("e1")
    assert m.get_available_next_node_ids() == ()
    assert m.can_travel_to("m1") is False

    # Complete e1 -> m1 and ev1 available; e2 locked; m1 STILL veiled until stepped on or revealed
    m.completed_node_ids.append("e1")
    assert set(m.get_available_next_node_ids()) == {"m1", "ev1"}
    assert m.can_travel_to("e1") is False  # cannot revisit completed node
    assert m.can_travel_to("e2") is False  # locked sibling branch
    pub1 = m.to_public_dict()
    by_id1 = {n["node_id"]: n for n in pub1["nodes"]}
    assert by_id1["e2"]["status"] == "locked"
    assert by_id1["m1"]["kind"] == "mystery"

    # Reveal all nodes (cartographic mirror) -> m1 & b1 reveal full details
    m.reveal_all_nodes()
    pub2 = m.to_public_dict()
    by_id2 = {n["node_id"]: n for n in pub2["nodes"]}
    assert by_id2["m1"]["kind"] == "elite"
    assert by_id2["b1"]["enemy"] is not None


def test_unbounded_act_domains_cycle_cleanly():
    assert get_domain_for_act(1).theme == "emerald"
    assert get_domain_for_act(2).theme == "amber"
    assert get_domain_for_act(3).theme == "amethyst"
    assert get_domain_for_act(4).theme == "emerald"
    assert get_domain_for_act(7).theme == "emerald"
