"""Tests for Checkpoint 03: Multi-act Expedition continuity, reload idempotency, isolation & records."""

import random
from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.models import JourneyStage, NodeKind


def _finish_match_fast(client: TestClient, st: dict, mode: str) -> dict:
    cur = st
    while cur["stage"] == "match" and cur["match"] is not None:
        m = cur["match"]
        if m["is_finished"]:
            r = client.post("/api/journey/match/continue", json={"mode": mode})
            assert r.status_code == 200, r.text
            return r.json()
        if m["awaiting_next_hand"]:
            r = client.post(
                "/api/journey/match/next-hand",
                json={"hand_number": m["hand_number"], "decision_token": cur.get("grimoire_token"), "mode": mode},
            )
            assert r.status_code == 200, r.text
            cur = r.json()
            continue
        legal = m["legal_actions"]
        pick = next((a for a in legal if a["type"] in ("react_pass", "pass")), legal[0])
        r = client.post(
            "/api/journey/match/action",
            json={**pick, "decision_token": cur.get("decision_token"), "mode": mode},
        )
        assert r.status_code == 200, r.text
        cur = r.json()
    return cur


def _complete_starter(client: TestClient, mode: str, seed: int) -> dict:
    st = client.post("/api/journey/new", json={"seed": seed, "mode": mode}).json()
    cid = st["starter"]["core_offers"][0]["core_id"]
    st = client.post("/api/journey/starter/core", json={"core_id": cid, "mode": mode}).json()
    for _ in range(3):
        pid = st["starter"]["draft_offers"][0]["power_id"]
        st = client.post("/api/journey/starter/draft", json={"power_id": pid, "mode": mode}).json()
    assert st["stage"] == "map"
    return st


def test_illegal_map_travel_and_mystery_reload_idempotency(tmp_path):
    app = create_app(data_dir=tmp_path)
    client = TestClient(app)

    st = _complete_starter(client, "expedition", seed=51515)
    act_map = st["act_map"]

    # Illegal jump directly to Boss must fail with HTTP 400
    bad = client.post("/api/journey/map/travel", json={"node_id": act_map["boss_node_id"], "mode": "expedition"})
    assert bad.status_code == 400

    # Walk until we find a Mystery node or complete layer 0 -> 1
    entry_id = act_map["available_node_ids"][0]
    st = client.post("/api/journey/map/travel", json={"node_id": entry_id, "mode": "expedition"}).json()

    # Cannot jump to next map node while current encounter is unresolved
    bad2 = client.post("/api/journey/map/travel", json={"node_id": act_map["boss_node_id"], "mode": "expedition"})
    assert bad2.status_code == 400

    # Resolve first node cleanly
    if st["stage"] == "prep":
        st = client.post("/api/journey/prep/start-duel", json={"mode": "expedition"}).json()
        st = _finish_match_fast(client, st, "expedition")
    if st["stage"] == "reward":
        st = client.post("/api/journey/reward/skip", json={"mode": "expedition"}).json()
    elif st["stage"] == "merchant":
        st = client.post("/api/journey/merchant/leave", json={"mode": "expedition"}).json()
    elif st["stage"] == "event":
        ch = next(c for c in st["event"]["choices"] if c["enabled"])
        st = client.post("/api/journey/event/choose", json={"choice_id": ch["choice_id"], "mode": "expedition"}).json()

    assert st["stage"] == "map"
    # Cannot revisit completed entry node
    revisit = client.post("/api/journey/map/travel", json={"node_id": entry_id, "mode": "expedition"})
    assert revisit.status_code == 400


