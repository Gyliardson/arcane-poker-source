"""Production-only identity, origin verification and player data bindings."""

from contextlib import contextmanager
from collections import OrderedDict
from dataclasses import dataclass
from hmac import compare_digest
import os
from pathlib import Path
import re
from threading import Lock
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request as ProviderRequest, build_opener
from uuid import UUID

from fastapi import Request
from fastapi.responses import JSONResponse
import jwt

from arcane_poker.api.player_errors import error_payload, player_error
from arcane_poker.player_text import PlayerText
from arcane_poker.api.hosted_config import validate_hosted_database, validate_hosted_identity
from arcane_poker.api.session import GameSessionManager
from arcane_poker.lab.session import LabSessionManager
from arcane_poker.persistence.postgres import InactiveSession, PostgresPlayerStore
from arcane_poker.persistence.store import SnapshotProfileStore
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.records import ExpeditionRecordsStore

SESSION_EXPIRED = "Sua sessão expirou. Volte ao menu para continuar."
WEB_VERSION = "0.5.3-web.beta.1"


class RateLimit:
    def __init__(self, rate: int, burst: int, capacity: int) -> None:
        self.rate = rate
        self.burst = burst
        self.capacity = capacity
        self.entries: OrderedDict[str, tuple[float, float]] = OrderedDict()
        self.lock = Lock()

    def allow(self, key: str) -> bool:
        with self.lock:
            now = monotonic()
            balance, last = self.entries.pop(key, (self.burst, now))
            balance = min(self.burst, balance + (now - last) * self.rate)
            allowed = balance >= 1
            self.entries[key] = (balance - int(allowed), now)
            if len(self.entries) > self.capacity:
                self.entries.popitem(last=False)
            return allowed


@dataclass(frozen=True)
class Principal:
    owner: str
    session_id: str
    anonymous: bool


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class SupabaseIdentity:
    def __init__(self, url: str, admin_key: str) -> None:
        self.issuer = f"{url}/auth/v1"
        self.keys = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", lifespan=300, timeout=3)
        self.admin_key = admin_key
        self.admin_http = build_opener(NoRedirect)
        self.key_fetch_lock = Lock()

    def principal(self, request: Request) -> Principal | None:
        authorization = request.headers.getlist("authorization")
        if not authorization:
            return None
        match = re.fullmatch(r"Bearer ([A-Za-z0-9_.-]{1,8192})", authorization[0])
        if match is None or len(authorization) != 1:
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
        token = match[1]
        try:
            header = jwt.get_unverified_header(token)
            if header.get("alg") not in {"ES256", "RS256"} or not header.get("kid"):
                raise jwt.InvalidTokenError()
            with self.key_fetch_lock:
                keys = self.keys.get_signing_keys()
            key = next((key for key in keys if key.key_id == header["kid"]), None)
            if key is None or key.algorithm_name != header["alg"]:
                raise jwt.InvalidTokenError()
            claims = jwt.decode(
                token, key.key, algorithms=[key.algorithm_name], audience="authenticated", issuer=self.issuer,
                options={"require": ["exp", "iat", "sub", "session_id", "role", "is_anonymous"]},
            )
            if claims["role"] != "authenticated" or type(claims["is_anonymous"]) is not bool:
                raise jwt.InvalidTokenError()
            return Principal(str(UUID(claims["sub"])), str(UUID(claims["session_id"])), claims["is_anonymous"])
        except jwt.PyJWKClientConnectionError as exc:
            raise OSError("Identity signing keys are unavailable") from exc
        except (jwt.PyJWTError, ValueError, TypeError, AttributeError):
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED) from None

    def resolve(self, request: Request) -> str | None:
        principal = self.principal(request)
        return principal.owner if principal is not None else None

    def delete_user(self, principal: Principal) -> None:
        req = ProviderRequest(
            f"{self.issuer}/admin/users/{principal.owner}", method="DELETE",
            headers={"apikey": self.admin_key},
        )
        try:
            with self.admin_http.open(req, timeout=5):
                pass
        except HTTPError as exc:
            if exc.code != 404:
                raise OSError("Could not remove Supabase identity") from exc
        except (URLError, TimeoutError) as exc:
            raise OSError("Could not remove Supabase identity") from exc


