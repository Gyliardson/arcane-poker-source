"""Tests for Checkpoint 03: 10-Event Catalog, Sanctuary, Prep, Archive, preconditions & idempotency."""

import json
import random
from pathlib import Path
import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.progression.events import (
    EVENT_SPECS,
    apply_catalog_event_choice,
    generate_catalog_event,
    generate_preparation_event,
    generate_sanctuary_event,
    public_event_state,
)
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.progression.inventory import add_artifact, add_power_to_collection, apply_power_upgrade
from arcane_poker.progression.map_generator import generate_procedural_act_map
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, PowerInventory, RunBuildState
from arcane_poker.progression.upgrades import get_power_upgrade_options


def _build(fragments: int = 80) -> RunBuildState:
    starter = [P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ANCORA, P.SILENCIO]
    return RunBuildState(
        inventory=PowerInventory(collection=list(starter), grimoire=tuple(starter)),
        fragments=fragments,
    )


@pytest.mark.parametrize(("upgraded", "quoted_fragments"), [(False, 45), (True, 55)])
def test_pawn_public_quote_matches_the_applied_balance(upgraded, quoted_fragments):
    build = _build()
    pawn = P.CATALISADOR
    add_power_to_collection(build, pawn)
    if upgraded:
        upgrade = get_power_upgrade_options(pawn.value)[0]
        apply_power_upgrade(build, pawn, upgrade.upgrade_id)
    event = generate_catalog_event("balanca_do_escriba", build, rng=random.Random(23), lives=2, max_lives=3, node_id="event")
    stored = next(choice for choice in event["choices"] if choice["choice_id"] == "empenhar_feiticaria")
    view = next(choice for choice in public_event_state(event, build)["choices"] if choice["choice_id"] == stored["choice_id"])
    assert "fragments" not in stored["payload"]
    assert view["payload"]["fragments"] == quoted_fragments
    assert view["payload"]["free_rerolls"] == 1
    assert str(quoted_fragments) in view["gain_summary"]

    resolution = apply_catalog_event_choice(build, event, stored["choice_id"], lives=2, max_lives=3)
    assert resolution["result"]["fragments"] == quoted_fragments
    assert resolution["result"]["refreshes"] == 1
    assert build.fragments == 80 + quoted_fragments
    assert pawn not in build.inventory.collection


def test_blood_bridge_at_collection_limit_quotes_its_actual_fallback():
    build = _build()
    for power in power_ids(GRIMOIRE_CONDITION):
        if len(build.inventory.collection) == MAX_COLLECTION_SIZE:
            break
        if power not in build.inventory.collection:
            add_power_to_collection(build, power)

    act_map = generate_procedural_act_map(88888, 1)
    node = next(n for n in act_map.nodes if n.layer == 1)
    event = generate_catalog_event("encruzilhada_do_veu", build, rng=random.Random(23), lives=2, max_lives=3, node_id=node.node_id, act_map=act_map)
    choice = next(choice for choice in public_event_state(event, build)["choices"] if choice["choice_id"] == "atravessar_fenda")
    assert not choice["payload"]["power_id"]
    assert choice["payload"]["fragments"] == 50
    assert choice["payload"]["life_cost"] == 1

    resolution = apply_catalog_event_choice(build, event, choice["choice_id"], lives=2, max_lives=3, act_map=act_map)
    assert resolution["result"]["fragments"] == 50
    assert resolution["result"]["lives_delta"] == -1
    assert build.fragments == 130


@pytest.mark.parametrize(
    ("seed", "won", "fragments", "rival_focus"),
    [(0, False, 10, 1), (1, True, 15, 0)],
    ids=["sealed-loss", "sealed-win"],
)
def test_blind_oracle_hides_its_result_until_confirmation(seed, won, fragments, rival_focus):
    build = _build()
    oracle = generate_catalog_event(
        "camara_do_oraculo_cego", build, rng=random.Random(seed),
        lives=2, max_lives=3, node_id="event",
    )
    choice_id = "roleta_cega"
    stored = next(choice for choice in oracle["choices"] if choice["choice_id"] == choice_id)
    public = next(
        choice for choice in public_event_state(oracle, build)["choices"]
        if choice["choice_id"] == choice_id
    )
    assert public["payload"] == {"kind": "mystery_oracle"}
    assert stored["payload"]["won"] is won
    power = P(stored["payload"]["power_id"])
    assert power not in build.inventory.collection

    result = apply_catalog_event_choice(build, oracle, choice_id, lives=2, max_lives=3)
    assert result["result"]["fragments"] == fragments
    assert build.fragments == 80 + fragments
    assert result["pending_rival_focus_delta"] == rival_focus
    assert result["result"].get("power_id") == (power.value if won else None)
    assert (power in build.inventory.collection) is won
    assert oracle["chosen_id"] == choice_id