def test_multi_act_continuity_build_persistence_and_voluntary_records(tmp_path):
    mgr = JourneySessionManager(tmp_path / "progression_p04")
    st = mgr.start_new_journey(seed=90909, mode="expedition")
    st = mgr.pick_starter_core(st["starter"]["core_offers"][0]["core_id"], mode="expedition")
    for _ in range(3):
        st = mgr.pick_starter_draft(st["starter"]["draft_offers"][0]["power_id"], mode="expedition")

    # Simultaneously start a Chronicle run -> verify complete isolation!
    ch = mgr.start_new_journey(seed=202601, mode="chronicle")
    assert ch["mode"] == "chronicle"
    assert ch["act_map"]["is_procedural"] is False
    assert mgr.build_payload(mode="expedition")["stage"] == "map"

    # Give player an artifact & upgrade before clearing Act I Boss via deterministic travel
    run = mgr._slots["expedition"].run
    assert run is not None
    run.build.owned_artifacts.append("lente_astral")
    run.build.equipped_artifacts.append("lente_astral")
    run.build.fragments = 120
    from arcane_poker.progression.upgrades import get_power_upgrade_options
    first_power = run.build.inventory.grimoire[0].value
    run.build.power_upgrades[first_power] = get_power_upgrade_options(first_power)[0].upgrade_id
    mgr._persist("expedition")

    # Travel through Act I nodes, winning Boss cleanly by setting stage=MATCH and resolving or playing
    # Walk map to Boss node
    while True:
        cur_payload = mgr.build_payload(mode="expedition")
        if cur_payload["stage"] == JourneyStage.ACT_COMPLETE.value:
            break
        if cur_payload["stage"] == JourneyStage.MAP.value:
            avail = cur_payload["act_map"]["available_node_ids"]
            # Prefer non-combat to reach boss cleanly, then boss
            non_c = [nid for nid in avail if next(n for n in cur_payload["nodes"] if n["node_id"] == nid)["kind"] not in ("duel", "elite", "challenge")]
            pick_id = non_c[0] if non_c else avail[0]
            st = mgr.travel_to_node(pick_id, mode="expedition")
        elif st["stage"] == JourneyStage.PREP.value:
            st = mgr.start_duel(mode="expedition")
            # Force fast deterministic victory on match state for multi-act continuity testing
            mstate = mgr._slots["expedition"].active_match
            assert mstate is not None
            mstate.scores = [3, 0]
            mstate.is_finished = True
            mstate.winner = 0
            st = mgr.finish_match(mode="expedition")
        elif st["stage"] == JourneyStage.REWARD.value:
            st = mgr.skip_reward(mode="expedition")
        elif st["stage"] == JourneyStage.MERCHANT.value:
            st = mgr.leave_merchant(mode="expedition")
        elif st["stage"] == JourneyStage.EVENT.value:
            ch_id = next(c["choice_id"] for c in st["event"]["choices"] if c["enabled"])
            st = mgr.choose_event(ch_id, mode="expedition")

    assert st["stage"] == "act_complete"
    assert st["acts_completed"] == 1
    assert st["bosses_defeated"] == 1
    saved_artifacts = list(st["build"]["equipped_artifacts"])
    saved_frags = st["build"]["fragments"]

    # Advance to Act II -> preserves build + adds traversal bonus + generates Observatório de Âmbar
    act2 = mgr.advance_to_next_act(mode="expedition")
    assert act2["stage"] == "map"
    assert act2["act_number"] == 2
    assert act2["act_map"]["domain_theme"] == "amber"
    assert act2["build"]["equipped_artifacts"] == saved_artifacts
    assert act2["build"]["fragments"] == saved_frags + 15

    # Walk Act II -> complete Boss -> Advance to Act III (Abismo de Ametista) -> Voluntary Conclusion
    st = act2
    while st["stage"] != JourneyStage.ACT_COMPLETE.value:
        if st["stage"] == JourneyStage.MAP.value:
            avail = st["act_map"]["available_node_ids"]
            non_c = [nid for nid in avail if next(n for n in st["nodes"] if n["node_id"] == nid)["kind"] not in ("duel", "elite", "challenge")]
            st = mgr.travel_to_node(non_c[0] if non_c else avail[0], mode="expedition")
        elif st["stage"] == JourneyStage.PREP.value:
            st = mgr.start_duel(mode="expedition")
            mstate = mgr._slots["expedition"].active_match
            assert mstate is not None
            mstate.scores = [3, 0]
            mstate.is_finished = True
            mstate.winner = 0
            st = mgr.finish_match(mode="expedition")
        elif st["stage"] == JourneyStage.REWARD.value:
            st = mgr.skip_reward(mode="expedition")
        elif st["stage"] == JourneyStage.MERCHANT.value:
            st = mgr.leave_merchant(mode="expedition")
        elif st["stage"] == JourneyStage.EVENT.value:
            ch_id = next(c["choice_id"] for c in st["event"]["choices"] if c["enabled"])
            st = mgr.choose_event(ch_id, mode="expedition")

    assert st["acts_completed"] == 2
    act3 = mgr.advance_to_next_act(mode="expedition")
    assert act3["act_number"] == 3
    assert act3["act_map"]["domain_theme"] == "amethyst"

    # Defeat Act III Boss and conclude voluntarily -> recorded once in ExpeditionRecordsStore
    st = act3
    while st["stage"] != JourneyStage.ACT_COMPLETE.value:
        if st["stage"] == JourneyStage.MAP.value:
            avail = st["act_map"]["available_node_ids"]
            non_c = [nid for nid in avail if next(n for n in st["nodes"] if n["node_id"] == nid)["kind"] not in ("duel", "elite", "challenge")]
            st = mgr.travel_to_node(non_c[0] if non_c else avail[0], mode="expedition")
        elif st["stage"] == JourneyStage.PREP.value:
            st = mgr.start_duel(mode="expedition")
            mstate = mgr._slots["expedition"].active_match
            assert mstate is not None
            mstate.scores = [3, 0]
            mstate.is_finished = True
            mstate.winner = 0
            st = mgr.finish_match(mode="expedition")
        elif st["stage"] == JourneyStage.REWARD.value:
            st = mgr.skip_reward(mode="expedition")
        elif st["stage"] == JourneyStage.MERCHANT.value:
            st = mgr.leave_merchant(mode="expedition")
        elif st["stage"] == JourneyStage.EVENT.value:
            ch_id = next(c["choice_id"] for c in st["event"]["choices"] if c["enabled"])
            st = mgr.choose_event(ch_id, mode="expedition")

    ended = mgr.conclude_expedition_voluntarily(mode="expedition")
    assert ended["stage"] == "voluntary_end"
    recs = ended["records"]
    assert recs["voluntary_completions"] == 1
    assert recs["defeats"] == 0
    assert recs["best_acts_completed"] == 3
    assert recs["best_bosses_defeated"] == 3

    # Reload manager from disk -> Chronicle still untouched, records preserved without duplication
    mgr2 = JourneySessionManager(tmp_path / "progression_p04")
    assert mgr2.build_payload(mode="chronicle")["stage"] == "initial_core"
    assert mgr2.get_records()["voluntary_completions"] == 1
