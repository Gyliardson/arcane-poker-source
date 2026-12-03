"""Tests for Checkpoint 06: Monetary economy (Fragmentos Arcanos), Risk Contracts & Atomic Merchant."""

import math
import random

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.economy import (
    WAGER_CATALOG,
    apply_journey_event_choice,
    compute_duel_payout,
    generate_journey_event,
    reserve_wager,
    settle_wager,
)
from arcane_poker.progression.inventory import add_artifact, sell_artifact, sell_power
from arcane_poker.progression.merchant import (
    buy_merchant_offer,
    generate_merchant_stock,
    preview_merchant_reroll,
    reroll_merchant_stock,
)
from arcane_poker.progression.models import NodeKind, PowerInventory, RunBuildState
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, compile_seat_modifiers
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG
from arcane_poker.progression.upgrades import BUILD_UPGRADE_CATALOG, get_power_upgrade_options


def _sample_build(*, fragments: int = 120) -> RunBuildState:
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


def test_duel_payouts_consolation_and_amulet_bonus():
    build = _sample_build(fragments=40)
    p1 = compute_duel_payout(build, act=1, node_kind=NodeKind.DUEL, won=True, lives_remaining_after=3)
    assert p1["base_fragments"] == 35
    assert p1["total_fragments"] == 35

    p_loss = compute_duel_payout(build, act=1, node_kind=NodeKind.DUEL, won=False, lives_remaining_after=2)
    assert p_loss["is_consolation"] is True
    assert p_loss["total_fragments"] == 20

    p_dead = compute_duel_payout(build, act=1, node_kind=NodeKind.DUEL, won=False, lives_remaining_after=0)
    assert p_dead["total_fragments"] == 0

    add_artifact(build, "amuleto_do_mercador", auto_equip=True)
    p_elite = compute_duel_payout(build, act=1, node_kind=NodeKind.ELITE, won=True, lives_remaining_after=3)
    assert p_elite["base_fragments"] == 65
    assert p_elite["amulet_bonus"] == 10
    assert p_elite["total_fragments"] == 75


def test_wager_contracts_and_rival_hand1_focus_hook():
    build = _sample_build(fragments=30)
    # Insufficient balance for contrato_pressao (25 -> works), try insufficient after reserving
    wager = reserve_wager(build, "contrato_pressao")
    assert build.fragments == 5
    assert wager.rival_hand1_focus == 1

    # Verify engine hook gives rival +1 Focus on Hand 1
    rules = resolve_power_condition(GRIMOIRE_CONDITION)
    mods_rival = compile_seat_modifiers(hand1_focus_bonus=wager.rival_hand1_focus)
    state = E.create_match(
        rules,
        tuple(build.inventory.grimoire),
        BUILDS["agressiva"][1],
        40,
        seat_modifiers=(DEFAULT_SEAT_MODIFIERS, mods_rival),
    )
    assert state.current_hand.players[1].focus == 1

    # Settlement on win vs loss
    ledger_win = settle_wager(build, wager, won=True)
    assert ledger_win["payout_fragments"] == 75
    assert build.fragments == 80
    assert build.free_rerolls == 1

    wager2 = reserve_wager(build, "aposta_duelista")
    assert build.fragments == 60
    ledger_loss = settle_wager(build, wager2, won=False)
    assert ledger_loss["net_fragments"] == -20
    assert build.fragments == 60

    build_broke = _sample_build(fragments=10)
    with pytest.raises(ValueError, match="insuficientes"):
        reserve_wager(build_broke, "aposta_duelista")


