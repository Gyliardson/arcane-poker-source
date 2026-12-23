"""Production-only identity, origin verification and player data bindings."""

import os
import re
from collections import OrderedDict
from contextlib import contextmanager
from dataclasses import dataclass
from hmac import compare_digest
from ipaddress import ip_address, ip_network
from pathlib import Path
from threading import BoundedSemaphore, Lock
from time import monotonic
from urllib.request import HTTPRedirectHandler
from uuid import UUID

import jwt
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers

from arcane_poker.api.feedback_routes import (
    FEEDBACK_PATH,
    FEEDBACK_PATHS,
    FeedbackSettings,
    feedback_rate_limited,
    feedback_unavailable,
)
from arcane_poker.api.hosted_config import (
    validate_hosted_database,
    validate_hosted_identity,
)
from arcane_poker.api.player_errors import (
    error_payload,
    localized_http_error,
    player_error,
)
from arcane_poker.api.session import GameSessionManager
from arcane_poker.config.balance import GAME_VERSION
from arcane_poker.lab.session import LabSessionManager
from arcane_poker.persistence.postgres import (
    InactiveSession,
    PostgresAccountDeleter,
    PostgresPlayerStore,
)
from arcane_poker.persistence.store import SnapshotProfileStore
from arcane_poker.player_text import PlayerText
from arcane_poker.progression.journey_manager import (
    JourneySessionManager,
    ValidatedJourneyPreviews,
)
from arcane_poker.progression.records import ExpeditionRecordsStore

SESSION_EXPIRED = "Sua sessão expirou. Volte ao menu para continuar."
# Keep the portal's web label for clients that predate game_version and release.
WEB_CHANNEL = "web.beta.1"
WEB_VERSION = f"{GAME_VERSION}-{WEB_CHANNEL}"


