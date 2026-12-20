"""Functional contracts for the isolated application profile and local snapshots."""

from concurrent.futures import ThreadPoolExecutor
import json
import secrets

from fastapi.testclient import TestClient
import pytest

from arcane_poker.api.app import create_app
from arcane_poker.persistence import json_files
from arcane_poker.persistence.writer_lock import exclusive_writer
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.models import JourneyStage


@pytest.fixture
def isolated_app(tmp_path):
    key = secrets.token_hex(32)

    def start(**options):
        return create_app(tmp_path, mode="isolated", session_key=key, **options)

    return start


def player(app):
    client = TestClient(app, base_url="https://testserver")
    response = client.get("/api/bootstrap")
    assert response.status_code == 200
    assert response.json()["local_tools"] is False
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["set-cookie"].startswith("__Host-arcane_preview=")
    assert "HttpOnly" in response.headers["set-cookie"] and "Secure" in response.headers["set-cookie"]
    return client


def snapshot(client, mode="expedition"):
    response = client.get(f"/api/journey/session?mode={mode}")
    assert response.status_code == 200
    return response.json()


def command(client, path, revision, **payload):
    return client.post(f"/api/journey/{path}", headers={"If-Match": revision}, json=payload)


def start_journey(client):
    response = command(client, "new", snapshot(client)["revision_token"])
    assert response.status_code == 200
    return response.json()


def test_independent_players_and_cache_eviction(isolated_app):
    app = isolated_app(session_capacity=2)

    def create(volume):
        client = player(app)
        response = client.post("/api/settings", json={"master_volume": volume})
        assert response.status_code == 200
        return client, start_journey(client)

    with ThreadPoolExecutor(max_workers=5) as workers:
        # Run controlled two-client groups so the test also works with a full, busy cache.
        batch = list(workers.map(create, (0.2, 0.8)))
    a, journey_a = batch[0]
    b, journey_b = batch[1]
    assert journey_a["journey_id"] != journey_b["journey_id"]
    assert journey_a["seed"] is None and "map_seed" not in journey_a["act_map"]
    assert a.get("/api/journey/overview").json()["expedition"]["seed"] is None
    assert command(b, "abandon", journey_a["revision_token"]).status_code == 412
    assert snapshot(b)["journey_id"] == journey_b["journey_id"]
    assert snapshot(a, "chronicle")["active"] is False

    c = player(app)
    assert snapshot(c)["active"] is False
    assert not c.get("/api/journey/records").json()["recent_runs"]
    assert snapshot(a)["journey_id"] == journey_a["journey_id"]
    assert a.get("/api/bootstrap").json()["profile"]["settings"]["master_volume"] == 0.2
    assert b.get("/api/bootstrap").json()["profile"]["settings"]["master_volume"] == 0.8


def test_same_revision_applies_once_and_survives_restart(isolated_app):
    app = isolated_app()
    client = player(app)
    first = start_journey(client)
    core = first["starter"]["core_offers"][0]["core_id"]
    revision = first["revision_token"]

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(lambda _: command(client, "starter/core", revision, core_id=core), range(2)))
    assert sorted(result.status_code for result in results) == [200, 412]
    final = snapshot(client)
    assert final["state_revision"] == first["state_revision"] + 1
    assert final["stage"] == "initial_draft"
    restarted = TestClient(isolated_app(), base_url="https://testserver", cookies=client.cookies)
    assert snapshot(restarted) == final
    assert command(restarted, "starter/core", revision, core_id=core).status_code == 412

    empty_revision = snapshot(player(app))["revision_token"]
    cleared = command(restarted, "abandon", final["revision_token"]).json()
    assert cleared["active"] is False and cleared["revision_token"] != empty_revision
    assert snapshot(TestClient(isolated_app(), base_url="https://testserver", cookies=client.cookies)) == cleared


def test_grimoire_reference_is_public_without_opening_a_player_session(isolated_app):
    client = TestClient(isolated_app(), base_url="https://testserver")
    reference = client.get("/api/grimoire/catalog")
    assert reference.status_code == 200
    assert "set-cookie" not in reference.headers
    catalog = reference.json()
    assert len({power["id"] for power in catalog["powers"]}) == 18
    assert {power["id"] for power in catalog["powers"]} >= {"investida_arcana", "transposicao_arcana"}
    assert len(catalog["profiles"]) == 1
    assert client.get("/api/grimoire/session").status_code == 401


