"""Request-scoped PostgreSQL transactions for the web runtime."""

from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from psycopg import Connection, Error
from psycopg.errors import LockNotAvailable
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool, PoolTimeout, TooManyRequests


class PlayerBusy(OSError):
    """Another request owns the player's transaction."""


class InactiveSession(Exception):
    """The signed session was revoked after the access token was issued."""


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
    def player(self, owner_id: str, session_id: str) -> Iterator[PostgresPlayerSnapshots]:
        owner = UUID(owner_id)
        lock_key = int.from_bytes(owner.bytes[:8], byteorder="big", signed=True)
        try:
            with self.pool.connection() as conn:
                conn.execute("set local statement_timeout = '4s'")
                conn.execute("set local idle_in_transaction_session_timeout = '12s'")
                conn.execute("set local lock_timeout = '750ms'")
                conn.execute("select pg_advisory_xact_lock(%s)", (lock_key,))
                conn.execute("select set_config('arcane.owner_id', %s, true)", (str(owner),))
                active = conn.execute(
                    "select arcane_private.active_session(%s)", (UUID(session_id),),
                ).fetchone()
                if not active or not active[0]:
                    raise InactiveSession
                yield PostgresPlayerSnapshots(conn, owner)
        except LockNotAvailable as exc:
            raise PlayerBusy("Concurrent player request") from exc
        except (Error, PoolTimeout, TooManyRequests) as exc:
            raise OSError("Could not access PostgreSQL player storage") from exc

    def readiness(self) -> None:
        try:
            with self.pool.connection() as conn:
                conn.execute("select 1 from arcane_private.player_state limit 0")
                conn.execute("select arcane_private.active_session(null)")
        except (Error, PoolTimeout, TooManyRequests) as exc:
            raise OSError("PostgreSQL player storage is unavailable") from exc
