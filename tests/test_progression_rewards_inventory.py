"""Tests for Checkpoint 05: Multi-axis rewards, inventory collection vs grimoire, and bounded rerolls."""

import random

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.progression.artifacts import ORDERED_ARTIFACT_IDS
from arcane_poker.progression.inventory import (
    add_artifact,
    add_power_to_collection,
    apply_build_upgrade,
    apply_power_upgrade,
    sell_artifact,
    sell_power,
    set_equipped_artifacts,
    set_grimoire_formation,
)
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, NodeKind, PowerInventory, RunBuildState
from arcane_poker.progression.rewards import (
    claim_reward_offer,
    generate_post_duel_rewards,
    reroll_reward_offers,
    skip_reward_offers,
)
from arcane_poker.progression.upgrades import ORDERED_BUILD_UPGRADE_IDS


def _sample_build(*, fragments: int = 100) -> RunBuildState:
    starter = [
        P.PRESSAGIO,
        P.OLHO_ARCANO,
        P.TRANSMUTACAO,
        P.ESCUDO_ARCANO,
        P.ANCORA,
        P.SILENCIO,
    ]
    return RunBuildState(
        inventory=PowerInventory(collection=list(starter), grimoire=tuple(starter)),
        fragments=fragments,
    )


def test_expanded_collection_grimoire_swap_and_selling():
    build = _sample_build(fragments=40)
    # Add extra powers into vault (collection > 6 while active grimoire stays 6)
    add_power_to_collection(build, P.ORACULO)
    add_power_to_collection(build, P.CATALISADOR)
    assert len(build.inventory.collection) == 8
    assert len(build.inventory.grimoire) == 6
    assert set(build.inventory.vault_powers) == {P.ORACULO, P.CATALISADOR}

    # Reorder/swap grimoire out of duel
    new_formation = (P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ORACULO, P.ANCORA, P.CATALISADOR)
    set_grimoire_formation(build, new_formation)
    assert build.inventory.grimoire == new_formation

    # Selling an upgraded equipped power auto-replaces its slot from vault and refunds 30
    apply_power_upgrade(build, P.ORACULO, "oraculo_eficiente")
    refund = sell_power(build, P.ORACULO)
    assert refund == 30
    assert P.ORACULO not in build.inventory.collection
    assert "oraculo" not in build.power_upgrades
    assert len(build.inventory.grimoire) == 6
    assert build.fragments == 70

    # Selling base power from vault refunds 20; cannot sell below 6
    refund2 = sell_power(build, P.SILENCIO)
    assert refund2 == 20
    assert len(build.inventory.collection) == 6
    with pytest.raises(ValueError, match="ao menos 6"):
        sell_power(build, P.PRESSAGIO)


def test_artifact_equip_limit_and_sell():
    build = _sample_build(fragments=10)
    for aid in ORDERED_ARTIFACT_IDS[:5]:
        add_artifact(build, aid, auto_equip=True)
    assert len(build.owned_artifacts) == 5
    assert len(build.equipped_artifacts) == 4  # capped at 4 auto-equipped

    with pytest.raises(ValueError, match="4"):
        set_equipped_artifacts(build, ORDERED_ARTIFACT_IDS[:5])

    set_equipped_artifacts(build, ORDERED_ARTIFACT_IDS[1:5])
    assert build.equipped_artifacts == list(ORDERED_ARTIFACT_IDS[1:5])

    refund = sell_artifact(build, ORDERED_ARTIFACT_IDS[1])
    assert refund == 30  # ress_do_destino price 60 // 2
    assert ORDERED_ARTIFACT_IDS[1] not in build.owned_artifacts
    assert ORDERED_ARTIFACT_IDS[1] not in build.equipped_artifacts