def test_atomic_merchant_buy_double_buy_discount_sell_and_reroll():
    build = _sample_build(fragments=150)
    add_artifact(build, "amuleto_do_mercador", auto_equip=True)
    rng = random.Random(22)

    stock = generate_merchant_stock(
        build, rng=rng, act=1, lives=2, max_lives=3, node_id="act1_merchant"
    )
    assert stock.discount_pct == 20
    assert build.free_rerolls == 1
    assert len(stock.offers) == 7

    power_offer = next(o for o in stock.offers if o.kind == "power")
    assert power_offer.price == int(math.floor(power_offer.base_price * 0.8))

    # Buy once cleanly
    res = buy_merchant_offer(build, stock, power_offer.offer_id, lives=2, max_lives=3)
    assert res["price_paid"] == power_offer.price
    assert build.fragments == 150 - power_offer.price
    assert len(build.inventory.collection) == 7

    # Double buy rejected atomically
    frag_before = build.fragments
    with pytest.raises(ValueError, match="já foi adquirida"):
        buy_merchant_offer(build, stock, power_offer.offer_id, lives=2, max_lives=3)
    assert build.fragments == frag_before

    # Insufficient balance rejected atomically without mutating stock or build
    art_offer = next(o for o in stock.offers if o.kind == "artifact")
    build.fragments = art_offer.price - 1
    with pytest.raises(ValueError, match="insuficientes"):
        buy_merchant_offer(build, stock, art_offer.offer_id, lives=2, max_lives=3)
    assert build.fragments == art_offer.price - 1
    assert art_offer.purchased is False

    # Sell extra power & artifact directly
    refund_p = sell_power(build, power_offer.payload["power_id"])
    assert refund_p == 20
    refund_a = sell_artifact(build, "amuleto_do_mercador")
    assert refund_a == 30

    # Reroll consumes free_rerolls first then discounted/base 20; max 2 cap enforced
    reroll_merchant_stock(build, stock, rng=rng, act=1, lives=2, max_lives=3)
    assert build.free_rerolls == 0
    assert stock.rerolls_used == 1
    reroll_merchant_stock(build, stock, rng=rng, act=1, lives=2, max_lives=3)
    assert stock.rerolls_used == 2
    with pytest.raises(ValueError, match="Limite máximo"):
        reroll_merchant_stock(build, stock, rng=rng, act=1, lives=2, max_lives=3)


@pytest.mark.parametrize("free_rerolls", [0, 1])
def test_merchant_never_charges_for_identical_stock(free_rerolls):
    build = _sample_build(fragments=420)
    build.inventory.collection.extend(p for p in P if p not in build.inventory.grimoire)
    del build.inventory.collection[12:]
    build.owned_artifacts = list(ARTIFACT_CATALOG)
    build.build_upgrades = list(BUILD_UPGRADE_CATALOG)
    build.power_upgrades = {power.value: get_power_upgrade_options(power.value)[0].upgrade_id
                            for power in build.inventory.collection}
    build.free_rerolls = free_rerolls
    rng = random.Random(77)
    setup = {"act": 5, "lives": 2, "max_lives": 3}
    stock = generate_merchant_stock(build, rng=rng, node_id="saturated_stock", **setup)
    assert [offer.kind for offer in stock.offers] == ["service"]

    state_before, rng_before = stock.to_storage_dict(), rng.getstate()
    assert preview_merchant_reroll(build, stock, rng=rng, **setup) is None
    public = stock.to_public_dict(build, has_different_offers=False)
    assert not public["can_reroll"] and public["reroll_unavailable_reason"]
    with pytest.raises(ValueError, match="Sem ofertas diferentes"):
        reroll_merchant_stock(build, stock, rng=rng, **setup)
    assert build.fragments == 420 and build.free_rerolls == free_rerolls
    assert stock.to_storage_dict() == state_before and rng.getstate() == rng_before


def test_sanctuary_event_choices_and_life_guard():
    build = _sample_build(fragments=40)
    ev1 = generate_journey_event(build, rng=random.Random(3), lives=1, max_lives=3, node_id="interlude_sanctuary")
    risk = next(c for c in ev1["choices"] if c["choice_id"] == "tesouro_arriscado")
    if risk["payload"].get("kind") == "artifact_sacrifice":
        assert risk["enabled"] is False
        with pytest.raises(ValueError, match="Vidas"):
            apply_journey_event_choice(build, ev1, "tesouro_arriscado", lives=1, max_lives=3)

    heal_res = apply_journey_event_choice(build, ev1, "restaurar_vitalidade", lives=1, max_lives=3)
    assert heal_res["lives"] == 2
    assert build.fragments == 55

    # Re-applying same resolved event blocked
    with pytest.raises(ValueError, match="já foi resolvido"):
        apply_journey_event_choice(build, ev1, "forja_arcana", lives=2, max_lives=3)