def test_duel_is_private_and_resumes_after_reload(isolated_app):
    app = isolated_app()
    a, b = player(app), player(app)
    initial = a.get("/api/grimoire/session").json()
    catalog = a.get("/api/grimoire/catalog").json()
    assert len(catalog["profiles"]) == 1
    started = a.post("/api/grimoire/start", headers={"If-Match": initial["revision_token"]}, json={})
    assert started.status_code == 200
    saved = a.get("/api/grimoire/session").json()
    assert saved["active"] and "seed" not in saved["config"] and saved["match_telemetry"] == []
    assert b.get("/api/grimoire/session").json()["active"] is False
    assert a.post("/api/grimoire/start", headers={"If-Match": initial["revision_token"]}, json={}).status_code == 412
    resumed = TestClient(isolated_app(), base_url="https://testserver", cookies=a.cookies)
    assert resumed.get("/api/grimoire/session").json() == saved


def test_public_route_inventory_and_required_identity(tmp_path, isolated_app):
    app = isolated_app()
    paths = {getattr(route, "path", None) for route in app.routes}
    assert not {"/docs", "/openapi.json", "/api/ai/evaluate", "/api/run/migrate-legacy", "/audio-review"} & paths
    client = TestClient(app, base_url="https://testserver")
    assert client.get("/api/health").status_code == 200
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    assert client.get("/api/journey/overview").status_code == 401
    assert client.post("/api/settings", json={"muted": True}).status_code == 401
    client = player(app)
    assert client.get("/api/journey/overview").status_code == 200
    assert not (tmp_path / "players").exists()
    assert client.post("/api/settings", json={"ai_policy_mode": "random_baseline"}).status_code == 400
    assert client.post("/api/settings", json={"master_volume": 2}).status_code == 422
    assert client.post("/api/settings", json={"description": "x" * (16 * 1024)}).status_code == 413
    assert client.get("/api/journey/overview", headers={"Origin": "https://other.test"}).status_code == 403
    assert client.get("/api/lab/telemetry").status_code == 404


def test_persistence_error_preserves_committed_settings_and_journey(tmp_path, isolated_app, monkeypatch):
    client = player(isolated_app())
    initial = start_journey(client)
    real_replace = json_files.os.replace

    def interrupted(staged, target):
        if target.name in {"profile.json", "active_expedition.json"}:
            raise OSError("simulated write interruption")
        real_replace(staged, target)

    monkeypatch.setattr(json_files.os, "replace", interrupted)
    response = client.post("/api/settings", json={"muted": True})
    assert response.status_code == 503
    assert client.get("/api/bootstrap").json()["profile"]["settings"]["muted"] is False
    core = initial["starter"]["core_offers"][0]["core_id"]
    assert command(client, "starter/core", initial["revision_token"], core_id=core).status_code == 503
    assert snapshot(client) == initial
    assert not list(tmp_path.rglob(".arcane-*.tmp"))


def test_terminal_record_reconciles_after_interruption(tmp_path, monkeypatch):
    manager = JourneySessionManager(tmp_path)
    manager.start_new_journey(seed=12345)
    manager.run.stage = JourneyStage.ACT_COMPLETE
    manager._persist()

    def interrupted(**_):
        raise OSError("simulated interruption before recording completion")

    monkeypatch.setattr(manager.records_store, "record_completion", interrupted)
    with pytest.raises(OSError), manager.transaction():
        manager.conclude_expedition_voluntarily()

    resumed = JourneySessionManager(tmp_path)
    assert resumed.run.stage == JourneyStage.VOLUNTARY_END
    assert resumed.get_records()["total_expeditions_finished"] == 1
    assert JourneySessionManager(tmp_path).get_records()["total_expeditions_finished"] == 1


def test_incompatible_isolated_snapshot_is_preserved(tmp_path, isolated_app):
    client = player(isolated_app())
    start_journey(client)
    [save] = tmp_path.glob("players/*/progression_p04/active_expedition.json")
    broken = json.dumps({"schema_version": 2000}).encode()
    save.write_bytes(broken)
    restarted = TestClient(isolated_app(), base_url="https://testserver", cookies=client.cookies)
    recovery = restarted.get("/api/journey/session")
    assert recovery.status_code == 200
    assert recovery.json()["snapshot_issue"] == "incompatible_snapshot"
    headers = {"If-Match": recovery.json()["revision_token"]}
    assert restarted.post("/api/journey/new", headers=headers, json={}).status_code == 409
    assert save.read_bytes() == broken
    assert restarted.post("/api/journey/new", headers=headers, json={"replace_unreadable": True}).status_code == 200


def test_writer_lock_releases_after_shutdown(tmp_path):
    with exclusive_writer(tmp_path):
        with pytest.raises(RuntimeError, match="one writer"):
            with exclusive_writer(tmp_path):
                pytest.fail("The same directory admitted another writer")
    with exclusive_writer(tmp_path):
        assert (tmp_path / ".writer.lock").is_file()
