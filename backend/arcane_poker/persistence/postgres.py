"""Request-scoped PostgreSQL transactions for the web runtime."""

from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from psycopg import Connection, Error, connect
from psycopg.errors import LockNotAvailable
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool, PoolTimeout, TooManyRequests

# Real journey IDs are hexadecimal. This reserved claim shares the same owner RLS,
# creation timestamp, and auth.users cascade as journey completion claims.
ACCOUNT_DELETION_PROTOCOL = "arcane-account-deletion-v1"


class StorageBusy(OSError):
    """The player lock or database pool has no capacity for this request."""


class InactiveSession(Exception):
    """The signed session was revoked after the access token was issued."""


class PostgresAccountDeleter:
    """One authorized transaction on the restricted deletion connection."""

    def __init__(self, dsn: str) -> None:
        self.dsn = dsn

    def delete(self, owner_id: str, session_id: str) -> None:
        try:
            with connect(self.dsn, prepare_threshold=None, connect_timeout=4) as conn:
                conn.execute("set transaction isolation level read committed")
                conn.execute("set local statement_timeout = '4s'")
                conn.execute("set local lock_timeout = '750ms'")
                conn.execute("set local idle_in_transaction_session_timeout = '5s'")
                result = conn.execute(
                    "select arcane_private.delete_account(%s, %s)", (UUID(owner_id), UUID(session_id)),
                ).fetchone()
                if result != (True,):
                    raise InactiveSession
        except LockNotAvailable as exc:
            raise StorageBusy("Account deletion is busy") from exc
        except Error as exc:
            raise OSError("Could not delete the account in PostgreSQL") from exc


class PostgresPlayerSnapshots:
    def __init__(self, conn: Connection, owner: UUID) -> None:
        self.conn = conn
        self.owner = owner

    def read(self, slot: str) -> dict | None:
        row = self.conn.execute(
            "select payload from arcane_private.player_state where owner_id = %s and slot = %s",
            (self.owner, slot),
        ).fetchone()
        return row[0] if row else None

    def write(self, slot: str, payload: dict) -> None:
        self.conn.execute(
            """insert into arcane_private.player_state (owner_id, slot, payload) values (%s, %s, %s)
               on conflict (owner_id, slot) do update
               set payload = excluded.payload, updated_at = clock_timestamp()""",
            (self.owner, slot, Jsonb(payload)),
        )

    def delete(self, slot: str) -> None:
        self.conn.execute(
            "delete from arcane_private.player_state where owner_id = %s and slot = %s",
            (self.owner, slot),
        )

    def claim_completion(self, journey_id: str) -> bool:
        if journey_id == ACCOUNT_DELETION_PROTOCOL:
            raise ValueError("Reserved operation claim")
        return self.conn.execute(
            """insert into arcane_private.journey_completion (owner_id, journey_id) values (%s, %s)
               on conflict do nothing""",
            (self.owner, journey_id),
        ).rowcount == 1


class PostgresPlayerStore:
    def __init__(self, dsn: str, *, pool_size: int = 4) -> None:
        self.pool = ConnectionPool(
            dsn, min_size=0, max_size=pool_size, max_waiting=8, timeout=3, open=False,
            kwargs={"prepare_threshold": None, "connect_timeout": 4},
            name="arcane-player-store",
        )

    @contextmanager
    def _active_connection(self, owner: UUID, session_id: str, *, read_only: bool = False) -> Iterator[Connection]:
        lock_key = int.from_bytes(owner.bytes[:8], byteorder="big", signed=True)
        try:
            with self.pool.connection() as conn:
                # Statements after the owner lock must see the preceding transaction commit.
                if read_only:
                    conn.execute("set transaction isolation level read committed read only")
                else:
                    conn.execute("set transaction isolation level read committed")
                conn.execute(
                    """select set_config('statement_timeout', '4s', true),
                              set_config('idle_in_transaction_session_timeout', '12s', true),
                              set_config('lock_timeout', '750ms', true)"""
                )
                conn.execute("select pg_advisory_xact_lock(%s)", (lock_key,))
                conn.execute("select set_config('arcane.owner_id', %s, true)", (str(owner),))
                active = conn.execute(
                    "select arcane_private.active_session(%s)", (UUID(session_id),),
                ).fetchone()
                if not active or not active[0]:
                    raise InactiveSession
                yield conn
        except (LockNotAvailable, PoolTimeout, TooManyRequests) as exc:
            raise StorageBusy("Player storage is busy") from exc
        except Error as exc:
            raise OSError("Could not access PostgreSQL player storage") from exc

    @contextmanager
    def player_connection(
        self, owner_id: str, session_id: str, *, read_only: bool = False,
    ) -> Iterator[Connection]:
        owner = UUID(owner_id)
        with self._active_connection(owner, session_id, read_only=read_only) as conn:
            if not read_only and conn.execute(
                "select 1 from arcane_private.journey_completion where owner_id = %s and journey_id = %s",
                (owner, ACCOUNT_DELETION_PROTOCOL),
            ).fetchone():
                raise StorageBusy("Account deletion is pending")
            yield conn

    @contextmanager
    def player(
        self, owner_id: str, session_id: str, *, read_only: bool = False,
    ) -> Iterator[PostgresPlayerSnapshots]:
        with self.player_connection(owner_id, session_id, read_only=read_only) as conn:
            yield PostgresPlayerSnapshots(conn, UUID(owner_id))

    def readiness(self, *, feedback: bool = False, feedback_transfer_consent: bool = False) -> None:
        try:
            with self.pool.connection() as conn:
                conn.execute("select 1 from arcane_private.player_state limit 0")
                conn.execute("select 1 from arcane_private.journey_completion limit 0")
                conn.execute("select arcane_private.active_session(null)")
                if feedback:
                    conn.execute("select receipt_id from arcane_private.feedback_submission limit 0")
                    conn.execute("select accepted from arcane_private.feedback_daily_budget limit 0")
                if feedback_transfer_consent:
                    conn.execute("select transfer_consent_version from arcane_private.feedback_submission limit 0")
        except (PoolTimeout, TooManyRequests) as exc:
            raise StorageBusy("Player storage is busy") from exc
        except Error as exc:
            raise OSError("PostgreSQL player storage is unavailable") from exc
