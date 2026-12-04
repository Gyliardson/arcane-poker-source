"""Owner resolution and bounded in-process state for the isolated profile."""

from collections import OrderedDict
from contextlib import contextmanager
from dataclasses import dataclass, field
import hmac
from pathlib import Path
import re
import secrets
from threading import Lock
import time
from typing import Callable, Iterator, Protocol

from fastapi import Request, Response

from arcane_poker.api.player_errors import player_error
from arcane_poker.api.session import GameSessionManager
from arcane_poker.lab.session import LabSessionManager
from arcane_poker.progression.journey_manager import JourneySessionManager


class PlayerIdentity(Protocol):
    """Resolve an authenticated request to an internal storage owner."""

    def resolve(self, request: Request) -> str | None: ...


class PreviewIdentity:
    MAX_AGE = 30 * 24 * 60 * 60
    TOKEN = re.compile(r"([0-9a-f]{32})\.([0-9]{1,12})\.([0-9a-f]{64})")

    def __init__(self, key: str, *, secure: bool) -> None:
        if len(key.encode()) < 32:
            raise ValueError("ARCANE_SESSION_KEY must contain at least 32 bytes in isolated mode")
        self.key = key.encode()
        self.secure = secure
        self.cookie_name = "__Host-arcane_preview" if secure else "arcane_preview"

    def _signature(self, claim: str) -> str:
        return hmac.digest(self.key, f"arcane-preview-v1:{claim}".encode(), "sha256").hex()

    def resolve(self, request: Request) -> str | None:
        token = request.cookies.get(self.cookie_name, "")
        match = self.TOKEN.fullmatch(token)
        if match is None:
            return None
        owner, expiry, signature = match.groups()
        if not hmac.compare_digest(signature, self._signature(f"{owner}.{expiry}")):
            return None
        return owner if int(expiry) > time.time() else None

    def issue(self, response: Response) -> str:
        owner = secrets.token_hex(16)
        claim = f"{owner}.{int(time.time()) + self.MAX_AGE}"
        response.set_cookie(
            self.cookie_name, f"{claim}.{self._signature(claim)}", max_age=self.MAX_AGE,
            secure=self.secure, httponly=True, samesite="lax",
        )
        return owner


@dataclass
class PlayerState:
    root: Path
    lock: Lock = field(default_factory=Lock)
    borrowers: int = 0
    game: GameSessionManager | None = None
    journey: JourneySessionManager | None = None
    grimoire: LabSessionManager | None = None


class PlayerSessions:
    def __init__(self, root: Path, capacity: int) -> None:
        self.root = root
        self.capacity = capacity
        self._lock = Lock()
        self._entries: OrderedDict[str, PlayerState] = OrderedDict()

    @contextmanager
    def lease(self, owner: str) -> Iterator[PlayerState]:
        if re.fullmatch(r"[0-9a-f]{32}", owner) is None:
            raise ValueError("Invalid internal player owner")
        with self._lock:
            entry = self._entries.get(owner)
            if entry is None:
                if len(self._entries) >= self.capacity:
                    idle = next((key for key, value in self._entries.items() if not value.borrowers), None)
                    if idle is None:
                        raise player_error(503, "errors.serverBusy", "Servidor ocupado. Tente novamente.")
                    del self._entries[idle]
                entry = self._entries[owner] = PlayerState(self.root / owner)
            entry.borrowers += 1
            self._entries.move_to_end(owner)
        try:
            yield entry
        finally:
            with self._lock:
                entry.borrowers -= 1

    def journey_dependency(self, identity: PlayerIdentity) -> Callable:
        def journey(request: Request) -> Iterator[JourneySessionManager]:
            owner = identity.resolve(request)
            if owner is None:
                raise player_error(401, "errors.sessionExpired", "Sua sessão expirou. Volte ao menu para jogar.")
            with self.lease(owner) as entry:
                with entry.lock:
                    if entry.journey is None:
                        entry.journey = JourneySessionManager(entry.root / "progression_p04", isolated=True)
                yield entry.journey

        return journey

    def grimoire_dependency(self, identity: PlayerIdentity) -> Callable:
        def grimoire(request: Request) -> Iterator[LabSessionManager]:
            owner = identity.resolve(request)
            if owner is None:
                raise player_error(401, "errors.sessionExpired", "Sua sessão expirou. Volte ao menu para jogar.")
            with self.lease(owner) as entry:
                with entry.lock:
                    if entry.grimoire is None:
                        entry.grimoire = LabSessionManager(entry.root / "grimoire", isolated=True)
                yield entry.grimoire

        return grimoire