def test_all_journey_event_ids_and_choices_have_catalog_entries():
    build = _build()
    common = {"rng": random.Random(23), "lives": 2, "max_lives": 3, "node_id": "event"}
    events = [generate_catalog_event(event_id, build, **common) for event_id in [*EVENT_SPECS, "arquivo_dos_selos"]]
    special_scenes = [generate_preparation_event(build, **common), generate_sanctuary_event(build, **common)]
    catalogs = Path(__file__).resolve().parents[1] / "frontend" / "src" / "i18n" / "catalogs"
    for locale in ("pt-BR", "en", "es-419"):
        backend_catalog = json.loads((catalogs / locale / "backend.json").read_text(encoding="utf-8"))
        journey_catalog = json.loads((catalogs / locale / "journey.json").read_text(encoding="utf-8"))
        missing = set()
        for event in events:
            missing.update(key for field in ("title", "subtitle", "description")
                           if (key := f"content.event.{event['event_id']}.{field}") not in backend_catalog)
        for event in special_scenes:
            missing.update(key for field in ("title", "subtitle", "description")
                           if (key := f"journey.event.scene.{event['event_id']}.{field}") not in journey_catalog)
        for event in events + special_scenes:
            missing.update(key for choice in event["choices"]
                           if (key := f"journey.choice.{choice['choice_id']}.title") not in journey_catalog)
        assert not missing, f"{locale}: {sorted(missing)}"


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
    before = b2.fragments
    tav_res = apply_catalog_event_choice(b2, ev_tavern, "apostar_vitoria", lives=3, max_lives=3, act_map=act_map)
    assert tav_res["pending_bounty"]["challenge_fragments"] == 35
    assert tav_res["pending_bounty"]["objective"] == "win_opening_hand"
    assert tav_res["pending_bounty"]["win_fragments"] == tav_res["pending_bounty"]["loss_penalty"] == 0
    assert b2.fragments == before

    # Sanctuary & Preparation Altar
    s_ev = generate_sanctuary_event(b2, rng=random.Random(1), lives=2, max_lives=3, node_id="s1")
    assert [choice["choice_id"] for choice in s_ev["choices"]] == [
        "forja_arcana", "restaurar_vitalidade", "tesouro_arriscado",
    ]
    forge = s_ev["choices"][0]
    assert forge["risk_level"] == "seguro" and forge["enabled"]
    assert forge["payload"]["kind"] in {"free_power_upgrade", "free_build_upgrade", "fragments"}
    p_ev = generate_preparation_event(b2, rng=random.Random(2), lives=2, max_lives=3, node_id="p1")
    assert len(p_ev["choices"]) == 3


def test_unresolved_legacy_oracle_offer_is_free_and_preserves_other_choices():
    from arcane_poker.progression.events import upgrade_event_challenge

    build = _build(fragments=0)
    event = generate_catalog_event(
        "camara_do_oraculo_cego", build, rng=random.Random(13), lives=3, max_lives=3, node_id="oracle",
    )
    sealed = event["choices"][1].copy()
    event["choices"][0].update(enabled=False, disabled_reason="Saldo insuficiente",
                               payload={"kind": "bounty_scout", "cost": 20, "scout": 3, "bounty_fragments": 55})
    upgraded = upgrade_event_challenge(event)
    assert upgraded["choices"][1] == sealed
    assert public_event_state(upgraded)["choices"][1]["payload"] == {"kind": "mystery_oracle"}
    outcome = apply_catalog_event_choice(build, event, "contrato_profecia", lives=3, max_lives=3)
    assert build.fragments == 0 and outcome["extra_scout_delta"] == 2
    assert outcome["pending_bounty"]["objective"] == "keep_formation"
    assert outcome["pending_bounty"]["challenge_fragments"] == 35
    with pytest.raises(ValueError, match="resolvido"):
        apply_catalog_event_choice(build, event, "contrato_profecia", lives=3, max_lives=3)