def test_multi_axis_rewards_branching_upgrade_and_skip():
    build = _sample_build(fragments=40)
    rng = random.Random(101)
    reward = generate_post_duel_rewards(
        build, rng=rng, act=2, node_kind=NodeKind.ELITE, source_node_id="act1_elite"
    )
    axes = [o.axis for o in reward.offers]
    assert axes == ["power", "upgrade", "artifact", "cache"]

    # Force a branching upgrade offer check
    branching_build = RunBuildState(
        inventory=PowerInventory(
            collection=[P.INVESTIDA_ARCANA, P.CATALISADOR, P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO, P.PACTO_ARCANO],
            grimoire=(P.INVESTIDA_ARCANA, P.CATALISADOR, P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO, P.PACTO_ARCANO),
        ),
        fragments=50,
    )
    reward_b = generate_post_duel_rewards(
        branching_build, rng=random.Random(7), act=1, node_kind=NodeKind.DUEL
    )
    upg_offer = next(o for o in reward_b.offers if o.axis == "upgrade")
    assert upg_offer.branches is not None and len(upg_offer.branches) == 2

    # Claiming branching offer without branch_upgrade_id fails atomically
    with pytest.raises(ValueError, match="caminho"):
        claim_reward_offer(branching_build, reward_b, upg_offer.offer_id)
    chosen_branch = upg_offer.branches[1]["upgrade_id"]
    claim_reward_offer(branching_build, reward_b, upg_offer.offer_id, branch_upgrade_id=chosen_branch)
    assert branching_build.power_upgrades[upg_offer.payload["power_id"]] == chosen_branch

    # Safe skip never forces detrimental pickup and grants +15 Fragmentos
    before = build.fragments
    bonus = skip_reward_offers(build, reward)
    assert bonus == 15
    assert build.fragments == before + 15


def test_bounded_reroll_costs_amulet_and_exhaustion_guard():
    build = _sample_build(fragments=100)
    add_artifact(build, "amuleto_do_mercador", auto_equip=True)
    rng = random.Random(42)

    reward = generate_post_duel_rewards(build, rng=rng, act=1, node_kind=NodeKind.DUEL)
    assert build.free_rerolls == 1  # amuleto_do_mercador
    first_ids = {o.offer_id for o in reward.offers if o.axis != "cache"}

    # 1st reroll consumes free reroll (cost 0) and excludes prior offers
    reroll_reward_offers(build, reward, rng=rng, act=1, node_kind=NodeKind.DUEL)
    assert build.free_rerolls == 0
    assert build.fragments == 100
    assert reward.rerolls_used == 1
    second_ids = {o.offer_id for o in reward.offers if o.axis != "cache"}
    assert first_ids.isdisjoint(second_ids)

    # 2nd reroll costs 25 (since rerolls_used == 1 -> reroll_costs[1] == 25)
    reroll_reward_offers(build, reward, rng=rng, act=1, node_kind=NodeKind.DUEL)
    assert reward.rerolls_used == 2
    assert build.fragments == 75

    # 3rd reroll blocked cleanly
    with pytest.raises(ValueError, match="Limite máximo"):
        reroll_reward_offers(build, reward, rng=rng, act=1, node_kind=NodeKind.DUEL)

    # Fresh reward without free rerolls uses 15 on 1st reroll
    build2 = _sample_build(fragments=15)
    reward2 = generate_post_duel_rewards(build2, rng=random.Random(5), act=1, node_kind=NodeKind.DUEL)
    assert reward2.next_reroll_cost(build2) == 15
    reroll_reward_offers(build2, reward2, rng=random.Random(5), act=1, node_kind=NodeKind.DUEL)
    assert build2.fragments == 0

    # Pool exhaustion guard refuses reroll without mutating balance or count
    full_powers = list(power_ids(GRIMOIRE_CONDITION))[:MAX_COLLECTION_SIZE]
    exhausted = RunBuildState(
        inventory=PowerInventory(collection=full_powers, grimoire=tuple(full_powers[:6])),
        owned_artifacts=list(ORDERED_ARTIFACT_IDS),
        equipped_artifacts=list(ORDERED_ARTIFACT_IDS[:4]),
        build_upgrades=list(ORDERED_BUILD_UPGRADE_IDS),
        power_upgrades={},
        fragments=50,
    )
    for pid in full_powers:
        apply_power_upgrade(exhausted, pid, "investida_fluida" if pid == P.INVESTIDA_ARCANA else
                            __import__("arcane_poker.progression.upgrades", fromlist=["get_power_upgrade_options"]).get_power_upgrade_options(pid.value)[0].upgrade_id)
    r_ex = generate_post_duel_rewards(exhausted, rng=random.Random(9), act=2, node_kind=NodeKind.DUEL)
    assert [o.axis for o in r_ex.offers] == ["cache"]
    with pytest.raises(ValueError, match="inéditas"):
        reroll_reward_offers(exhausted, r_ex, rng=random.Random(9), act=2, node_kind=NodeKind.DUEL)
    assert exhausted.fragments == 50
    assert r_ex.rerolls_used == 0
