"""Web identity and persistence contracts against an explicitly disposable database."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, contextmanager
from io import StringIO
import json
import os
from pathlib import Path
from secrets import token_urlsafe
from threading import Barrier, Event
import time
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

jwt = pytest.importorskip("jwt")
psycopg = pytest.importorskip("psycopg")
pytest.importorskip("psycopg_pool")

from cryptography.hazmat.primitives.asymmetric import ec
from psycopg import sql
from psycopg.conninfo import make_conninfo
from psycopg.types.json import Jsonb

from arcane_poker.api.app import create_app
from arcane_poker.api import web_runtime
from arcane_poker.api.observability import request_logger
from arcane_poker.api.web_runtime import SupabaseIdentity
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.persistence.postgres import (
    PostgresAccountDeleter,
    PostgresPlayerSnapshots,
    PostgresPlayerStore,
)
from arcane_poker.progression.models import JourneyStage
from arcane_poker.progression.records import ExpeditionRecordsStore

ORIGIN = "https://arcane.example.test"
SUPABASE_URL = "https://arcane.supabase.co"
EDGE = "test-edge-key-with-at-least-32-bytes"


@pytest.fixture
def token_factory(monkeypatch):
    private_key = ec.generate_private_key(ec.SECP256R1())
    jwk = jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    jwk.update(kid="test-key", alg="ES256")
    monkeypatch.setattr(jwt.PyJWKClient, "get_signing_keys", lambda self: [jwt.PyJWK(jwk)])

    def issue(owner=None, session_id=None, **overrides):
        now = int(time.time())
        claims = {
            "sub": str(owner or uuid4()), "session_id": str(session_id or uuid4()),
            "iss": f"{SUPABASE_URL}/auth/v1", "aud": "authenticated", "iat": now,
            "exp": now + 600, "role": "authenticated", "is_anonymous": True,
        }
        return jwt.encode({**claims, **overrides}, private_key, algorithm="ES256", headers={"kid": "test-key"})

    return issue


@pytest.fixture(scope="module")
def postgres():
    dsn = os.environ.get("ARCANE_TEST_PG_ADMIN")
    if not dsn:
        pytest.skip("Set ARCANE_TEST_PG_ADMIN to a new disposable PostgreSQL cluster")
    with psycopg.connect(dsn, autocommit=True) as admin:
        assert admin.execute("select current_database()").fetchone()[0] == "arcane_goal09_test"
        assert not admin.execute("select to_regnamespace('auth')").fetchone()[0]
        admin.execute("create role anon; create role authenticated; create role service_role; create role supabase_auth_admin")
        admin.execute("create schema auth; create table auth.users (id uuid primary key, deleted_at timestamptz)")
        admin.execute("create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade)")
        admin.execute("create schema storage; create table storage.objects (owner uuid, owner_id text)")
        migration = next((Path(__file__).parents[1] / "supabase" / "migrations").glob("*_private_player_storage.sql"))
        overlay = Path(__file__).parents[1] / "supabase/operations/account-deletion-v3.install.sql"
        runtime_password = token_urlsafe(32)
        deletion_password = token_urlsafe(32)
        with admin.transaction():
            admin.execute(migration.read_text(encoding="utf-8"))
            admin.execute(sql.SQL("alter role arcane_runtime login password {}").format(sql.Literal(runtime_password)))
            admin.execute("revoke execute on function arcane_private.active_session(uuid) from arcane_runtime")
            admin.execute("revoke insert, update, delete on arcane_private.player_state from arcane_runtime")
            admin.execute("revoke insert, delete on arcane_private.journey_completion from arcane_runtime")
        admin.execute(overlay.read_text(encoding="utf-8"))
        with admin.transaction():
            admin.execute("grant execute on function arcane_private.active_session(uuid) to arcane_runtime")
            admin.execute("grant insert, update, delete on arcane_private.player_state to arcane_runtime")
            admin.execute("grant insert, delete on arcane_private.journey_completion to arcane_runtime")
            admin.execute("grant execute on function arcane_private.delete_account(uuid, uuid) to arcane_account_executor")
            admin.execute(sql.SQL("alter role arcane_account_executor login password {}").format(sql.Literal(deletion_password)))
        try:
            yield (admin, make_conninfo(dsn, user="arcane_runtime", password=runtime_password),
                   make_conninfo(dsn, user="arcane_account_executor", password=deletion_password))
        finally:
            admin.execute("drop schema arcane_private, auth, storage cascade")
            admin.execute("drop role arcane_account_executor, arcane_runtime, supabase_auth_admin, service_role, authenticated, anon")


@pytest.fixture
def web(postgres, monkeypatch, token_factory):
    admin, dsn, deletion_dsn = postgres
    monkeypatch.setenv("ARCANE_WEB_ORIGIN", ORIGIN)
    monkeypatch.setenv("ARCANE_EDGE_KEY", EDGE)
    monkeypatch.setenv("ARCANE_SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("ARCANE_DATABASE_URL", dsn)
    monkeypatch.setenv("ARCANE_ACCOUNT_DELETE_DATABASE_URL", deletion_dsn)

    def player(**claims):
        owner, session_id = uuid4(), uuid4()
        admin.execute("insert into auth.users values (%s)", (owner,))
        admin.execute("insert into auth.sessions values (%s, %s)", (session_id, owner))
        headers = {"Authorization": f"Bearer {token_factory(owner, session_id, **claims)}"}
        return owner, session_id, headers

    @contextmanager
    def start():
        with TestClient(create_app(mode="web"), headers={"X-Arcane-Edge-Key": EDGE}) as client:
            yield client

    return admin, player, start, dsn


def test_web_validates_jwt_claims_and_signature(token_factory):
    from starlette.requests import Request

    identity = SupabaseIdentity(SUPABASE_URL)
    token = token_factory()

    def request(value):
        return Request({"type": "http", "headers": [(b"authorization", f"Bearer {value}".encode())]})

    assert identity.principal(request(token)).anonymous is True
    other_key = ec.generate_private_key(ec.SECP256R1())
    forged = jwt.encode(jwt.decode(token, options={"verify_signature": False}), other_key,
                        algorithm="ES256", headers={"kid": "test-key"})
    from fastapi import HTTPException

    for rejected in (forged, token_factory(exp=1), token_factory(iss="https://other.example"),
                     token_factory(aud="other"), token_factory(role="service_role"), token_factory(sub="invalid")):
        with pytest.raises(HTTPException) as error:
            identity.principal(request(rejected))
        assert error.value.status_code == 401


def test_web_player_isolation_durable_revision_and_account_deletion(web):
    admin, player, start, dsn = web
    owner, session_id, auth = player()
    _, _, another = player(is_anonymous=False)
    with start() as client:
        assert client.get("/api/health", headers={"X-Arcane-Edge-Key": ""}).status_code == 200
        assert client.get("/api/bootstrap", headers={"X-Arcane-Edge-Key": ""}).status_code == 403
        assert client.get("/api/ready").status_code == 200
        guest = client.get("/api/bootstrap")
        assert guest.json()["account"] == "none" and "set-cookie" not in guest.headers
        assert client.get("/api/journey/session").status_code == 401
        assert client.get("/api/lab/session").status_code == 404
        assert client.post("/api/settings", headers=auth, json={"muted": True}).status_code == 403
        assert client.post("/api/settings", headers={**auth, "Origin": ORIGIN}, json={"muted": True}).status_code == 200
        empty = client.get("/api/journey/session", headers=auth).json()
        attempted = {**auth, "Origin": ORIGIN, "If-Match": empty["revision_token"]}
        created = client.post("/api/journey/new", headers=attempted, json={})
        assert created.status_code == 200
        assert created.headers["cache-control"] == "private, no-store"
        assert created.json()["seed"] is None and "map_seed" not in created.json()["act_map"]
        assert client.post("/api/journey/new", headers=attempted, json={}).status_code == 412
        assert not client.get("/api/journey/session", headers=another).json()["active"]
        assert client.get("/api/bootstrap", headers=another).json()["account"] == "registered"
        duel = client.get("/api/grimoire/session", headers=auth).json()
        saved_duel = client.post("/api/grimoire/start", headers={**attempted, "If-Match": duel["revision_token"]}, json={})
        assert saved_duel.status_code == 200
        assert "seed" not in saved_duel.json()["config"]

    with start() as client:
        assert client.get("/api/journey/session", headers=auth).json()["revision_token"] == created.json()["revision_token"]
        assert client.get("/api/grimoire/session", headers=auth).json()["revision_token"] == saved_duel.json()["revision_token"]
        assert client.get("/api/bootstrap", headers=auth).json()["profile"]["settings"]["muted"] is True
        with psycopg.connect(dsn) as conn:
            assert conn.execute("select count(*) from arcane_private.player_state").fetchone() == (0,)
        with admin.transaction():
            admin.execute("set local role authenticated")
            with pytest.raises(psycopg.errors.InsufficientPrivilege), admin.transaction():
                admin.execute("select payload from arcane_private.player_state")

        assert client.post("/api/account/delete", headers={**auth, "Origin": ORIGIN}).status_code == 204
        assert client.get("/api/journey/session", headers=auth).status_code == 401
        assert admin.execute("select count(*) from arcane_private.player_state where owner_id = %s", (owner,)).fetchone() == (0,)
        assert not admin.execute("select 1 from auth.sessions where id = %s", (session_id,)).fetchone()


def test_web_record_and_snapshot_commit_together(web, monkeypatch):
    admin, player, start, dsn = web
    owner, session_id, auth = player()
    store = PostgresPlayerStore(dsn)
    store.pool.open()
    try:
        with start() as client:
            base = client.get("/api/journey/session", headers=auth).json()["revision_token"]
            headers = {**auth, "Origin": ORIGIN, "If-Match": base}
            original = client.post("/api/journey/new", headers=headers, json={}).json()
            with store.player(str(owner), str(session_id)) as snapshots:
                saved = snapshots.read("expedition")
                saved["stage"] = JourneyStage.ACT_COMPLETE.value
                snapshots.write("expedition", saved)

            real_record = ExpeditionRecordsStore.record_completion

            def interrupted(self, **data):
                real_record(self, **data)
                raise OSError("simulated interruption after SQL writes")

            headers["If-Match"] = original["revision_token"]
            monkeypatch.setattr(ExpeditionRecordsStore, "record_completion", interrupted)
            assert client.post("/api/journey/act/conclude", headers=headers, json={}).status_code == 503
            assert client.get("/api/journey/session", headers=auth).json()["stage"] == "act_complete"
            assert admin.execute("select count(*) from arcane_private.journey_completion where owner_id = %s", (owner,)).fetchone() == (0,)
            monkeypatch.setattr(ExpeditionRecordsStore, "record_completion", real_record)
            ready = Barrier(2, timeout=5)

            def conclude():
                ready.wait()
                return client.post("/api/journey/act/conclude", headers=headers, json={}).status_code

            with ThreadPoolExecutor(max_workers=2) as pool:
                first = pool.submit(conclude)
                second = pool.submit(conclude)
                assert sorted((first.result(), second.result())) == [200, 412]

        # A client that missed the response can reconnect with only its old revision.
        with start() as client:
            recovered = client.get("/api/journey/session", headers=auth).json()
            assert recovered["revision_token"] != original["revision_token"]
            assert client.post("/api/journey/act/conclude", headers=headers, json={}).status_code == 412
            assert client.get("/api/journey/records", headers=auth).json()["total_expeditions_finished"] == 1
    finally:
        store.pool.close()


def write_snapshot(admin, owner, slot, payload):
    admin.execute(
        """insert into arcane_private.player_state(owner_id, slot, payload) values (%s, %s, %s)
           on conflict (owner_id, slot) do update set payload = excluded.payload""",
        (owner, slot, Jsonb(payload)),
    )


def read_snapshot(admin, owner, slot):
    return admin.execute(
        "select payload from arcane_private.player_state where owner_id = %s and slot = %s", (owner, slot),
    ).fetchone()[0]


def fixture_snapshot(case):
    path = Path(__file__).parent / "fixtures" / "snapshot_compatibility" / f"{case}.json"
    return json.loads(path.read_text(encoding="utf-8"))["snapshot"]


def test_web_retries_locked_historical_grimoire_without_changing_its_rules(web, monkeypatch):
    admin, player, start, _ = web
    owner, session, auth = player()
    historical = fixture_snapshot("grimoire-v4")
    assert "rules_version" not in historical
    write_snapshot(admin, owner, "grimoire", historical)
    request_log = StringIO()
    monkeypatch.setattr(request_logger.handlers[0], "stream", request_log)

    path = "/api/grimoire"
    with start() as client:
        before = client.get(f"{path}/session", headers=auth).json()
        assert before["match"]["awaiting_next_hand"]
        assert before["match"]["grimoire"]["adaptation_min_hands"] == 2
        assert read_snapshot(admin, owner, "grimoire") == historical
        command = {
            "hand_number": before["match"]["hand_number"],
            "decision_token": before["grimoire_token"],
        }
        headers = {**auth, "Origin": ORIGIN}
        blocked_id = str(uuid4())
        owner_lock = int.from_bytes(owner.bytes[:8], byteorder="big", signed=True)
        with admin.transaction():
            admin.execute("select pg_advisory_xact_lock(%s)", (owner_lock,))
            blocked = client.post(f"{path}/next-hand", headers={**headers, "X-Request-Id": blocked_id}, json=command)

        assert blocked.status_code == 503
        assert blocked.json()["message_key"] == "errors.serverBusy"
        assert blocked.headers["retry-after"] == "2"
        assert blocked.headers["cache-control"] == "private, no-store"
        assert blocked.headers["x-request-id"] == blocked_id
        assert read_snapshot(admin, owner, "grimoire") == historical

        continued = client.post(f"{path}/next-hand", headers=headers, json=command)
        assert continued.status_code == 200, continued.json()
        after = continued.json()
        assert after["match"]["hand_number"] == command["hand_number"] + 1
        assert after["match"]["rules_version"] == "lab-p03:4"
        assert after["match"]["grimoire"]["adaptation_min_hands"] == 2
        assert "seed" not in after["config"] and "opponent_powers" not in after["config"]
        assert "deck_order" not in after["match"]["board"]
        written = read_snapshot(admin, owner, "grimoire")
        assert written["rules_version"] == written["config"]["rules_version"] == "lab-p03:4"

    with start() as client:
        resumed = client.get(f"{path}/session", headers=auth).json()
        assert resumed["match"] == after["match"]
        assert resumed["revision_token"] == after["revision_token"]
        stale = client.post(f"{path}/next-hand", headers=headers, json=command)
        assert stale.status_code == 412
        assert read_snapshot(admin, owner, "grimoire") == written

    log = request_log.getvalue()
    entry = next(row for row in map(json.loads, log.splitlines()) if row["request_id"] == blocked_id)
    assert entry["route"] == f"{path}/next-hand"
    assert entry["status"] == 503 and entry["error_code"] == "capacity_exhausted"
    token = auth["Authorization"].removeprefix("Bearer ")
    for private_value in (str(owner), str(session), token, command["decision_token"], EDGE):
        assert private_value not in log


def test_web_isolates_snapshot_recovery_and_preserves_unreadable_progress(web):
    admin, player, start, _ = web
    owner, _, auth = player()
    write_snapshot(admin, owner, "chronicle", {"rules_version": "1.0.0"})
    write_snapshot(admin, owner, "grimoire", fixture_snapshot("grimoire-v4"))
    with start() as client:
        def get(path):
            return client.get("/api/" + path, headers=auth)

        def post(path, saved, **body):
            headers = {**auth, "Origin": ORIGIN, "If-Match": saved["revision_token"]}
            return client.post("/api/" + path, headers=headers, json=body)

        assert get("journey/catalog").status_code == get("grimoire/catalog").status_code == 200
        assert get("journey/records").json()["total_expeditions_finished"] == 0
        assert get("journey/overview").json()["chronicle"] is None
        assert get("grimoire/session").json()["match"]["rules_version"] == "lab-p03:4"
        expedition = get("journey/session?mode=expedition").json()
        healthy = post("journey/new", expedition, mode="expedition").json()
        original = get("journey/session?mode=chronicle").json()
        assert original["snapshot_issue"] == "incompatible_snapshot"
        assert post("journey/new", original, mode="chronicle").status_code == 409
        assert post("journey/abandon", original, mode="chronicle").status_code == 409
        assert read_snapshot(admin, owner, "chronicle") == {"rules_version": "1.0.0"}

        damaged = fixture_snapshot("chronicle-v5")
        damaged["match_action_trace"][0] = [0, {"type": "invalid-action"}]
        write_snapshot(admin, owner, "chronicle", damaged)
        corrupt = get("journey/session?mode=chronicle").json()
        assert corrupt["snapshot_issue"] == "corrupt_snapshot"
        assert post("journey/abandon", original, mode="chronicle", replace_unreadable=True).status_code == 412
        assert post("journey/new", corrupt, mode="chronicle").status_code == 422
        assert read_snapshot(admin, owner, "chronicle") == damaged
        assert get("journey/overview").json()["expedition"]["journey_id"] == healthy["journey_id"]
        assert get("journey/session?mode=expedition").json()["revision_token"] == healthy["revision_token"]

        barrier = Barrier(2, timeout=5)
        def recover():
            barrier.wait()
            return post("journey/abandon", corrupt, mode="chronicle", replace_unreadable=True).status_code

        with ThreadPoolExecutor(2) as workers:
            first, second = (workers.submit(recover) for _ in range(2))
            assert sorted([first.result(), second.result()]) == [200, 412]
        empty = get("journey/session?mode=chronicle").json()
        assert not empty["active"] and "snapshot_issue" not in empty
        assert post("journey/new", empty, mode="chronicle").json()["active"]

        future = fixture_snapshot("grimoire-v5")
        future["schema_version"] = 99
        write_snapshot(admin, owner, "grimoire", future)
        duel = get("grimoire/session").json()
        assert duel["snapshot_issue"] == "incompatible_snapshot"
        assert get("grimoire/catalog").status_code == 200
        assert post("grimoire/start", duel).status_code == 409
        assert read_snapshot(admin, owner, "grimoire") == future
        assert post("grimoire/start", duel, replace_unreadable=True).json()["match"]["rules_version"] == "lab-p03:5"


def test_web_profile_and_records_errors_are_scoped(web, monkeypatch):
    admin, player, start, _ = web
    owner, _, auth = player()
    write_snapshot(admin, owner, "profile", {"schema_version": 40, "settings": {"muted": True}})
    write_snapshot(admin, owner, "records", {"schema_version": 1, "recent_runs": "corrupt"})
    with start() as client:
        bootstrap = client.get("/api/bootstrap", headers=auth)
        assert bootstrap.status_code == 200 and bootstrap.json()["account"] == "visitor"
        assert bootstrap.json()["profile_issue"] == "incompatible_snapshot"
        rejected = client.post("/api/settings", headers={**auth, "Origin": ORIGIN}, json={"muted": False})
        assert rejected.status_code == 409
        assert read_snapshot(admin, owner, "profile")["settings"]["muted"] is True
        response = client.get("/api/journey/records", headers=auth)
        assert response.status_code == 422
        assert response.json()["message_key"] == "errors.snapshotCorrupt"
        overview = client.get("/api/journey/overview", headers=auth)
        assert overview.json()["records_issue"] == "corrupt_snapshot"
        healthy = client.get("/api/journey/session", headers=auth)
        assert healthy.json()["records"] is None and "snapshot_issue" not in healthy.json()

        read = PostgresPlayerSnapshots.read
        def interrupted(self, slot):
            if slot == "chronicle":
                raise OSError("simulated storage transport failure")
            return read(self, slot)

        monkeypatch.setattr(PostgresPlayerSnapshots, "read", interrupted)
        failed = client.get("/api/journey/session?mode=chronicle", headers=auth)
        assert failed.status_code == 503 and failed.json()["message_key"] == "errors.progressUnavailable"
        assert client.get("/api/journey/session?mode=expedition", headers=auth).status_code == 200
        assert client.get("/api/journey/catalog", headers=auth).status_code == 200


def test_web_overview_reuses_only_the_same_validated_duel_snapshot(web, monkeypatch):
    admin, player, start, _ = web
    owner, session, auth = player()
    other_owner, _, other = player()
    snapshot = fixture_snapshot("chronicle-v5")
    write_snapshot(admin, owner, "chronicle", snapshot)
    write_snapshot(admin, other_owner, "chronicle", snapshot)
    replay = LabMatchEngine.replay_match
    replay_count = 0

    def count_replay(cls, **kwargs):
        nonlocal replay_count
        replay_count += 1
        return replay(**kwargs)

    monkeypatch.setattr(LabMatchEngine, "replay_match", classmethod(count_replay))
    with start() as client:
        route = "/api/journey/overview"
        overview = client.get(route, headers=auth).json()
        assert overview["chronicle"]["journey_id"] == snapshot["journey_id"]
        assert overview["chronicle"]["seed"] is None and overview["expedition"] is None
        assert client.get(route, headers=auth).json() == overview
        assert replay_count == 1

        # Even identical bytes need their own validation under a different owner.
        assert client.get(route, headers=other).json() == overview
        assert replay_count == 2
        assert client.get("/api/journey/session?mode=chronicle", headers=auth).json()["active"]
        assert replay_count == 3

        # The preview must disappear if unprojected state corrupts the replay.
        damaged = fixture_snapshot("chronicle-v5")
        damaged["match_action_trace"][0] = [0, {"type": "invalid-action"}]
        write_snapshot(admin, owner, "chronicle", damaged)
        assert client.get(route, headers=auth).json()["chronicle"] is None
        assert replay_count == 4
        unusable = client.get("/api/journey/session?mode=chronicle", headers=auth).json()
        assert unusable["snapshot_issue"] == "corrupt_snapshot"
        assert read_snapshot(admin, owner, "chronicle") == damaged

        write_snapshot(admin, owner, "chronicle", snapshot)
        assert client.get(route, headers=auth).json() == overview
        admin.execute("delete from auth.sessions where id = %s", (session,))
        assert client.get(route, headers=auth).status_code == 401

    with start() as restarted:
        assert restarted.get(route, headers=other).json() == overview
        assert replay_count == 6


def test_player_transaction_groups_local_timeouts_without_leaking_them(web):
    _, player, _, dsn = web
    owner, session, _ = player()
    store = PostgresPlayerStore(dsn, pool_size=1)
    with store.pool:
        for read_only, expected in ((False, "off"), (True, "on")):
            with store.player(str(owner), str(session), read_only=read_only) as snapshots:
                assert snapshots.conn.execute(
                    """select current_setting('statement_timeout'),
                              current_setting('idle_in_transaction_session_timeout'),
                              current_setting('lock_timeout'),
                              current_setting('transaction_read_only')"""
                ).fetchone() == ("4s", "12s", "750ms", expected)
            with store.pool.connection() as db:
                assert db.execute(
                    """select current_setting('statement_timeout'),
                              current_setting('idle_in_transaction_session_timeout'),
                              current_setting('lock_timeout')"""
                ).fetchone() == ("0", "0", "0")


def test_web_admission_keeps_guest_and_player_capacity_separate(web, token_factory, monkeypatch):
    _, player, start, _ = web
    _, _, auth = player()
    monkeypatch.setattr(web_runtime, "monotonic", lambda: 100.0)
    origin_a = {"X-Arcane-Client-IP": "192.0.2.10"}
    origin_b = {"X-Arcane-Client-IP": "192.0.2.20"}
    with start() as client, ThreadPoolExecutor(5) as threads:
        def bootstrap(headers):
            return client.get("/api/bootstrap", headers=headers)

        guest = threads.submit(lambda: [bootstrap(origin_a) for _ in range(30)])
        invalid = threads.submit(lambda: [
            bootstrap({**origin_a, "Authorization": "Bearer invalid"}) for _ in range(52)
        ])
        valid = threads.submit(lambda: [bootstrap({**auth, **origin_b}) for _ in range(10)])
        assert {r.status_code for r in guest.result()} == {200, 429}
        assert {r.status_code for r in invalid.result()} == {401, 429}
        assert {r.status_code for r in valid.result()} == {200}
        # A single account is limited even when its trusted client network changes.
        for _ in range(18):
            assert bootstrap({**auth, **origin_b}).status_code == 200
        personal = bootstrap({**auth, "X-Arcane-Client-IP": "192.0.2.21"})
        assert personal.status_code == 429 and personal.headers["Retry-After"] == "2"
        # The authenticated service limit bounds work across verified owners.
        for index in range(36):
            assert bootstrap({
                "Authorization": f"Bearer {token_factory()}",
                "X-Arcane-Client-IP": f"198.51.100.{index + 1}",
            }).status_code == 401  # valid token, inactive DB session
        overloaded = bootstrap({"Authorization": f"Bearer {token_factory()}"})
        assert overloaded.status_code == 503 and overloaded.json()["message_key"] == "errors.serverBusy"


def test_delete_keeps_gameplay_pool_free_and_serializes_owner(web, token_factory):
    admin, player, start, dsn = web
    owner, session, auth = player()
    _, other_session, other = player()
    _, revoked_session, revoked = player()
    admin.execute("delete from auth.sessions where id = %s", (revoked_session,))
    mismatched = {"Authorization": f"Bearer {token_factory(owner, other_session)}"}
    owner_headers = {**auth, "Origin": ORIGIN}
    lock_key = int.from_bytes(owner.bytes[:8], byteorder="big", signed=True)

    with start() as first, start() as second:
        for denied in (revoked, mismatched):
            assert first.post("/api/account/delete", headers={**denied, "Origin": ORIGIN}).status_code == 401
        with psycopg.connect(dsn) as held:
            held.execute("select pg_advisory_xact_lock(%s)", (lock_key,))
            assert first.post("/api/account/delete", headers=owner_headers).status_code == 503
            assert second.post("/api/settings", headers={**other, "Origin": ORIGIN}, json={"muted": False}).status_code == 200
            assert admin.execute("select 1 from auth.sessions where id = %s", (session,)).fetchone() == (1,)
        assert second.post("/api/account/delete", headers=owner_headers).status_code == 204
        assert first.get("/api/bootstrap", headers=auth).status_code == 401


def test_account_deletion_drains_a_prior_write(web, monkeypatch):
    admin, player, start, _ = web
    owner, _, auth = player()
    headers = {**auth, "Origin": ORIGIN}
    entered_write = Event()
    release_write = Event()
    write_snapshot_record = PostgresPlayerSnapshots.write

    def held_write(self, slot, payload):
        entered_write.set()
        assert release_write.wait(8)
        write_snapshot_record(self, slot, payload)

    monkeypatch.setattr(PostgresPlayerSnapshots, "write", held_write)
    with start() as first, start() as second, ThreadPoolExecutor(1) as threads:
        saving = threads.submit(first.post, "/api/settings", headers=headers, json={"muted": True})
        try:
            assert entered_write.wait(8)
            assert second.post("/api/account/delete", headers=headers).status_code == 503
            assert admin.execute("select 1 from auth.users where id = %s", (owner,)).fetchone() == (1,)
        finally:
            release_write.set()
        assert saving.result().status_code == 200
        assert read_snapshot(admin, owner, "profile")["settings"]["muted"] is True
        assert second.post("/api/account/delete", headers=headers).status_code == 204
    assert admin.execute("select 1 from auth.users where id = %s", (owner,)).fetchone() is None


def test_account_deletion_recovers_after_restart(web, monkeypatch):
    admin, player, start, _ = web
    owner, session, auth = player()
    headers = {**auth, "Origin": ORIGIN}

    def interrupted(self, owner_id, session_id):
        with psycopg.connect(self.dsn) as conn:
            assert conn.execute("select arcane_private.delete_account(%s, %s)", (owner_id, session_id)).fetchone() == (True,)
            raise OSError("Connection lost before commit")

    with monkeypatch.context() as patch:
        patch.setattr(PostgresAccountDeleter, "delete", interrupted)
        with start() as first:
            assert first.post("/api/account/delete", headers=headers).status_code == 503
    assert admin.execute("select 1 from auth.sessions where id = %s", (session,)).fetchone() == (1,)
    with start() as restarted:
        assert restarted.post("/api/settings", headers=headers, json={"muted": True}).status_code == 200
        assert restarted.post("/api/account/delete", headers=headers).status_code == 204
    assert admin.execute("select 1 from auth.users where id = %s", (owner,)).fetchone() is None


def test_account_deletion_timeout_can_follow_committed_delete(web, monkeypatch):
    _, player, start, _ = web
    _, _, auth = player()
    _, _, other = player()
    delete = PostgresAccountDeleter.delete

    def commit_then_timeout(self, owner_id, session_id):
        delete(self, owner_id, session_id)
        raise OSError("Response lost after commit")

    headers = {**auth, "Origin": ORIGIN}
    with monkeypatch.context() as patch:
        patch.setattr(PostgresAccountDeleter, "delete", commit_then_timeout)
        with start() as first:
            assert first.post("/api/account/delete", headers=headers).status_code == 503
    with start() as restarted:
        assert restarted.post("/api/account/delete", headers=headers).status_code == 204
        assert restarted.get("/api/journey/session", headers=auth).status_code == 401
        assert restarted.get("/api/journey/session", headers=other).status_code == 200


def test_web_pool_exhaustion_is_retryable_and_recovers(web, monkeypatch):
    _, _, start, _ = web
    stores = []
    original = PostgresPlayerStore.__init__

    def configure(self, *args, **kwargs):
        original(self, *args, **kwargs)
        stores.append(self)
        self.pool.timeout = 0.2

    monkeypatch.setattr(PostgresPlayerStore, "__init__", configure)
    with start() as client:
        with ExitStack() as leases:
            for _ in range(4):
                leases.enter_context(stores[0].pool.connection(timeout=3))
            result = client.get("/api/ready")
            assert result.status_code == 503
            assert result.json()["message_key"] == "errors.serverBusy"
            assert result.headers["Retry-After"] == "2"
        assert client.get("/api/ready").status_code == 200