class WebRuntime:
    def __init__(self) -> None:
        self.origin = os.environ["ARCANE_WEB_ORIGIN"]
        if not re.fullmatch(r"https://(?:[a-z0-9-]+\.)+[a-z0-9-]+", self.origin):
            raise ValueError("ARCANE_WEB_ORIGIN must be a bare HTTPS origin")
        self.edge_key = os.environ["ARCANE_EDGE_KEY"].encode()
        if len(self.edge_key) < 32 or not self.edge_key.isascii():
            raise ValueError("ARCANE_EDGE_KEY must contain at least 32 ASCII bytes")
        url = os.environ["ARCANE_SUPABASE_URL"]
        if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url):
            raise ValueError("ARCANE_SUPABASE_URL must be a Supabase project URL")
        admin_key = os.environ["ARCANE_SUPABASE_SECRET_KEY"]
        if not admin_key.startswith("sb_secret_"):
            raise ValueError("ARCANE_SUPABASE_SECRET_KEY must be a server secret key")
        dsn = os.environ["ARCANE_DATABASE_URL"]
        self.environment = os.environ.get("ARCANE_DEPLOY_ENVIRONMENT")
        project = os.environ.get("ARCANE_EXPECTED_SUPABASE_REF", "")
        if os.environ.get("RENDER") == "true" or self.environment:
            validate_hosted_identity(self.environment or "", self.origin, url, project)
            validate_hosted_database(dsn, project)
            if os.environ.get("PGHOSTADDR") or os.environ.get("PGSERVICE"):
                raise ValueError("Hosted database cannot use libpq endpoint overrides")
        self.identity = SupabaseIdentity(url, admin_key)
        self.store = PostgresPlayerStore(dsn)
        self.version = os.environ.get("RENDER_GIT_COMMIT", "local-web")
        self.service_limit = RateLimit(rate=24, burst=64, capacity=1)
        self.player_limit = RateLimit(rate=8, burst=28, capacity=1024)

    async def protect(self, request: Request, call_next):
        if request.url.path == "/api/health" and request.method == "GET":
            return await call_next(request)
        edge = request.headers.getlist("x-arcane-edge-key")
        if len(edge) != 1 or not compare_digest(edge[0].encode(), self.edge_key):
            return self._denied()
        origin = request.headers.getlist("origin")
        if (origin and origin != [self.origin]) or (request.method == "POST" and origin != [self.origin]):
            return self._denied()
        if request.headers.get("sec-fetch-site") == "cross-site":
            return self._denied()
        if not self.service_limit.allow("service"):
            return JSONResponse(error_payload(PlayerText("errors.serverBusy", "Servidor ocupado. Tente novamente em instantes.")), status_code=503,
                                headers={"Cache-Control": "private, no-store", "Retry-After": "2"})
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response

    @staticmethod
    def _denied():
        return JSONResponse(error_payload(PlayerText("errors.originUnavailable", "Origem indisponível.")), status_code=403, headers={"Cache-Control": "no-store"})

    @contextmanager
    def player(self, request: Request, *, optional: bool = False):
        principal = self.identity.principal(request)
        if principal is None:
            if optional:
                yield None, None
                return
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
        if not self.player_limit.allow(principal.owner):
            raise player_error(429, "errors.rateLimited", "Muitos pedidos seguidos. Aguarde um instante e tente novamente.",
                                headers={"Retry-After": "2"})
        try:
            with self.store.player(principal.owner, principal.session_id) as snapshots:
                yield principal, snapshots
        except InactiveSession:
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED) from None

    @staticmethod
    def profile(principal, snapshots):
        location = Path(principal.owner) if principal is not None else Path()
        return GameSessionManager(location, profile_only=True, profile_store=SnapshotProfileStore(snapshots))

    def journey(self, request: Request):
        with self.player(request) as (principal, snapshots):
            path = Path(principal.owner) / "progression_p04"
            records = ExpeditionRecordsStore(path / "expedition_records.json", strict=True, snapshots=snapshots)
            yield JourneySessionManager(path, isolated=True, snapshots=snapshots, records_store=records)

    def grimoire(self, request: Request):
        with self.player(request) as (principal, snapshots):
            yield LabSessionManager(Path(principal.owner) / "grimoire", isolated=True, snapshots=snapshots)
