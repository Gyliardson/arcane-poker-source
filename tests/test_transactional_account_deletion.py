"""Targeted qualification of the v3 Auth overlay in a new disposable PostgreSQL."""

from concurrent.futures import ThreadPoolExecutor
from os import environ
from pathlib import Path
from time import monotonic, sleep
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql

from scripts.account_deletion_fence import transactional_fence_sql

ROOT = Path(__file__).resolve().parents[1]
INSTALL = (ROOT / "supabase/operations/account-deletion-v3.install.sql").read_text(encoding="utf-8")
AUDIT = (ROOT / "supabase/operations/account-deletion-v3.audit.sql").read_text(encoding="utf-8")
BASE = next((ROOT / "supabase/migrations").glob("*_private_player_storage.sql")).read_text(encoding="utf-8")
CLOSE = """
revoke execute on function arcane_private.active_session(uuid) from arcane_runtime;
revoke insert, update, delete on arcane_private.player_state from arcane_runtime;
revoke insert, delete on arcane_private.journey_completion from arcane_runtime;
"""
OPEN = """
grant execute on function arcane_private.active_session(uuid) to arcane_runtime;
grant insert, update, delete on arcane_private.player_state to arcane_runtime;
grant insert, delete on arcane_private.journey_completion to arcane_runtime;
grant execute on function arcane_private.delete_account(uuid, uuid) to arcane_account_executor;
"""
DELETE = "select arcane_private.delete_account(%s, %s)"


@pytest.fixture(scope="module")
def database():
    dsn = environ.get("ARCANE_TEST_PG_ADMIN")
    if not dsn:
        pytest.skip("Set ARCANE_TEST_PG_ADMIN to a new disposable PostgreSQL cluster")
    with psycopg.connect(dsn, autocommit=True) as db:
        assert db.execute("select current_database(), current_user").fetchone() == ("arcane_goal09_test", "postgres")
        assert db.execute("select to_regnamespace('auth')").fetchone()[0] is None
        db.execute(
            """
            create role anon;
            create role authenticated;
            create role service_role;
            create role supabase_auth_admin;
            create schema auth authorization supabase_auth_admin;
            create table auth.users(id uuid primary key, deleted_at timestamptz);
            create table auth.sessions(id uuid primary key, user_id uuid references auth.users on delete cascade);
            create table auth.identities(id uuid primary key, user_id uuid references auth.users on delete cascade);
            create table auth.refresh_tokens(id uuid primary key, session_id uuid references auth.sessions on delete cascade);
            alter table auth.users owner to supabase_auth_admin;
            alter table auth.sessions owner to supabase_auth_admin;
            alter table auth.identities owner to supabase_auth_admin;
            alter table auth.refresh_tokens owner to supabase_auth_admin;
            create schema storage;
            create table storage.objects(owner uuid, owner_id text);
            """
        )
        db.execute(BASE)
        db.execute("alter role arcane_runtime login")
        with pytest.raises(psycopg.errors.RaiseException, match="fence must be closed"):
            db.execute(INSTALL)
        db.execute("rollback")
        db.execute(CLOSE)
        db.execute(INSTALL)
        assert not db.execute(
            "select has_function_privilege('arcane_account_executor','arcane_private.delete_account(uuid,uuid)','execute')"
        ).fetchone()[0]
        db.execute(OPEN)
        try:
            yield db, dsn
        finally:
            db.execute("drop schema arcane_private, auth, storage cascade")
            db.execute("drop role arcane_account_executor, arcane_runtime, supabase_auth_admin, service_role, authenticated, anon")


def seed(db):
    owner, session = uuid4(), uuid4()
    db.execute("insert into auth.users(id) values (%s)", (owner,))
    db.execute("insert into auth.sessions values (%s, %s)", (session, owner))
    db.execute("insert into auth.identities values (%s, %s)", (uuid4(), owner))
    db.execute("insert into auth.refresh_tokens values (%s, %s)", (uuid4(), session))
    db.execute("insert into arcane_private.player_state(owner_id, slot, payload) values (%s, 'profile', '{}')", (owner,))
    db.execute("insert into arcane_private.journey_completion(owner_id, journey_id) values (%s, 'test')", (owner,))
    return owner, session


def deplete(dsn, pair):
    with psycopg.connect(dsn) as conn:
        conn.execute("set local role arcane_account_executor")
        conn.execute("set local statement_timeout = '3s'")
        return conn.execute(DELETE, pair).fetchone()[0]


def rows(db, owner, session):
    return db.execute(
        """
        select exists(select from auth.users where id=%s),
               exists(select from auth.sessions where id=%s),
               exists(select from auth.identities where user_id=%s),
               exists(select from auth.refresh_tokens where session_id=%s),
               exists(select from arcane_private.player_state where owner_id=%s),
               exists(select from arcane_private.journey_completion where owner_id=%s)
        """,
        (owner, session, owner, session, owner, owner),
    ).fetchone()


def test_executor_has_only_the_private_entry_point(database):
    db, dsn = database
    pair = seed(db)
    for role in ("anon", "authenticated", "service_role", "supabase_auth_admin", "arcane_runtime"):
        with psycopg.connect(dsn) as conn:
            conn.execute(sql.SQL("set local role {}").format(sql.Identifier(role)))
            with pytest.raises(psycopg.errors.InsufficientPrivilege), conn.transaction():
                conn.execute(DELETE, pair)
    with psycopg.connect(dsn) as conn:
        conn.execute("set local role arcane_account_executor")
        for statement in (
            "select * from auth.sessions",
            "select * from arcane_private.account_deletion_receipt",
            "select * from arcane_private.player_state",
            "delete from auth.users",
        ):
            with pytest.raises(psycopg.errors.InsufficientPrivilege), conn.transaction():
                conn.execute(statement)
    assert rows(db, *pair) == (True,) * 6


