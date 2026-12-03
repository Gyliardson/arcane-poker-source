"""Tests for Checkpoint 03: 10-Event Catalog, Sanctuary, Prep, Archive, preconditions & idempotency."""

import random
import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.progression.events import (
    EVENT_SPECS,
    apply_catalog_event_choice,
    generate_catalog_event,
    generate_preparation_event,
    generate_sanctuary_event,
)
from arcane_poker.progression.inventory import add_artifact, add_power_to_collection
from arcane_poker.progression.map_generator import generate_procedural_act_map
from arcane_poker.progression.models import PowerInventory, RunBuildState


def _build(fragments: int = 80) -> RunBuildState:
    starter = [P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ANCORA, P.SILENCIO]
    return RunBuildState(
        inventory=PowerInventory(collection=list(starter), grimoire=tuple(starter)),
        fragments=fragments,
    )


def test_all_10_catalog_events_plus_archive_and_sanctuary_execute_atomically():
    assert len(EVENT_SPECS) == 10
    act_map = generate_procedural_act_map(12345, 1)
    sample_node_id = act_map.nodes[2].node_id

    for idx, eid in enumerate([*EVENT_SPECS.keys(), "arquivo_dos_selos"]):
        b = _build(fragments=90)
        add_artifact(b, "lente_astral", auto_equip=True)
        add_power_to_collection(b, P.CATALISADOR)
        ev = generate_catalog_event(
            eid, b, rng=random.Random(100 + idx), lives=2, max_lives=3, node_id=sample_node_id, act_map=act_map
        )
        assert ev["event_id"] == eid
        assert len(ev["choices"]) == 3
        for c in ev["choices"]:
            assert c["gain_summary"]
            assert c["risk_summary"]
        enabled_choice = next(c for c in ev["choices"] if c["enabled"])
        res = apply_catalog_event_choice(b, ev, enabled_choice["choice_id"], lives=2, max_lives=3, act_map=act_map)
        assert res["lives"] >= 1
        b.validate()

        # Re-applying the same resolved event must fail atomically
        with pytest.raises(ValueError, match="já foi resolvido"):
            apply_catalog_event_choice(b, ev, enabled_choice["choice_id"], lives=res["lives"], max_lives=3)


def test_event_preconditions_path_alteration_and_conditional_bounty():
    act_map = generate_procedural_act_map(88888, 1)
    l1_node = next(n for n in act_map.nodes if n.layer == 1)
    b = _build(fragments=5)

    # Insufficient fragments rejected cleanly without mutation
    ev_mirror = generate_catalog_event(
        "espelho_cartografico", b, rng=random.Random(9), lives=1, max_lives=3, node_id=l1_node.node_id, act_map=act_map
    )
    with pytest.raises(ValueError, match="Fragmentos"):
        apply_catalog_event_choice(b, ev_mirror, "mirar_nevoas", lives=1, max_lives=3, act_map=act_map)
    with pytest.raises(ValueError, match="Vidas"):
        apply_catalog_event_choice(b, ev_mirror, "dobrar_atalho", lives=1, max_lives=3, act_map=act_map)
    assert b.fragments == 5

    # Open ethereal bridge adds all layer-2 nodes as outgoing edges
    b2 = _build(fragments=60)
    ev_bridge = generate_catalog_event(
        "encruzilhada_do_veu", b2, rng=random.Random(12), lives=3, max_lives=3, node_id=l1_node.node_id, act_map=act_map
    )
    apply_catalog_event_choice(b2, ev_bridge, "ponte_eterea", lives=3, max_lives=3, act_map=act_map)
    l2_ids = {n.node_id for n in act_map.nodes if n.layer == 2}
    assert l2_ids <= set(act_map.get_outgoing_ids(l1_node.node_id))

    # Conditional bounty event populates pending_bounty cleanly
    ev_tavern = generate_catalog_event(
        "taverna_dos_blefes", b2, rng=random.Random(15), lives=3, max_lives=3, node_id=l1_node.node_id, act_map=act_map
    )
    tav_res = apply_catalog_event_choice(b2, ev_tavern, "apostar_vitoria", lives=3, max_lives=3, act_map=act_map)
    assert tav_res["pending_bounty"]["win_fragments"] == 50
    assert tav_res["pending_bounty"]["loss_penalty"] == 20

    # Sanctuary & Preparation Altar
    s_ev = generate_sanctuary_event(b2, rng=random.Random(1), lives=2, max_lives=3, node_id="s1")
    assert len(s_ev["choices"]) == 3
    p_ev = generate_preparation_event(b2, rng=random.Random(2), lives=2, max_lives=3, node_id="p1")
    assert len(p_ev["choices"]) == 3
