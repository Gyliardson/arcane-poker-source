"""Rules and persistence of the consolidated Journey economy."""

import random
from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.progression.economy import WAGER_CATALOG, compute_duel_payout, settle_wager
from arcane_poker.progression import journey_manager as sessions
from arcane_poker.progression.journey_economy import (
    RESERVE_ID,
    acquisition_policy,
    amulet_full_effect,
    apply_reserve_offer,
)
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.merchant import generate_merchant_stock
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, ActiveWager, JourneyStage, NodeKind
from arcane_poker.progression.offer_policy import ADVANCED_ARTIFACTS
from arcane_poker.progression.rewards import generate_post_duel_rewards, generate_relic_node_rewards
from arcane_poker.progression.starter import CAPSTONE_POWERS


@pytest.fixture(autouse=True)
def native_journeys(monkeypatch):
    monkeypatch.setattr(sessions, "DEFAULT_JOURNEY_REVISION", sessions.CURRENT_JOURNEY_REVISION)


def journey(path, *, mode="expedition", act=1):
    manager = JourneySessionManager(path)
    state = manager.start_new_journey(424242, mode=mode)
    state = manager.pick_starter_core(state["starter"]["core_offers"][0]["core_id"], mode=mode)
    for _ in range(3):
        state = manager.pick_starter_draft(state["starter"]["draft_offers"][0]["power_id"], mode=mode)
    run = manager._slot(mode).run
    while run.act_number < act:
        run.stage = JourneyStage.ACT_COMPLETE
        manager.advance_to_next_act(mode=mode)
    return manager, run


def prepare_boss(run):
    run.act_map.current_node_id = run.act_map.boss_node_id
    run.stage = JourneyStage.PREP


@pytest.mark.parametrize(("wager_id", "objective"), (
    ("aposta_duelista", {"clean_win": True}),
    ("contrato_pressao", {}),
    ("vantagem_abertura", {"first_hand_win": True}),
    ("prova_adaptacao", {"grimoire_swap": True}),
))
def test_contracts_have_zero_stake_and_pay_only_for_goal(tmp_path, wager_id, objective):
    _, run = journey(tmp_path)
    wager = WAGER_CATALOG[wager_id]
    saved = ActiveWager.from_dict(wager.to_storage_dict())
    assert saved == wager and saved.stake == 0
    balance = run.build.fragments
    assert settle_wager(run.build, saved, False, **objective)["net_fragments"] == 0
    assert run.build.fragments == balance
    miss = settle_wager(run.build, saved, True)
    assert miss["net_fragments"] == (wager.payout_fragments if not objective else 0)
    if objective:
        assert run.build.fragments == balance
        assert settle_wager(run.build, saved, True, **objective)["net_fragments"] == wager.payout_fragments


@pytest.mark.parametrize(("wager_id", "resource"), (
    ("vantagem_abertura", "arcana"),
    ("prova_adaptacao", "focus"),
))
def test_progression_contract_really_changes_opening_and_acceptance_survives_reload(tmp_path, monkeypatch, wager_id, resource):
    monkeypatch.setattr(JourneySessionManager, "_run_opponent_until_player_turn", lambda *args: None)
    control, plain = journey(tmp_path / "control", act=2)
    candidate, run = journey(tmp_path / "candidate", act=2)
    for session in (plain, run):
        prepare_boss(session)
    initial_fragments = run.build.fragments
    expected = control.start_duel()["match"]["opponent"][resource]
    prep = candidate.build_payload()["prep"]
    assert {offer["wager_id"] for offer in prep["available_wagers"]} == {"vantagem_abertura", "prova_adaptacao"}
    actual = candidate.start_duel(wager_id)
    assert actual["build"]["fragments"] == initial_fragments
    assert actual["match"]["opponent"][resource] == expected + 1

    resumed = JourneySessionManager(tmp_path / "candidate")
    restored = resumed.build_payload()
    assert restored["match"]["opponent"][resource] == expected + 1
    assert restored["active_wager"]["wager_id"] == wager_id
    restored_run = resumed._slot("expedition").run
    prepare_boss(restored_run)
    assert all(item["unavailable_reason"] == "used" for item in resumed.build_payload()["prep"]["available_wagers"])
    with pytest.raises(ValueError, match="Contrato indisponível"):
        resumed.start_duel(wager_id)


def test_contracts_are_blocked_with_capped_focus_and_pending_event(tmp_path):
    manager, run = journey(tmp_path, act=2)
    prepare_boss(run)
    run.pending_next_duel_rival_focus = 2
    offers = manager.build_payload()["prep"]["available_wagers"]
    assert next(offer for offer in offers if offer["wager_id"] == "prova_adaptacao")["unavailable_reason"] == "focusFull"
    run.pending_conditional_bounty = {"source": "fixture"}
    assert all(offer["unavailable_reason"] == "pendingBounty"
               for offer in manager.build_payload()["prep"]["available_wagers"])


