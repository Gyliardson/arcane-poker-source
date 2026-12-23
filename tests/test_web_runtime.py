"""Web identity and persistence contracts against an explicitly disposable database."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, contextmanager
from io import StringIO
import json
import os
from pathlib import Path
from secrets import token_urlsafe
import subprocess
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
from arcane_poker.api.feedback_routes import FeedbackSettings, TRANSFER_CONSENT_VERSION, parse_feedback
from arcane_poker.api.hosted_config import PRODUCTION_ORIGIN, STAGING_ORIGIN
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
            # Valid fixtures represent sessions issued before the request, away from the clock boundary.
            "iss": f"{SUPABASE_URL}/auth/v1", "aud": "authenticated", "iat": now - 5,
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
        feedback_migration = next(migration.parent.glob("*_private_feedback.sql"))
        operations_migration = next(migration.parent.glob("*_feedback_operations.sql"))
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
            runtime_dsn = make_conninfo(dsn, user="arcane_runtime", password=runtime_password)
            deletion_dsn = make_conninfo(dsn, user="arcane_account_executor", password=deletion_password)
            store = PostgresPlayerStore(runtime_dsn)
            with store.pool:
                store.readiness()
                with pytest.raises(OSError):
                    store.readiness(feedback=True)
            with pytest.MonkeyPatch.context() as config:
                for key, value in {
                    "ARCANE_DEPLOY_ENVIRONMENT": "",
                    "ARCANE_WEB_ORIGIN": ORIGIN,
                    "ARCANE_EDGE_KEY": EDGE,
                    "ARCANE_SUPABASE_URL": SUPABASE_URL,
                    "ARCANE_DATABASE_URL": runtime_dsn,
                    "ARCANE_ACCOUNT_DELETE_DATABASE_URL": deletion_dsn,
                    "ARCANE_FEEDBACK_ENABLED": "0",
                }.items():
                    config.setenv(key, value)
                with TestClient(create_app(mode="web"), headers={"X-Arcane-Edge-Key": EDGE}) as client:
                    assert client.get("/api/ready").status_code == 200
                    assert client.get("/api/bootstrap").status_code == 200
                    assert client.get("/api/feedback/status").status_code == 404
            consent_migration = next(migration.parent.glob("*_feedback_transfer_consent.sql"))
            for item in (feedback_migration, operations_migration, consent_migration):
                with admin.transaction():
                    admin.execute(item.read_text(encoding="utf-8"))
                    verification = item.parent.parent / "verification" / item.name
                    admin.execute(verification.read_text(encoding="utf-8"))
            yield (admin, runtime_dsn, deletion_dsn)
        finally:
            admin.execute("drop schema arcane_private, auth, storage cascade")
            admin.execute("drop role arcane_feedback_triage, arcane_feedback_maintenance, arcane_account_executor,"
                          " arcane_runtime, supabase_auth_admin, service_role, authenticated, anon")


def test_hosted_strategic_catalog_is_available_before_visitor_entry(web):
    _, _, start, _ = web
    with start() as client:
        assert client.get("/api/bootstrap").json()["account"] == "none"
        response = client.get("/api/grimoire/catalog")
        assert response.status_code == 200
        assert "set-cookie" not in response.headers
        powers = response.json()["powers"]
        assert len({power["id"] for power in powers}) == 18
        assert "investida_arcana" in {power["id"] for power in powers}
        assert client.get("/api/grimoire/session").status_code == 401
        assert client.post("/api/grimoire/action", json={"type": "pass"}, headers={"Origin": ORIGIN}).status_code == 401


def test_hosted_onboarding_follows_the_runtime_flag(web, monkeypatch):
    _, _, start, _ = web
    monkeypatch.delenv("ARCANE_CHRONICLES_ONBOARDING", raising=False)
    with start() as client:
        assert client.get("/api/bootstrap").json()["chronicles_onboarding"] is True
        assert client.get("/api/rules/reference").status_code == 200
        assert client.post("/api/chronicles/practice", json={"version": 1, "history": []},
                           headers={"Origin": ORIGIN}).status_code == 200

    monkeypatch.setenv("ARCANE_CHRONICLES_ONBOARDING", "0")
    with start() as client:
        assert client.get("/api/bootstrap").json()["chronicles_onboarding"] is False
        assert client.get("/api/rules/reference").status_code == 200
        assert client.post("/api/chronicles/practice", json={"version": 1, "history": []},
                           headers={"Origin": ORIGIN}).status_code == 404


def feedback_report(**overrides):
    return {"submission_id": str(uuid4()), "category": "bug", "title": "Café",
            "message": "A synthetic report.", "locale": "pt-BR", **overrides}


@pytest.fixture
def feedback_web(web, monkeypatch):
    admin, *_ = web
    admin.execute("truncate arcane_private.feedback_submission, arcane_private.feedback_daily_budget")
    monkeypatch.setenv("ARCANE_FEEDBACK_ENABLED", "1")
    return web


def post_feedback(client, auth, report, **headers):
    return client.post("/api/feedback", json=report, headers={**auth, "Origin": ORIGIN, **headers})


def test_feedback_validates_normalized_text_and_duplicate_json_fields():
    from fastapi import HTTPException

    report = feedback_report(title="  Cafe\u0301  ", message=" \r\nFirst\r\nSecond\tline\n")
    parsed = parse_feedback(json.dumps(report).encode())
    assert (parsed.title, parsed.message) == ("Café", "First\nSecond\tline")
    for raw, field in (
        (b'{"title":"a","title":"b"}', "report"),
        (b'{"title":"\xff"}', "report"),
        (b'{"title":NaN}', "report"),
        (json.dumps(feedback_report(owner_id=str(uuid4()))).encode(), "report"),
        (json.dumps(feedback_report(title="two\nlines")).encode(), "title"),
        (json.dumps(feedback_report(message="\ud800")).encode(), "message"),
        (json.dumps(feedback_report(message="龙" * 1400)).encode(), "message"),
        (json.dumps(feedback_report(contact_email="invalid address")).encode(), "contact_email"),
    ):
        with pytest.raises(HTTPException) as error:
            parse_feedback(raw)
        assert error.value.status_code == 422
        assert error.value.detail.params == {"field": field}


def test_feedback_switch_requires_an_explicit_production_flag_and_identity(monkeypatch):
    monkeypatch.setenv("ARCANE_FEEDBACK_ENABLED", "1")
    monkeypatch.setenv("ARCANE_FEEDBACK_CONTACT_ENABLED", "1")
    monkeypatch.setenv("ARCANE_FEEDBACK_RETENTION_DAYS", "200")
    monkeypatch.setenv("ARCANE_FEEDBACK_CONTACT_RETENTION_DAYS", "75")
    monkeypatch.delenv("ARCANE_FEEDBACK_PRODUCTION_ENABLED", raising=False)
    assert not FeedbackSettings.from_env(environment="production", origin=PRODUCTION_ORIGIN).enabled
    monkeypatch.setenv("ARCANE_FEEDBACK_PRODUCTION_ENABLED", "1")
    monkeypatch.delenv("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION", raising=False)
    assert not FeedbackSettings.from_env(environment="production", origin=PRODUCTION_ORIGIN).enabled
    monkeypatch.setenv("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION", "feedback-transfer-v1")
    assert not FeedbackSettings.from_env(environment="production", origin=PRODUCTION_ORIGIN).enabled
    monkeypatch.setenv("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION", TRANSFER_CONSENT_VERSION)
    assert FeedbackSettings.from_env(environment="production", origin=PRODUCTION_ORIGIN) == (
        FeedbackSettings(True, False, 180, 90, 50, require_transfer_consent=True)
    )
    assert not FeedbackSettings.from_env(environment=None, origin=PRODUCTION_ORIGIN).enabled
    assert not FeedbackSettings.from_env(environment="production", origin=STAGING_ORIGIN).enabled
    assert not FeedbackSettings.from_env(environment="staging", origin=PRODUCTION_ORIGIN).enabled
    monkeypatch.delenv("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION")
    assert FeedbackSettings.from_env(environment="staging", origin=STAGING_ORIGIN) == (
        FeedbackSettings(True, True, 200, 75, 50)
    )
    monkeypatch.setenv("ARCANE_FEEDBACK_PRODUCTION_ENABLED", "0")
    assert not FeedbackSettings.from_env(environment="production", origin=PRODUCTION_ORIGIN).enabled


def test_feedback_closed_before_jwt_admission_and_other_routes_remain_available(web, monkeypatch):
    _, _, start, _ = web
    monkeypatch.delenv("ARCANE_FEEDBACK_ENABLED", raising=False)

    def must_not_verify(*_):
        pytest.fail("A closed feedback route reached JWT verification")

    monkeypatch.setattr(SupabaseIdentity, "principal", must_not_verify)
    with start() as client:
        for response in (
            client.get("/api/feedback/status"),
            post_feedback(client, {"Authorization": "Bearer unused-fixture"}, feedback_report()),
        ):
            assert (response.status_code, response.headers["cache-control"]) == (404, "private, no-store")
        assert client.get("/api/bootstrap").status_code == 200


def test_feedback_replay_is_private_owner_scoped_and_cascades(feedback_web):
    admin, player, start, dsn = feedback_web
    owner, _, visitor = player()
    second, _, registered = player(is_anonymous=False)
    report = feedback_report(title="  Cafe\u0301  ", surface="portal")
    with start() as client:
        status = client.get("/api/feedback/status")
        assert status.json() == {"contact_enabled": False}
        assert post_feedback(client, {}, report).status_code == 401
        assert post_feedback(client, {**visitor, "X-Arcane-Edge-Key": ""}, report).status_code == 403
    with start() as client:
        first = post_feedback(client, visitor, report)
        assert first.status_code == 201
        assert first.headers["cache-control"] == "private, no-store"
        assert set(first.json()) == {"receipt_id"}
        duplicate = post_feedback(client, visitor, {**report, "title": "Café"})
        assert duplicate.status_code == 200 and duplicate.json() == first.json()
        assert post_feedback(client, visitor, {**report, "message": "Changed"}).status_code == 409
        other = post_feedback(client, registered, {**report, "category": "opinion"})
        assert other.status_code == 201 and other.json() != first.json()
        with psycopg.connect(dsn) as runtime:
            runtime.execute("select set_config('arcane.owner_id', %s, true)", (str(second),))
            assert runtime.execute("select receipt_id::text from arcane_private.feedback_submission").fetchall() == [
                (other.json()["receipt_id"],),
            ]
        assert client.post("/api/account/delete", headers={**visitor, "Origin": ORIGIN}).status_code == 204
        assert admin.execute("select count(*) from arcane_private.feedback_submission where owner_id=%s", (owner,)).fetchone() == (0,)
        assert post_feedback(client, visitor, report).status_code == 401
        assert admin.execute("select accepted from arcane_private.feedback_daily_budget").fetchone() == (2,)


def test_consent_required_before_feedback_storage_and_replay_retains_evidence(feedback_web, monkeypatch):
    admin, player, start, _ = feedback_web
    owner, _, auth = player()
    monkeypatch.setenv("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION", TRANSFER_CONSENT_VERSION)
    monkeypatch.setenv("ARCANE_FEEDBACK_CONTACT_ENABLED", "1")
    old = feedback_report()
    report = {**old, "transfer_version": TRANSFER_CONSENT_VERSION, "transfer_consent": True}
    with start() as client:
        assert client.get("/api/ready").status_code == 200
        assert client.get("/api/feedback/status").status_code == 404
        assert client.get("/api/feedback/status", params={"transfer": TRANSFER_CONSENT_VERSION}).json() == {
            "contact_enabled": False, "transfer_version": TRANSFER_CONSENT_VERSION,
        }
        for invalid in (old, {**report, "transfer_version": "stale"},
                        {**report, "transfer_consent": 1}, {**report, "adult_declared": False}):
            assert post_feedback(client, auth, invalid).status_code == 422
        assert admin.execute("select count(*) from arcane_private.feedback_submission").fetchone() == (0,)
    with start() as client:
        assert client.get("/api/feedback/status", params={
            "transfer": TRANSFER_CONSENT_VERSION, "capabilities": "1",
        }).json() == {
            "contact_enabled": False, "transfer_version": TRANSFER_CONSENT_VERSION,
            "adult_declaration_required": False,
        }
        original = post_feedback(client, auth, report)
        assert original.status_code == 201
        evidence = "select transfer_consent_version, created_at from arcane_private.feedback_submission"
        row = admin.execute(evidence).fetchone()
        assert row[0] == TRANSFER_CONSENT_VERSION
        replay = post_feedback(client, auth, {**report, "adult_declared": True})
        assert replay.status_code == 200 and replay.json() == original.json()
        assert admin.execute(evidence).fetchall() == [row]
        assert admin.execute("select accepted from arcane_private.feedback_daily_budget").fetchone() == (1,)
        assert client.post("/api/account/delete", headers={**auth, "Origin": ORIGIN}).status_code == 204
        assert not admin.execute("select 1 from arcane_private.feedback_submission where owner_id=%s", (owner,)).fetchone()


def test_feedback_uses_dedicated_transport_and_durable_limits(feedback_web, monkeypatch):
    admin, player, start, _ = feedback_web
    _, _, first = player()
    _, _, second = player()
    report = feedback_report(category="suggestion")
    monkeypatch.setenv("ARCANE_FEEDBACK_DAILY_LIMIT", "1")
    with start() as client:
        assert post_feedback(client, first, report).status_code == 201
    with start() as restarted:
        assert post_feedback(restarted, first, report).status_code == 200
        limit = post_feedback(restarted, second, feedback_report())
        assert limit.status_code == 429 and int(limit.headers["retry-after"]) > 0
        for _ in range(3):
            assert restarted.get("/api/feedback/status", headers={"X-Arcane-Client-IP": "192.0.2.8"}).status_code == 200
        network_limit = restarted.get("/api/feedback/status", headers={"X-Arcane-Client-IP": "192.0.2.8"})
        assert network_limit.status_code == 429
        assert restarted.get("/api/bootstrap").status_code == 200
    assert admin.execute("select accepted from arcane_private.feedback_daily_budget").fetchone() == (1,)


def test_feedback_rejects_media_and_unannounced_oversize(feedback_web):
    _, player, start, _ = feedback_web
    _, _, auth = player()
    headers = {**auth, "Origin": ORIGIN, "Content-Type": "application/json"}
    with start() as client:
        assert client.post("/api/feedback", headers={**headers, "Content-Encoding": "gzip"}, content=b"{}").status_code == 415
        assert client.post("/api/feedback", headers={**headers, "Content-Type": "text/plain"}, content=b"{}").status_code == 415
        oversized = client.post("/api/feedback", headers=headers, content=iter([b"x" * 9000, b"x" * 9000]))
        assert oversized.status_code == 413
        assert oversized.headers["cache-control"] == "private, no-store"


def test_concurrent_feedback_replays_and_new_keys_share_owner_quota(feedback_web):
    admin, player, start, _ = feedback_web
    _, _, auth = player()
    report = feedback_report()
    with start() as first, start() as second, ThreadPoolExecutor(2) as workers:
        def concurrent(left, right):
            gate = Barrier(2)

            def send(client, body):
                gate.wait(timeout=5)
                return post_feedback(client, auth, body)

            one = workers.submit(send, first, left)
            two = workers.submit(send, second, right)
            return one.result(timeout=10), two.result(timeout=10)

        created, replay = concurrent(report, report)
        assert sorted([created.status_code, replay.status_code]) == [200, 201]
        assert created.json() == replay.json()
        one, two = concurrent(feedback_report(), feedback_report())
        assert sorted([one.status_code, two.status_code]) == [201, 429]
    assert admin.execute("select accepted from arcane_private.feedback_daily_budget").fetchone() == (2,)


def test_feedback_rolls_back_reserved_capacity_and_does_not_log_text(feedback_web, monkeypatch):
    from arcane_poker.api import feedback_routes
    from arcane_poker.api.observability import request_logger
    import logging

    admin, player, start, _ = feedback_web
    _, _, auth = player()
    report = feedback_report(message="synthetic-private-phrase")
    previous = feedback_routes.write_feedback

    def abort_after_write(*args, **kwargs):
        previous(*args, **kwargs)
        raise OSError("synthetic-private-phrase")

    stream = StringIO()
    handler = logging.StreamHandler(stream)
    request_logger.addHandler(handler)
    try:
        monkeypatch.setattr(feedback_routes, "write_feedback", abort_after_write)
        with start() as client:
            lost = post_feedback(client, auth, report)
            assert lost.status_code == 503 and "synthetic-private-phrase" not in lost.text
            assert admin.execute("select count(*) from arcane_private.feedback_daily_budget").fetchone() == (0,)
            monkeypatch.setattr(feedback_routes, "write_feedback", previous)
            accepted = post_feedback(client, auth, report)
            assert accepted.status_code == 201
            assert post_feedback(client, auth, report).json() == accepted.json()
    finally:
        request_logger.removeHandler(handler)
    assert "synthetic-private-phrase" not in stream.getvalue()
    assert report["submission_id"] not in stream.getvalue()
    assert "feedback_storage_unavailable" in stream.getvalue()


def test_account_deletion_serializes_with_feedback_and_cascades(feedback_web, monkeypatch):
    from arcane_poker.api import feedback_routes

    admin, player, start, _ = feedback_web
    owner, _, auth = player()
    entered_write = Event()
    release_write = Event()
    write = feedback_routes.write_feedback

    def held_feedback(*args, **kwargs):
        saved = write(*args, **kwargs)
        entered_write.set()
        assert release_write.wait(8)
        return saved

    monkeypatch.setattr(feedback_routes, "write_feedback", held_feedback)
    with start() as writer, start() as remover, ThreadPoolExecutor(1) as threads:
        saving = threads.submit(post_feedback, writer, auth, feedback_report())
        try:
            assert entered_write.wait(8)
            delayed = remover.post("/api/account/delete", headers={**auth, "Origin": ORIGIN})
            assert delayed.status_code == 503
            assert admin.execute("select count(*) from arcane_private.feedback_submission").fetchone() == (0,)
        finally:
            release_write.set()
        assert saving.result(timeout=8).status_code == 201
        assert remover.post("/api/account/delete", headers={**auth, "Origin": ORIGIN}).status_code == 204
    assert admin.execute("select 1 from auth.users where id = %s", (owner,)).fetchone() is None
    assert admin.execute("select count(*) from arcane_private.feedback_submission").fetchone() == (0,)
    assert admin.execute("select accepted from arcane_private.feedback_daily_budget").fetchone() == (1,)


def test_feedback_contact_expires_before_report_and_only_operator_can_read(feedback_web, monkeypatch):
    admin, player, start, _ = feedback_web
    monkeypatch.setenv("ARCANE_FEEDBACK_CONTACT_ENABLED", "1")
    _, _, auth = player()
    report = feedback_report(contact_email="fixture@example.invalid")
    with start() as client:
        accepted = post_feedback(client, auth, report)
        assert accepted.status_code == 201
        assert admin.execute("""
            select expires_at - created_at = interval '180 days',
                   contact_expires_at - created_at = interval '90 days'
            from arcane_private.feedback_submission
            """).fetchone() == (True, True)
        with monkeypatch.context() as closed:
            closed.setenv("ARCANE_FEEDBACK_CONTACT_ENABLED", "0")
            with start() as restarted:
                assert post_feedback(restarted, auth, report).json() == accepted.json()
                refused = post_feedback(restarted, auth, feedback_report(contact_email="fixture@example.invalid"))
                assert refused.status_code == 422
                assert refused.json()["message_params"] == {"field": "contact_email"}
        with admin.transaction():
            admin.execute("set local role arcane_feedback_triage")
            row = admin.execute("select contact_email from arcane_private.feedback_triage").fetchone()
            assert row == ("fixture@example.invalid",)
        for role in ("anon", "authenticated", "service_role", "arcane_runtime"):
            assert admin.execute("select has_table_privilege(%s, 'arcane_private.feedback_triage', 'select')", (role,)).fetchone() == (False,)
        admin.execute("""update arcane_private.feedback_submission
                         set created_at = created_at - interval '100 days',
                             contact_expires_at = clock_timestamp() - interval '1 day'""")
        with admin.transaction():
            admin.execute("set local role arcane_feedback_triage")
            assert admin.execute("select contact_email from arcane_private.feedback_triage").fetchone() == (None,)
        with admin.transaction():
            admin.execute("set local role arcane_feedback_maintenance")
            assert admin.execute("select * from arcane_private.expire_feedback()").fetchone() == (0, 1, 0)
        assert post_feedback(client, auth, report).json() == accepted.json()
        assert admin.execute("select contact_email from arcane_private.feedback_submission").fetchone() == (None,)
        admin.execute("""update arcane_private.feedback_submission
                         set expires_at = clock_timestamp() - interval '1 second'""")
        with admin.transaction():
            admin.execute("set local role arcane_feedback_maintenance")
            assert admin.execute("select * from arcane_private.expire_feedback()").fetchone() == (1, 0, 0)


def test_feedback_daily_purge_is_bounded_and_reports_locked_rows(feedback_web):
    admin, player, _, _ = feedback_web
    owner, _, _ = player()
    admin.execute("truncate arcane_private.feedback_expiry_last_run")
    admin.execute("""
        insert into arcane_private.feedback_submission
        select %s, gen_random_uuid(), gen_random_uuid(), 'bug', 'fixture', 'fixture', 'en',
               null, null, null, 'test', 'test', now() - interval '181 days', now() - interval '1 day'
        from generate_series(1, 1001)
        """, (owner,))
    admin.execute("""
        insert into arcane_private.feedback_submission
        values (%s, gen_random_uuid(), gen_random_uuid(), 'opinion', 'fixture', 'fixture', 'en', null,
            'fixture@example.invalid', now() - interval '1 day', 'test', 'test',
            now() - interval '91 days', now() + interval '89 days')
        """, (owner,))
    admin.execute("insert into arcane_private.feedback_daily_budget values "
                  "((now() at time zone 'UTC')::date - 7, 1), ((now() at time zone 'UTC')::date - 6, 1)")

    def purge():
        with admin.transaction():
            admin.execute("set local role arcane_feedback_maintenance")
            assert admin.execute("select arcane_private.expire_feedback_daily()").fetchone() == (True,)
            return admin.execute("select submissions, contacts, budgets, pending "
                                 "from arcane_private.feedback_expiry_last_run").fetchone()

    triage = Path(__file__).parents[1] / "supabase/operations/feedback-triage.sql"
    # The owner runbook ships only in the private repository. Both suites still
    # exercise the migration's triage role, projection and purge function below.
    if triage.is_file():
        from psycopg.rows import dict_row
        from scripts.feedback_triage import read_reports

        admin.execute(triage.read_text(encoding="utf-8"))
        with psycopg.connect(os.environ["ARCANE_TEST_PG_ADMIN"], autocommit=True, row_factory=dict_row) as reader:
            if reader.pgconn.ssl_in_use:
                recent = read_reports(reader, category="opinion")
                assert len(recent) == 1 and "message" not in recent[0]
                assert read_reports(reader, category="bug") == []
                detail = read_reports(reader, receipt=recent[0]["receipt_id"])
                assert detail["message"] == "fixture" and "contact_email" not in detail and "owner_id" not in detail
            else:
                with pytest.raises(ValueError, match="backend did not confirm TLS"):
                    read_reports(reader, category="opinion")
    with admin.transaction():
        admin.execute("set local role arcane_feedback_triage")
        assert admin.execute("select category, contact_email from arcane_private.feedback_triage").fetchall() == [
            ("opinion", None)
        ]
        with pytest.raises(psycopg.errors.InsufficientPrivilege), admin.transaction():
            admin.execute("select owner_id from arcane_private.feedback_submission")
    assert purge() == (1000, 1, 1, True)
    with psycopg.connect(os.environ["ARCANE_TEST_PG_ADMIN"]) as locker:
        locker.execute("select 1 from arcane_private.feedback_submission where category = 'bug' for update")
        assert purge() == (0, 0, 0, True)
        locker.execute("select pg_advisory_xact_lock(1544040906, 3)")
        with admin.transaction():
            admin.execute("set local role arcane_feedback_maintenance")
            assert admin.execute("select arcane_private.expire_feedback_daily()").fetchone() == (False,)
    assert purge() == (1, 0, 0, False)
    assert purge() == (0, 0, 0, False)
    assert admin.execute("select category, contact_email from arcane_private.feedback_submission").fetchall() == [
        ("opinion", None)
    ]


def test_feedback_recovery_archive_keeps_game_state_and_omits_feedback(feedback_web, tmp_path):
    pg_bin = os.environ.get("ARCANE_TEST_PG_BIN")
    if not pg_bin:
        pytest.skip("Set ARCANE_TEST_PG_BIN to test logical recovery with pg_dump and pg_restore")
    admin, player, start, _ = feedback_web
    owner, _, auth = player()
    with start() as client:
        assert client.post("/api/settings", headers={**auth, "Origin": ORIGIN}, json={"muted": True}).status_code == 200
        assert post_feedback(client, auth, feedback_report()).status_code == 201
    assert admin.execute("select count(*) from arcane_private.player_state where owner_id = %s", (owner,)).fetchone()[0]
    admin.execute("update arcane_private.feedback_submission "
                  "set created_at = now() - interval '181 days', expires_at = now() - interval '1 day'")
    archive = tmp_path / "synthetic.dump"
    legacy = tmp_path / "synthetic-legacy.dump"

    def pg(command, *args):
        name = command + (".exe" if os.name == "nt" else "")
        return subprocess.run([str(Path(pg_bin) / name), *args], check=True, capture_output=True, text=True).stdout

    excluded = ("feedback_submission", "feedback_daily_budget", "feedback_expiry_last_run")
    source = os.environ["ARCANE_TEST_PG_ADMIN"]
    pg("pg_dump", "-Fc", "--file", str(archive), "--dbname", source,
       *(f"--exclude-table-data=arcane_private.{table}" for table in excluded))
    pg("pg_dump", "-Fc", "--file", str(legacy), "--dbname", source)
    clean_listing = pg("pg_restore", "--list", str(archive))
    legacy_listing = pg("pg_restore", "--list", str(legacy))
    for table in excluded:
        assert f"TABLE arcane_private {table} " in clean_listing
        assert f"TABLE DATA arcane_private {table} " not in clean_listing
        assert f"TABLE DATA arcane_private {table} " in legacy_listing
    filtered = tmp_path / "legacy-list.txt"
    filtered.write_text("\n".join(line for line in legacy_listing.splitlines()
                                  if not any(f"TABLE DATA arcane_private {table} " in line for table in excluded)),
                        encoding="utf-8")
    for dump, list_args in ((archive, []), (legacy, ["--use-list", str(filtered)])):
        admin.execute("create database arcane_goal09_feedback_restore")
        destination = make_conninfo(source, dbname="arcane_goal09_feedback_restore")
        try:
            pg("pg_restore", "--exit-on-error", "--single-transaction", "--dbname", destination, *list_args, str(dump))
            with psycopg.connect(destination) as restored:
                assert restored.execute("select count(*) from arcane_private.player_state where owner_id = %s",
                                        (owner,)).fetchone()[0]
                for table in excluded:
                    assert restored.execute(sql.SQL("select count(*) from arcane_private.{}").format(
                        sql.Identifier(table))).fetchone() == (0,)
                restored.execute("set local role arcane_feedback_maintenance")
                assert restored.execute("select arcane_private.expire_feedback_daily()").fetchone() == (True,)
        finally:
            admin.execute("drop database arcane_goal09_feedback_restore")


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

    for rejected in (forged, token_factory(exp=1), token_factory(iat=int(time.time()) + 60),
                     token_factory(iss="https://other.example"),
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
