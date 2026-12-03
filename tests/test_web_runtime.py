"""Web identity and persistence contracts against an explicitly disposable database."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import os
from pathlib import Path
from secrets import token_urlsafe
from threading import Barrier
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

from arcane_poker.api.app import create_app
from arcane_poker.api.web_runtime import SupabaseIdentity
from arcane_poker.persistence.postgres import PostgresPlayerStore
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
        admin.execute("create role anon; create role authenticated; create role service_role")
        admin.execute("create schema auth; create table auth.users (id uuid primary key)")
        admin.execute("create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade)")
        migration = next((Path(__file__).parents[1] / "supabase" / "migrations").glob("*_private_player_storage.sql"))
        runtime_password = token_urlsafe(32)
        with admin.transaction():
            admin.execute(migration.read_text(encoding="utf-8"))
            admin.execute(sql.SQL("alter role arcane_runtime login password {}").format(sql.Literal(runtime_password)))
        yield admin, make_conninfo(dsn, user="arcane_runtime", password=runtime_password)


@pytest.fixture
def web(postgres, monkeypatch, token_factory):
    admin, dsn = postgres
    monkeypatch.setenv("ARCANE_WEB_ORIGIN", ORIGIN)
    monkeypatch.setenv("ARCANE_EDGE_KEY", EDGE)
    monkeypatch.setenv("ARCANE_SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("ARCANE_SUPABASE_SECRET_KEY", "sb_secret_test")
    monkeypatch.setenv("ARCANE_DATABASE_URL", dsn)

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

    identity = SupabaseIdentity(SUPABASE_URL, "sb_secret_test")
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


def test_web_player_isolation_durable_revision_and_account_deletion(web, monkeypatch):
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

        monkeypatch.setattr(SupabaseIdentity, "delete_user", lambda self, principal: admin.execute(
            "delete from auth.users where id = %s", (principal.owner,),
        ))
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