def test_same_owner_replay_only_returns_receipt(database):
    db, dsn = database
    pair = seed(db)
    other = seed(db)
    assert not deplete(dsn, (pair[0], other[1]))
    assert not deplete(dsn, (other[0], pair[1]))
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert list(pool.map(lambda _: deplete(dsn, pair), range(2))) == [True, True]
    assert rows(db, *pair) == (False,) * 6
    assert rows(db, *other) == (True,) * 6
    assert deplete(dsn, pair)
    assert not deplete(dsn, (pair[0], other[1]))


def test_transaction_rollback_and_response_loss(database):
    db, dsn = database
    pair = seed(db)
    with psycopg.connect(dsn) as interrupted:
        interrupted.execute("set local role arcane_account_executor")
        assert interrupted.execute(DELETE, pair).fetchone()[0]
        interrupted.rollback()
    assert rows(db, *pair) == (True,) * 6
    assert deplete(dsn, pair)
    assert deplete(dsn, pair)
    assert rows(db, *pair) == (False,) * 6


def test_legacy_cannot_delete_or_soft_delete(database):
    db, dsn = database
    pair = seed(db)
    with psycopg.connect(dsn) as legacy:
        legacy.execute("set local role supabase_auth_admin")
        with pytest.raises(psycopg.errors.InsufficientPrivilege, match="requires the Arcane transaction"), legacy.transaction():
            legacy.execute("update auth.users set deleted_at = clock_timestamp() where id = %s", (pair[0],))
        with pytest.raises(psycopg.errors.InsufficientPrivilege, match="requires the Arcane transaction"), legacy.transaction():
            legacy.execute("delete from auth.users where id = %s", (pair[0],))
    assert rows(db, *pair) == (True,) * 6
    assert deplete(dsn, pair)


def test_defensive_storage_stop_and_recovery(database):
    db, dsn = database
    pair = seed(db)
    db.execute("insert into storage.objects (owner_id) values (%s)", (str(pair[0]),))
    with pytest.raises(psycopg.errors.ObjectNotInPrerequisiteState):
        deplete(dsn, pair)
    assert rows(db, *pair) == (True,) * 6
    db.execute("delete from storage.objects where owner_id = %s", (str(pair[0]),))
    assert deplete(dsn, pair)


def test_closed_fence_blocks_even_a_valid_session(database):
    db, dsn = database
    pair = seed(db)
    db.execute("revoke update on arcane_private.player_state from arcane_runtime")
    try:
        with pytest.raises(psycopg.errors.LockNotAvailable, match="fenced"):
            deplete(dsn, pair)
    finally:
        db.execute("grant update on arcane_private.player_state to arcane_runtime")
    try:
        db.execute(transactional_fence_sql("close"))
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            deplete(dsn, pair)
        assert rows(db, *pair) == (True,) * 6
    finally:
        db.execute(transactional_fence_sql("open"))
    assert deplete(dsn, pair)


def test_close_waits_for_the_admitted_transaction(database):
    db, dsn = database
    pair = seed(db)
    next_pair = seed(db)

    def close():
        with psycopg.connect(dsn, autocommit=True) as operator:
            operator.execute(transactional_fence_sql("close"))

    try:
        with ThreadPoolExecutor(max_workers=1) as pool:
            with psycopg.connect(dsn) as flight:
                flight.execute("set local role arcane_account_executor")
                assert flight.execute(DELETE, pair).fetchone() == (True,)
                closing = pool.submit(close)
                deadline = monotonic() + 2
                while monotonic() < deadline:
                    waiting = db.execute(
                        "select exists (select from pg_stat_activity where %s = any(pg_blocking_pids(pid)))",
                        (flight.info.backend_pid,),
                    ).fetchone()[0]
                    if waiting:
                        break
                    sleep(0.02)
                assert waiting
            closing.result(timeout=8)
        assert rows(db, *pair) == (False,) * 6
        assert rows(db, *next_pair) == (True,) * 6
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            deplete(dsn, next_pair)
    finally:
        idle_status = db.execute("select has_function_privilege('arcane_runtime','arcane_private.active_session(uuid)','execute')").fetchone()
        if idle_status == (False,):
            db.execute(transactional_fence_sql("open"))


def test_auth_upgrade_preflight_detects_dependency_and_trigger_drift(database):
    db, _ = database
    before = db.execute(AUDIT).fetchone()[0]
    assert before["compatible"] and before["overlay"] == "verified"
    for statement, failed_check in (
        ("alter table auth.refresh_tokens rename column session_id to previous_session_id", "columns_ok"),
        ("alter table auth.identities drop constraint identities_user_id_fkey", "cascades_ok"),
        ("alter table auth.users disable trigger arcane_require_account_delete_transaction", "overlay_ok"),
    ):
        with db.transaction() as txn:
            db.execute(statement)
            drift = db.execute(AUDIT).fetchone()[0]
            assert not drift["compatible"] and not drift["checks"][failed_check]
            raise psycopg.Rollback(txn)
    assert db.execute(AUDIT).fetchone()[0] == before