class RateLimit:
    def __init__(self, rate: float, burst: int, capacity: int) -> None:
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
    qa_fixture_marker: str | None = None


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class SupabaseIdentity:
    def __init__(self, url: str, *, verify_qa_marker: bool = False) -> None:
        self.verify_qa_marker = verify_qa_marker
        self.issuer = f"{url}/auth/v1"
        self.keys = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", lifespan=300, timeout=3)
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
            marker = None
            if self.verify_qa_marker and not claims["is_anonymous"]:
                metadata = claims.get("app_metadata")
                candidate = metadata.get("arcane_staging_qa") if isinstance(metadata, dict) else None
                if isinstance(candidate, str) and re.fullmatch(r"[0-9a-f]{32}", candidate):
                    marker = candidate
            return Principal(str(UUID(claims["sub"])), str(UUID(claims["session_id"])), claims["is_anonymous"], marker)
        except jwt.PyJWKClientConnectionError as exc:
            raise OSError("Identity signing keys are unavailable") from exc
        except (jwt.PyJWTError, ValueError, TypeError, AttributeError):
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED) from None

    def resolve(self, request: Request) -> str | None:
        principal = self.principal(request)
        return principal.owner if principal is not None else None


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
        dsn = os.environ["ARCANE_DATABASE_URL"]
        deletion_dsn = os.environ["ARCANE_ACCOUNT_DELETE_DATABASE_URL"]
        self.environment = os.environ.get("ARCANE_DEPLOY_ENVIRONMENT")
        project = os.environ.get("ARCANE_EXPECTED_SUPABASE_REF", "")
        if os.environ.get("RENDER") == "true" or self.environment:
            validate_hosted_identity(self.environment or "", self.origin, url, project)
            validate_hosted_database(dsn, project)
            validate_hosted_database(deletion_dsn, project, deletion=True)
            if os.environ.get("PGHOSTADDR") or os.environ.get("PGSERVICE"):
                raise ValueError("Hosted database cannot use libpq endpoint overrides")
        self.analytics = None
        self.identity = SupabaseIdentity(
            url, verify_qa_marker=self.environment == "staging" and os.environ.get("ARCANE_TELEMETRY_STAGING") == "1",
        )
        self.store = PostgresPlayerStore(dsn)
        self.journey_previews = ValidatedJourneyPreviews()
        self.account_deleter = PostgresAccountDeleter(deletion_dsn)
        self.version = os.environ.get("RENDER_GIT_COMMIT", "local-web")
        self.guest_origin_limit = RateLimit(rate=4, burst=12, capacity=1024)
        self.bearer_origin_limit = RateLimit(rate=16, burst=48, capacity=1024)
        self.guest_limit = RateLimit(rate=8, burst=24, capacity=1)
        self.verification_limit = RateLimit(rate=80, burst=120, capacity=1)
        self.service_limit = RateLimit(rate=24, burst=64, capacity=1)
        self.player_limit = RateLimit(rate=8, burst=28, capacity=1024)
        self.feedback = FeedbackSettings.from_env(
            environment=self.environment, origin=self.origin,
        )
        self.feedback_network_limit = RateLimit(rate=2 / 60, burst=3, capacity=1024)
        self.feedback_process_limit = RateLimit(rate=6 / 60, burst=6, capacity=1)
        self._deletion_capacity = BoundedSemaphore(2)

    def trusted_edge(self, headers: Headers) -> bool:
        edge = headers.getlist("x-arcane-edge-key")
        return len(edge) == 1 and compare_digest(edge[0].encode(), self.edge_key)

    async def protect(self, request: Request, call_next):
        if request.url.path == "/api/health" and request.method == "GET":
            return await call_next(request)
        if not self.trusted_edge(request.headers):
            return self._denied()
        origin = request.headers.getlist("origin")
        if (origin and origin != [self.origin]) or (request.method == "POST" and origin != [self.origin]):
            return self._denied()
        if request.headers.get("sec-fetch-site") == "cross-site":
            return self._denied()
        try:
            request.state.principal = await self.admit(request)
        except HTTPException as exc:
            response = await localized_http_error(request, exc)
        except OSError:
            request.state.api_error_code = "identity_unavailable"
            response = JSONResponse(
                error_payload(PlayerText("errors.serviceUnavailable", "O servidor está indisponível. Tente novamente.")),
                status_code=503,
            )
        else:
            response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response

    @staticmethod
    def client_network(request: Request) -> str | None:
        # The Pages worker supplies this header after the edge key has been checked.
        values = request.headers.getlist("x-arcane-client-ip")
        if len(values) != 1:
            return None
        try:
            address = ip_address(values[0])
        except ValueError:
            return None
        if address.version == 6:
            if address.ipv4_mapped:
                return str(address.ipv4_mapped)
            return str(ip_network((address, 64), strict=False))
        return str(address)

    async def admit(self, request: Request) -> Principal | None:
        bearer = "authorization" in request.headers
        network = self.client_network(request)
        path = request.url.path
        if path.rstrip("/") in FEEDBACK_PATHS:
            if not self.feedback.enabled or path not in FEEDBACK_PATHS:
                raise feedback_unavailable()
            if request.method != ("POST" if path == FEEDBACK_PATH else "GET"):
                raise player_error(405, "errors.feedbackUnavailable", "Método indisponível.")
            if network and not self.feedback_network_limit.allow(network):
                raise feedback_rate_limited(30)
            if not self.feedback_process_limit.allow("feedback"):
                raise feedback_rate_limited(10)
            if path != FEEDBACK_PATH:
                return None
            if not bearer:
                raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
            if not self.verification_limit.allow("jwt"):
                raise self.busy_error()
            principal = await run_in_threadpool(self.identity.principal, request)
            if principal is None:
                raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
            return principal

        origin_limit = self.bearer_origin_limit if bearer else self.guest_origin_limit
        if network and not origin_limit.allow(network):
            raise self._rate_limited()
        if not bearer:
            if not self.guest_limit.allow("guest"):
                raise self.busy_error()
            return None
        if not self.verification_limit.allow("jwt"):
            raise self.busy_error()
        principal = await run_in_threadpool(self.identity.principal, request)
        if principal is None:
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
        if not self.player_limit.allow(principal.owner):
            raise self._rate_limited()
        if not self.service_limit.allow("player"):
            raise self.busy_error()
        return principal

    @staticmethod
    def _rate_limited():
        return player_error(429, "errors.rateLimited", "Muitos pedidos seguidos. Aguarde um instante e tente novamente.",
                            headers={"Retry-After": "2"})

    @staticmethod
    def busy_error():
        return player_error(503, "errors.serverBusy", "Servidor ocupado. Tente novamente em instantes.",
                            headers={"Retry-After": "2"})

    @staticmethod
    def _denied():
        return JSONResponse(error_payload(PlayerText("errors.originUnavailable", "Origem indisponível.")), status_code=403, headers={"Cache-Control": "no-store"})

    @contextmanager
    def player(self, request: Request, *, optional: bool = False, read_only: bool = False):
        principal = request.state.principal
        if principal is None:
            if optional:
                yield None, None
                return
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
        try:
            with self.store.player(principal.owner, principal.session_id, read_only=read_only) as snapshots:
                yield principal, snapshots
        except InactiveSession:
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED) from None

    def delete_account(self, request: Request) -> None:
        principal = request.state.principal
        if principal is None:
            raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED)
        if not self._deletion_capacity.acquire(blocking=False):
            raise self.busy_error()
        try:
            try:
                self.account_deleter.delete(principal.owner, principal.session_id)
            except InactiveSession:
                raise player_error(401, "errors.sessionExpired", SESSION_EXPIRED) from None
        finally:
            self._deletion_capacity.release()

    @staticmethod
    def profile(principal, snapshots):
        location = Path(principal.owner) if principal is not None else Path()
        return GameSessionManager(location, profile_only=True, profile_store=SnapshotProfileStore(snapshots))

    def journey(self, request: Request):
        capture = self.analytics.for_request(request) if self.analytics else None
        facts = []
        with self.player(request) as (principal, snapshots):
            path = Path(principal.owner) / "progression_p04"
            records = ExpeditionRecordsStore(path / "expedition_records.json", strict=True, snapshots=snapshots)
            manager = JourneySessionManager(
                path, isolated=True, snapshots=snapshots, records_store=records,
                validated_previews=self.journey_previews,
            )
            if capture:
                manager._analytics_observer = lambda mode, command, selection: capture.observe(
                    manager, mode, command, selection, emit=facts.extend,
                )
            yield manager
        if capture and facts:
            capture.collector.submit(facts)

    def grimoire(self, request: Request):
        capture = self.analytics.for_request(request) if self.analytics else None
        facts = []
        with self.player(request) as (principal, snapshots):
            manager = LabSessionManager(Path(principal.owner) / "grimoire", isolated=True, snapshots=snapshots)
            if capture:
                manager._analytics_observer = lambda manager, command, selection: capture.observe_duel(
                    manager, command, selection, emit=facts.extend,
                )
            yield manager
        if capture and facts:
            capture.collector.submit(facts)
