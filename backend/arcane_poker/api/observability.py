"""Privacy-bounded request telemetry using the existing process stdout."""

import json
import logging
import re
import sys
from collections.abc import Callable, Sequence
from datetime import datetime, timezone
from http import HTTPStatus
from time import perf_counter
from uuid import uuid4

from fastapi import routing
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import PlainTextResponse
from starlette.routing import BaseRoute
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from arcane_poker.config.balance import GAME_VERSION

_UUID4 = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
_RENDER_SHA = re.compile(r"[0-9a-f]{40}")
_METHODS = frozenset({"CONNECT", "DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT", "TRACE"})
_ERROR_CODES = {status.value: status.name.lower() for status in HTTPStatus if status.value >= 400}
_APP_ERRORS = frozenset({"capacity_exhausted", "identity_unavailable", "storage_unavailable", "feedback_storage_unavailable"})

request_logger = logging.getLogger("arcane_poker.api.requests")
request_logger.setLevel(logging.INFO)
request_logger.propagate = False
request_logger.addHandler(logging.StreamHandler(sys.stdout))


def _api_route_templates(routes: Sequence[BaseRoute]) -> dict[int, str]:
    # Recent FastAPI leaves the unprefixed route object in the ASGI scope.
    # Earlier versions copy routes with their resolved paths during inclusion.
    iter_contexts = getattr(routing, "iter_route_contexts", None)
    if iter_contexts is None:
        templates = ((route, getattr(route, "path", None)) for route in routes)
    else:
        templates = ((context.original_route, context.path) for context in iter_contexts(routes))
    return {id(route): path for route, path in templates if path and path.startswith("/api/")}


class RequestObservability:
    def __init__(
        self, app: ASGIApp, *, routes: Sequence[BaseRoute], release: str,
        trusted_edge: Callable[[Headers], bool] | None = None,
    ) -> None:
        self.app = app
        self.route_templates = _api_route_templates(routes)
        known_release = _RENDER_SHA.fullmatch(release) or release in {"local", "isolated", "local-web"}
        self.release = release if known_release else "unknown"
        self.trusted_edge = trusted_edge

    def _request_id(self, scope: Scope) -> str:
        if self.trusted_edge is not None:
            headers = Headers(scope=scope)
            candidates = headers.getlist("x-request-id")
            if len(candidates) == 1 and _UUID4.fullmatch(candidates[0]) and self.trusted_edge(headers):
                return candidates[0]
        return str(uuid4())

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            await self.app(scope, receive, send)
            return

        started_at = perf_counter()
        request_id = self._request_id(scope)
        status = None
        response_finished = False
        unhandled_error = False

        async def observe_response(message: Message) -> None:
            nonlocal status, response_finished
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["x-request-id"] = request_id
                headers.append("server-timing", f"arcane_api;dur={(perf_counter() - started_at) * 1000:.2f}")
                status = message["status"]
            await send(message)
            if message["type"] == "http.response.body" and not message.get("more_body", False):
                response_finished = True

        try:
            await self.app(scope, receive, observe_response)
        except Exception:
            unhandled_error = True
            if status is not None:
                # Headers are already committed. Keep the original exception private.
                message = "API response processing failed" if response_finished else "API response interrupted"
                raise RuntimeError(message) from None
            response = PlainTextResponse(
                "Internal Server Error", status_code=500, headers={"Cache-Control": "private, no-store"},
            )
            await response(scope, receive, observe_response)
        finally:
            error_code = None
            if status is not None and not response_finished:
                error_code = "response_interrupted"
            elif unhandled_error:
                error_code = "unhandled_exception"
            elif status is None:
                error_code = "incomplete_request"
            elif status >= 400:
                app_error = scope.get("state", {}).get("api_error_code")
                error_code = app_error if isinstance(app_error, str) and app_error in _APP_ERRORS else _ERROR_CODES.get(status, "http_error")
            method = scope["method"]
            request_logger.info(json.dumps({
                "timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
                "request_id": request_id,
                "method": method if method in _METHODS else "OTHER",
                "route": self.route_templates.get(id(scope.get("route")), "unresolved"),
                "status": status,
                "duration_ms": round((perf_counter() - started_at) * 1000, 2),
                "error_code": error_code,
                "release": self.release,
                "game_version": GAME_VERSION,
            }, separators=(",", ":")))
