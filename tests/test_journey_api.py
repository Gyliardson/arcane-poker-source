"""Integration tests for Goal 03 Expeditions & Chronicles API (/api/journey/*) & persistence."""

from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.progression.journey_manager import JourneySessionManager


def _play_match_to_finish(client: TestClient, payload: dict, mode: str = "expedition") -> dict:
    cur = payload
    while cur["stage"] == "match" and cur["match"] is not None:
        m = cur["match"]
        if m["is_finished"]:
            r = client.post("/api/journey/match/continue", json={"mode": mode})
            assert r.status_code == 200, r.text
            return r.json()
        if m["awaiting_next_hand"]:
            g = m.get("grimoire")
            reserve = None
            if g and g.get("can_swap") and len(g.get("formation", [])) >= 5:
                reserve = g["formation"][4]
            r = client.post(
                "/api/journey/match/next-hand",
                json={
                    "hand_number": m["hand_number"],
                    "decision_token": cur.get("grimoire_token"),
                    "reserve_power": reserve,
                    "mode": mode,
                },
            )
            assert r.status_code == 200, r.text
            cur = r.json()
            continue

        legal = m["legal_actions"]
        pick = next(
            (a for a in legal if a["type"] in ("react_pass", "pass")),
            legal[0],
        )
        r = client.post(
            "/api/journey/match/action",
            json={**pick, "decision_token": cur.get("decision_token"), "mode": mode},
        )
        assert r.status_code == 200, r.text
        cur = r.json()
    return cur


def test_journey_api_full_flow_persistence_and_isolation(tmp_path):
    app = create_app(data_dir=tmp_path)
    client = TestClient(app)

    # Classic run remains completely isolated before and after Journey
    classic_before = client.get("/api/run/current")
    assert classic_before.status_code == 200
    assert classic_before.json()["active"] is False

    cat = client.get("/api/journey/catalog")
    assert cat.status_code == 200
    assert len(cat.json()["artifacts"]) == 12
    assert len(cat.json()["starting_cores"]) == 8
    assert len(cat.json()["events"]) == 10

    # Start new procedural Expedition
    r = client.post("/api/journey/new", json={"seed": 424242, "mode": "expedition"})
    assert r.status_code == 200
    st = r.json()
    assert st["active"] is True
    assert st["mode"] == "expedition"
    assert st["stage"] == "initial_core"
    assert st["act_map"]["is_procedural"] is True

    core_id = st["starter"]["core_offers"][0]["core_id"]
    st = client.post("/api/journey/starter/core", json={"core_id": core_id, "mode": "expedition"}).json()
    assert st["stage"] == "initial_draft"

    for _ in range(3):
        pid = st["starter"]["draft_offers"][0]["power_id"]
        st = client.post("/api/journey/starter/draft", json={"power_id": pid, "mode": "expedition"}).json()

    assert st["stage"] == "map"
    assert len(st["build"]["grimoire_formation"]) == 6
    assert st["build"]["fragments"] == 40

    # Pick a combat entry node from map (guaranteed at least 1 combat entry or follow path to combat)
    avail = st["act_map"]["available_node_ids"]
    combat_entry = next(
        (nid for nid in avail if next(n for n in st["nodes"] if n["node_id"] == nid)["kind"] == "duel"),
        avail[0],
    )
    st = client.post("/api/journey/map/travel", json={"node_id": combat_entry, "mode": "expedition"}).json()

    # If entry was Prep/Event/Relic, resolve it and travel to a duel node
    if st["stage"] == "event":
        ch = next(c for c in st["event"]["choices"] if c["enabled"])
        st = client.post("/api/journey/event/choose", json={"choice_id": ch["choice_id"], "mode": "expedition"}).json()
        nxt = st["act_map"]["available_node_ids"][0]
        st = client.post("/api/journey/map/travel", json={"node_id": nxt, "mode": "expedition"}).json()

    if st["stage"] == "prep":
        # The optional challenge has no admission cost.
        st = client.post("/api/journey/prep/start-duel", json={"wager_id": "aposta_duelista", "mode": "expedition"}).json()
        assert st["stage"] == "match"
        assert st["build"]["fragments"] == 40

        # Simulate backend restart / reload mid-duel
        app_reloaded = create_app(data_dir=tmp_path)
        client_reloaded = TestClient(app_reloaded)
        reloaded = client_reloaded.get("/api/journey/session?mode=expedition").json()
        assert reloaded["stage"] == "match"
        assert reloaded["match"]["hand_number"] == st["match"]["hand_number"]
        assert reloaded["match"]["me"]["arcana"] == st["match"]["me"]["arcana"]
        assert reloaded["active_wager"]["objective"] == "clean_win"
        assert reloaded["active_wager"]["payout_fragments"] == 20
        assert reloaded["build"]["fragments"] == 40

        # Finish Duel -> REWARD -> MAP
        st = _play_match_to_finish(client_reloaded, reloaded, mode="expedition")
        assert st["stage"] == "reward"
        offer = st["reward"]["offers"][0]
        branch_id = offer["branches"][0]["upgrade_id"] if offer.get("branches") else None
        st = client_reloaded.post(
            "/api/journey/reward/claim",
            json={"offer_id": offer["offer_id"], "branch_upgrade_id": branch_id, "mode": "expedition"},
        ).json()
        assert st["stage"] == "map"

    # Overview exposes active Expedition and clean Chronicle slot
    ov = client.get("/api/journey/overview").json()
    assert ov["expedition"] is not None
    assert ov["chronicle"] is None
    assert client.get("/api/run/current").json()["active"] is False


def test_resume_legacy_paid_duel_refunds_once_and_preserves_terms(tmp_path):
    mode = "chronicle"
    manager = JourneySessionManager(tmp_path)
    state = manager.start_new_journey(202601, mode=mode)
    state = manager.pick_starter_core(state["starter"]["core_offers"][0]["core_id"], mode=mode)
    for _ in range(3):
        state = manager.pick_starter_draft(state["starter"]["draft_offers"][0]["power_id"], mode=mode)
    manager.travel_to_node("c1_gate", mode=mode)
    manager.start_duel(wager_id="contrato_pressao", mode=mode)
    snapshot = manager.snapshots.read(mode)
    wager = snapshot["active_wager"]
    wager.update(stake=25, payout_fragments=75)
    snapshot["build"]["fragments"] -= 25
    snapshot["fragments_spent_total"] += 25
    manager.snapshots.write(mode, snapshot)

    restored = JourneySessionManager(tmp_path)
    replayed = restored.build_payload(mode=mode)
    assert replayed["stage"] == "match"
    assert replayed["build"]["fragments"] == snapshot["build"]["fragments"] + 25
    assert replayed["fragments_spent_total"] == snapshot["fragments_spent_total"] - 25
    assert replayed["active_wager"]["payout_fragments"] == 50
    assert replayed["active_wager"]["stake"] == 0
    assert replayed["active_wager"]["rival_hand1_focus"] == snapshot["match_p1_hand1_focus"] == 1
    restored._persist(mode)
    assert JourneySessionManager(tmp_path).build_payload(mode=mode)["build"]["fragments"] == replayed["build"]["fragments"]