def test_opening_amulet_is_preserved_and_act_two_policy_is_gradual(tmp_path):
    for act in (1, 2, 3):
        _, run = journey(tmp_path / str(act), act=act)
        run.build.equipped_artifacts = ["amuleto_do_mercador"]
        run.build.owned_artifacts = ["amuleto_do_mercador"]
        policy = acquisition_policy(run, next(node for node in run.act_map.nodes if node.kind == NodeKind.MERCHANT))
        amount = compute_duel_payout(run.build, act=act, node_kind=NodeKind.DUEL, won=True,
                                     lives_remaining_after=2, grant_amulet_bonus=amulet_full_effect(run))
        assert amount["base_fragments"] == (35 if act == 1 else 50)
        assert amount["amulet_bonus"] == (10 if act == 1 else 0)
        stock = generate_merchant_stock(
            run.build, rng=random.Random(117), act=act, lives=2, max_lives=3, node_id="test",
            grant_amulet_refresh=amulet_full_effect(run), policy=policy,
        )
        assert stock.discount_pct == 20
        assert run.build.free_rerolls == (1 if act == 1 else 0)
        for kind in ("power", "artifact"):
            assert len([offer for offer in stock.offers if offer.kind == kind]) == (1 if act >= 3 else 2)
        if act == 2:
            assert all(offer.payload.get("power_id") not in {p.value for p in CAPSTONE_POWERS}
                       and offer.payload.get("artifact_id") not in ADVANCED_ARTIFACTS for offer in stock.offers)


def test_skip_reserve_and_recovery_each_keep_their_value(tmp_path):
    manager, run = journey(tmp_path, act=2)
    prepare_boss(run)
    kwargs = {"rng": random.Random(117), "act": 2, "node_kind": NodeKind.BOSS, "lives": 2, "max_lives": 3}
    recovery = generate_post_duel_rewards(run.build, is_recovery=True, **kwargs)
    cache = next(offer for offer in recovery.offers if offer.axis == "cache")
    apply_reserve_offer(run, recovery)
    assert cache in recovery.offers and cache.payload["free_rerolls"] == 1

    standard = generate_post_duel_rewards(run.build, **kwargs)
    apply_reserve_offer(run, standard)
    assert any(offer.offer_id == RESERVE_ID for offer in standard.offers)
    run.reward_state, run.stage = deepcopy(standard), JourneyStage.REWARD
    before = run.build.fragments
    assert manager.skip_reward()["build"]["fragments"] == before + 15

    run.reward_state, run.stage = deepcopy(standard), JourneyStage.REWARD
    assert manager.claim_reward(RESERVE_ID)["build"]["fragments"] == before + 15
    run.reward_state, run.stage = generate_relic_node_rewards(run.build, rng=random.Random(117)), JourneyStage.REWARD
    apply_reserve_offer(run, run.reward_state)
    assert all(offer.offer_id != RESERVE_ID for offer in run.reward_state.offers)
    assert manager.skip_reward()["build"]["fragments"] == before + 40
    prepare_boss(run)
    assert manager.build_payload()["prep"]["reserve_ready"]
    manager.start_duel()
    assert manager._slot("expedition").active_match.seat_modifiers[0].swap_focus_bonus == 1
    run.duels_played += 1
    prepare_boss(run)
    assert not manager.build_payload()["prep"]["reserve_ready"]


@pytest.mark.parametrize("reforge", (False, True))
def test_chronicle_service_in_real_api_charges_once_and_persists(tmp_path, reforge):
    manager, run = journey(tmp_path / "progression_p04", mode="chronicle", act=2)
    prepare_boss(run)
    run.build.fragments = 120
    options = manager.build_payload(mode="chronicle")["prep"]["services"]
    if reforge:
        first = next(item for item in options if sum(opt["power"] == item["power"] for opt in options) > 1)
        run.build.power_upgrades[first["power"]] = first["upgrade"]
        options = manager.build_payload(mode="chronicle")["prep"]["services"]
    offer = next(item for item in options if item["kind"] == ("reforge" if reforge else "specialize"))
    manager._persist("chronicle")
    client = TestClient(create_app(data_dir=tmp_path))
    request = {"mode": "chronicle", "service_id": offer["id"]}
    response = client.post("/api/journey/prep/service", json=request)
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["build"]["fragments"] == (85 if reforge else 75)
    assert payload["build"]["power_upgrades"][offer["power"]] == offer["upgrade"]
    assert payload["prep"]["service_used"]["id"] == offer["id"]
    assert client.post("/api/journey/prep/service", json=request).status_code == 400
    assert JourneySessionManager(tmp_path / "progression_p04").build_payload(mode="chronicle")["build"] == payload["build"]


def test_vault_exchange_preserves_grimoire_and_power_can_be_equipped(tmp_path):
    manager, run = journey(tmp_path, act=7)
    prepare_boss(run)
    run.build.fragments = 34
    formation = tuple(run.build.inventory.grimoire)
    available = [power for power in power_ids(GRIMOIRE_CONDITION) if power not in formation]
    run.build.inventory.collection = [*formation, *available[:MAX_COLLECTION_SIZE - len(formation)]]
    offer = next(item for item in manager.build_payload()["prep"]["services"] if item["kind"] == "exchange")
    with pytest.raises(ValueError, match="Fragmentos insuficientes"):
        manager.buy_prep_service(offer["id"])
    run.build.fragments = 100
    new = manager.buy_prep_service(offer["id"])
    assert new["build"]["fragments"] == 65
    assert new["build"]["grimoire_formation"] == [power.value for power in formation]
    assert len(new["build"]["power_collection"]) == MAX_COLLECTION_SIZE
    assert offer["power"] in new["build"]["power_collection"]
    assert offer["outgoing"] not in new["build"]["power_collection"]
    assert new["prep"]["services"] == []
    manager.update_loadout(grimoire_formation=[*new["build"]["grimoire_formation"][:3], offer["power"],
                            *new["build"]["grimoire_formation"][4:]])
    manager.start_duel()
    match = manager._slot("expedition").active_match
    assert LabMatchEngine.get_authorized_view(match, 0).grimoire["formation"][3] == offer["power"]
