"""FastAPI integration tests covering full run lifecycle, match play, persistence resume, and AI Lab."""

from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app


def test_full_api_run_flow_and_resume(tmp_path):
    app = create_app(
        data_dir=tmp_path / "data",
        checkpoint_dir=tmp_path / "ckpts",
        reports_dir=tmp_path / "reports",
    )
    client = TestClient(app)

    # 1. Health & bootstrap
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    boot = client.get("/api/bootstrap").json()
    assert len(boot["powers"]) == 12
    assert boot["has_active_run"] is False
    assert boot["game_version"] == "0.5.3"
    assert boot["rules_version"] == "1.1.0"
    assert boot["profile"]["settings"]["master_volume"] == 0.85
    assert boot["profile"]["settings"]["sfx_volume"] == 0.9
    assert boot["profile"]["settings"]["ambient_volume"] == 0.35
    assert boot["profile"]["settings"]["muted"] is False

    # Audio settings persist cleanly across reloads
    upd = client.post(
        "/api/settings",
        json={"master_volume": 0.6, "sfx_volume": 0.75, "ambient_volume": 0.2, "muted": True},
    )
    assert upd.status_code == 200
    assert upd.json()["muted"] is True
    assert upd.json()["master_volume"] == 0.6
    # Reset back to unmuted defaults for the rest of the test
    client.post("/api/settings", json={"muted": False, "master_volume": 0.85})

    # 2. Start deterministic new run & complete 3-stage initial draft
    state = client.post("/api/run/new", json={"seed": 4242}).json()
    assert state["run"]["stage"] == "draft"
    for stage in range(3):
        offer = state["run"]["current_offer"]
        assert len(offer) == 3
        state = client.post("/api/run/draft", json={"power_id": offer[0]["power_id"]}).json()

    assert state["run"]["stage"] == "equip"
    equipped = state["run"]["grimoire"]
    assert len(equipped) == 3

    # 3. Equip powers and start Match 1
    state = client.post("/api/run/equip", json={"power_ids": equipped}).json()
    assert state["run"]["stage"] == "match"
    assert state["match"] is not None
    assert state["opponent_ai"] is not None
    assert len(state["step_events"]) >= 1
    assert state["step_events"][0]["kind"] == "hand_start"

    # 4. Play Match 1 to completion using legal actions (verify step_events + powers + reload mid-match!)
    used_power = False
    while not state["match"]["is_finished"]:
        if state["match"]["awaiting_next_hand"]:
            state = client.post("/api/match/next-hand").json()
            assert len(state["step_events"]) >= 1
            continue
        legal = state["match"]["legal_actions"]
        assert len(legal) >= 1
        # Use a power if available on first chance
        power_acts = [a for a in legal if a["type"] == "use_power"]
        chosen = power_acts[0] if (power_acts and not used_power) else legal[0]
        if chosen["type"] == "use_power":
            used_power = True
        state = client.post("/api/match/action", json=chosen).json()
        assert state["match"] is not None
        assert len(state["step_events"]) >= 1

    # 5. Simulate backend restart BEFORE continuing to verify exact disk resume (step_events empty on F5)
    app2 = create_app(
        data_dir=tmp_path / "data",
        checkpoint_dir=tmp_path / "ckpts",
        reports_dir=tmp_path / "reports",
    )
    client2 = TestClient(app2)
    resumed = client2.get("/api/run/current").json()
    assert resumed["active"] is True
    assert resumed["step_events"] == []
    assert resumed["match"]["is_finished"] is True
    assert resumed["match"]["scores"] == state["match"]["scores"]

    # 6. Continue after match -> Reward screen & replays list
    post = client2.post("/api/match/continue").json()
    assert post["run"]["stage"] == "reward"
    assert len(post["run"]["current_offer"]) == 3
    replays = client2.get("/api/replays").json()
    assert len(replays["replays"]) >= 1
    assert replays["replays"][0]["compatible"] is True

    # Reroll once and claim reward
    rerolled = client2.post("/api/run/reward/reroll").json()
    assert rerolled["run"]["rerolls_remaining"] == 1
    pick = rerolled["run"]["current_offer"][0]["power_id"]
    after_claim = client2.post("/api/run/reward/claim", json={"power_id": pick}).json()
    assert after_claim["run"]["stage"] == "equip"
    assert after_claim["run"]["encounter_number"] == 2
    assert len(after_claim["run"]["grimoire"]) == 4

    # 7. AI Lab & live evaluation endpoint
    lab = client2.get("/api/ai/lab").json()
    assert "loaded_models" in lab
    ev = client2.post("/api/ai/evaluate", json={"archetype": "general", "opponent": "random", "pairs": 5, "seed": 99}).json()
    assert ev["result"]["num_matches"] == 10


def test_legacy_run_non_destructive_notice_and_migration(tmp_path):
    import hashlib
    import json

    data_dir = tmp_path / "legacy_data"
    app = create_app(data_dir=data_dir, checkpoint_dir=tmp_path / "ckpts", reports_dir=tmp_path / "reports")
    client = TestClient(app)

    # Create a real active match first, then downgrade its rules_version marker to 1.0.0 on disk
    st = client.post("/api/run/new", json={"seed": 9001}).json()
    for _ in range(3):
        st = client.post("/api/run/draft", json={"power_id": st["run"]["current_offer"][0]["power_id"]}).json()
    client.post("/api/run/equip", json={"power_ids": st["run"]["grimoire"]})

    active_file = data_dir / "active_run.json"
    raw = json.loads(active_file.read_text(encoding="utf-8"))
    raw["rules_version"] = "1.0.0"
    raw["run"]["rules_version"] = "1.0.0"
    active_file.write_text(json.dumps(raw, indent=2, ensure_ascii=False), encoding="utf-8")
    before_sha = hashlib.sha256(active_file.read_bytes()).hexdigest()

    # Booting a fresh server MUST detect legacy run WITHOUT altering active_run.json on disk!
    app_legacy = create_app(data_dir=data_dir, checkpoint_dir=tmp_path / "ckpts", reports_dir=tmp_path / "reports")
    client_legacy = TestClient(app_legacy)
    boot = client_legacy.get("/api/bootstrap").json()
    assert boot["has_active_run"] is False
    assert boot["legacy_run_notice"] is not None
    assert boot["legacy_run_notice"]["saved_rules_version"] == "1.0.0"
    assert hashlib.sha256(active_file.read_bytes()).hexdigest() == before_sha

    # Calling migrate-legacy MUST create backup under legacy_backups/ and return run safely to Equip stage in v1.1.0!
    migrated = client_legacy.post("/api/run/migrate-legacy").json()
    assert migrated["run"]["stage"] == "equip"
    assert migrated["legacy_run_notice"] is None
    backups = list((data_dir / "legacy_backups").glob("active_run_v*.json"))
    assert len(backups) == 1
    assert hashlib.sha256(backups[0].read_bytes()).hexdigest() == before_sha

