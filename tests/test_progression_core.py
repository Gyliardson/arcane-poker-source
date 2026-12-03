"""Tests for Checkpoint 02: P04 roguelike foundation, Starting Cores, and guided initial grimoire."""

import random
import pytest

from arcane_poker.config.balance import ArchetypeId, PowerId as P
from arcane_poker.lab.grimoire import FORMATION_SIZE
from arcane_poker.progression.models import (
    JourneyEnemySpec,
    JourneyNode,
    JourneyStage,
    NodeKind,
    PowerInventory,
    RunBuildState,
)
from arcane_poker.progression.starter import (
    CAPSTONE_POWERS,
    INITIAL_FRAGMENTS,
    STARTING_CORES,
    apply_starter_core,
    apply_starter_draft_pick,
    create_starter_build,
    generate_core_offers,
    generate_starter_draft_offer,
)


def test_starting_cores_are_coherent_distinct_and_exclude_capstones():
    assert len(STARTING_CORES) == 8
    seen_sets = set()
    for core in STARTING_CORES.values():
        assert len(core.powers) == 3
        assert len(set(core.powers)) == 3
        assert not (set(core.powers) & CAPSTONE_POWERS)
        frozen = frozenset(core.powers)
        assert frozen not in seen_sets
        seen_sets.add(frozen)


def test_guided_initial_draft_builds_six_distinct_powers_without_full_endgame_freedom():
    rng = random.Random(42)
    cores = generate_core_offers(rng)
    assert len(cores) == 3
    assert len({c.core_id for c in cores}) == 3

    build = create_starter_build()
    assert build.fragments == INITIAL_FRAGMENTS
    assert build.owned_artifacts == []
    assert build.power_upgrades == {}

    apply_starter_core(build, cores[0].core_id)
    assert len(build.inventory.collection) == 3

    for step in range(3):
        offers = generate_starter_draft_offer(step, build.inventory.collection, rng)
        assert len(offers) == 3
        offered_pids = [P(o["power_id"]) for o in offers]
        assert len(set(offered_pids)) == 3
        assert not (set(offered_pids) & set(build.inventory.collection))
        if step < 2:
            assert not (set(offered_pids) & CAPSTONE_POWERS)
        else:
            assert sum(p in CAPSTONE_POWERS for p in offered_pids) <= 1
        completed = apply_starter_draft_pick(build, offered_pids, offered_pids[0])
        assert completed == (step == 2)

    assert len(build.inventory.collection) == FORMATION_SIZE
    assert len(build.inventory.grimoire) == FORMATION_SIZE
    assert len(set(build.inventory.grimoire)) == FORMATION_SIZE
    build.validate()


def test_deterministic_seed_and_storage_round_trip():
    cores_a = [c.core_id for c in generate_core_offers(random.Random(777))]
    cores_b = [c.core_id for c in generate_core_offers(random.Random(777))]
    assert cores_a == cores_b

    build = RunBuildState(
        inventory=PowerInventory(
            collection=[
                P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO,
                P.ESCUDO_ARCANO, P.SILENCIO, P.ORACULO, P.ANCORA,
            ],
            grimoire=(
                P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO,
                P.ESCUDO_ARCANO, P.SILENCIO, P.ORACULO,
            ),
        ),
        owned_artifacts=["reservatorio_arcano"],
        equipped_artifacts=["reservatorio_arcano"],
        power_upgrades={"transmutacao": "transmutacao_precisa"},
        build_upgrades=["foco_duplo"],
        fragments=55,
        free_rerolls=1,
    )
    restored = RunBuildState.from_storage_dict(build.to_storage_dict())
    assert restored == build
    assert restored.inventory.vault_powers == (P.ANCORA,)

    node = JourneyNode(
        node_id="act1_boss",
        index=6,
        act=2,
        kind=NodeKind.BOSS,
        title="Malakor",
        subtitle="Chefe Final",
        enemy=JourneyEnemySpec(
            enemy_id="boss_malakor",
            name="Malakor",
            title="Arconte",
            act=2,
            node_kind=NodeKind.BOSS,
            archetype=ArchetypeId.ALQUIMISTA,
            grimoire_powers=(P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO, P.SILENCIO, P.ANCORA, P.ORACULO, P.ESPELHO),
            scouted_powers=(P.REESCREVER_DESTINO,),
            artifacts=("reservatorio_arcano",),
        ),
        next_node_ids=(),
    )
    assert JourneyNode.from_storage_dict(node.to_storage_dict()).to_public_dict(current_index=6, finished=False)["kind"] == "boss"


def test_inventory_validation_rejects_duplicates_or_unowned_equip():
    with pytest.raises(ValueError):
        RunBuildState(
            inventory=PowerInventory(
                collection=[P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.SILENCIO, P.ORACULO],
                grimoire=(P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.SILENCIO, P.ANCORA),
            )
        ).validate()
    with pytest.raises(ValueError):
        RunBuildState(fragments=-5).validate()
