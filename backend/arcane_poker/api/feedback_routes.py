"""Bounded, authenticated feedback intake. Triage is a separate database role."""

import json
import os
import re
import unicodedata
from dataclasses import dataclass
from threading import BoundedSemaphore
from typing import TYPE_CHECKING
from uuid import UUID

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from arcane_poker.api.hosted_config import PRODUCTION_ORIGIN, STAGING_ORIGIN
from arcane_poker.api.player_errors import player_error
from arcane_poker.config.balance import GAME_VERSION
from arcane_poker.persistence.feedback import (
    FeedbackConflict,
    FeedbackContactUnavailable,
    FeedbackQuota,
    FeedbackSubmission,
    write_feedback,
)
from arcane_poker.persistence.postgres import InactiveSession, StorageBusy

if TYPE_CHECKING:
    from arcane_poker.api.web_runtime import WebRuntime

FEEDBACK_PATH = "/api/feedback"
FEEDBACK_STATUS_PATH = "/api/feedback/status"
FEEDBACK_PATHS = frozenset({FEEDBACK_PATH, FEEDBACK_STATUS_PATH})
_JSON_MEDIA = re.compile(r'application/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?', re.IGNORECASE)
_EMAIL = re.compile(
    r"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@"
    r"(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
)
_REQUIRED = {"submission_id", "category", "title", "message", "locale"}
TRANSFER_CONSENT_VERSION = "feedback-transfer-v2"
_TRANSFER_FIELDS = {"transfer_version", "transfer_consent", "adult_declared"}
_OPTIONAL = {"surface", "contact_email"} | _TRANSFER_FIELDS


@dataclass(frozen=True)
class FeedbackSettings:
    enabled: bool
    contact_enabled: bool
    retention_days: int
    contact_days: int
    daily_limit: int
    require_transfer_consent: bool = False

    @classmethod
    def from_env(cls, *, environment: str | None, origin: str):
        if environment == "production" or origin == PRODUCTION_ORIGIN:
            enabled = (
                environment == "production" and origin == PRODUCTION_ORIGIN
                and os.environ.get("ARCANE_FEEDBACK_PRODUCTION_ENABLED") == "1"
                and os.environ.get("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION") == TRANSFER_CONSENT_VERSION
            )
            return cls(enabled, False, 180, 90, 50, require_transfer_consent=True)
        if (environment and (environment, origin) != ("staging", STAGING_ORIGIN)
                or os.environ.get("ARCANE_FEEDBACK_ENABLED") != "1"):
            return cls(False, False, 180, 90, 50)
        days = int(os.environ.get("ARCANE_FEEDBACK_RETENTION_DAYS", "180"))
        contact_days = int(os.environ.get("ARCANE_FEEDBACK_CONTACT_RETENTION_DAYS", "90"))
        daily_limit = int(os.environ.get("ARCANE_FEEDBACK_DAILY_LIMIT", "50"))
        if not (1 <= contact_days <= days <= 365 and 1 <= daily_limit <= 1000):
            raise ValueError("Invalid feedback retention or daily quota")
        require_consent = os.environ.get("ARCANE_FEEDBACK_APPROVED_TRANSFER_VERSION") == TRANSFER_CONSENT_VERSION
        return cls(True, not require_consent and os.environ.get("ARCANE_FEEDBACK_CONTACT_ENABLED") == "1",
                   days, contact_days, daily_limit, require_transfer_consent=require_consent)


def feedback_unavailable():
    return player_error(404, "errors.feedbackUnavailable", "O envio de feedback está indisponível.")


def feedback_rate_limited(seconds: int):
    return player_error(429, "errors.feedbackRateLimited", "Aguarde antes de tentar enviar novamente.",
                        headers={"Retry-After": str(seconds)})


def invalid_field(field: str):
    return player_error(422, "errors.feedbackInvalidField", "Revise os dados do relato.", field=field)


def _strict_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Repeated JSON key")
        result[key] = value
    return result


def _invalid_constant(_):
    raise ValueError("Invalid JSON constant")


def _text(data: dict, name: str, *, points: int, size: int, multiline: bool = False) -> str:
    raw = data.get(name)
    if not isinstance(raw, str):
        raise invalid_field(name)
    value = unicodedata.normalize("NFC", raw)
    if multiline:
        value = value.replace("\r\n", "\n").replace("\r", "\n")
    allowed = "\t\n" if multiline else ""
    if any(
        (unicodedata.category(char) in {"Cc", "Cs"} and char not in allowed)
        or (not multiline and char in "\u2028\u2029")
        for char in value
    ):
        raise invalid_field(name)
    value = value.strip()
    if not 1 <= len(value) <= points or len(value.encode("utf-8")) > size:
        raise invalid_field(name)
    return value


def parse_feedback(body: bytes, *, require_transfer_consent: bool = False) -> FeedbackSubmission:
    try:
        data = json.loads(body.decode("utf-8"), object_pairs_hook=_strict_object, parse_constant=_invalid_constant)
    except (ValueError, RecursionError):
        raise invalid_field("report") from None
    if not isinstance(data, dict) or not _REQUIRED <= data.keys() or data.keys() - _REQUIRED - _OPTIONAL:
        raise invalid_field("report")
    try:
        submission = UUID(data["submission_id"])
        if submission.version != 4 or str(submission) != data["submission_id"]:
            raise ValueError
    except (ValueError, AttributeError, TypeError):
        raise invalid_field("report") from None
    if data["category"] not in ("bug", "suggestion", "opinion"):
        raise invalid_field("category")
    if data["locale"] not in ("pt-BR", "en", "es-419"):
        raise invalid_field("report")
    surface = data.get("surface")
    if surface not in (None, "portal", "account", "about", "journey", "duel", "other"):
        raise invalid_field("surface")
    contact = data.get("contact_email")
    if contact is not None:
        contact = _text(data, "contact_email", points=254, size=254)
        if not _EMAIL.fullmatch(contact) or len(contact.partition("@")[0]) > 64:
            raise invalid_field("contact_email")
    transfer_version = None
    if require_transfer_consent or data.keys() & _TRANSFER_FIELDS:
        if (not require_transfer_consent or data.get("transfer_version") != TRANSFER_CONSENT_VERSION
                or data.get("transfer_consent") is not True
                or ("adult_declared" in data and data.get("adult_declared") is not True)):
            raise invalid_field("transfer_consent")
        transfer_version = TRANSFER_CONSENT_VERSION
    return FeedbackSubmission(
        submission, data["category"], _text(data, "title", points=100, size=400),
        _text(data, "message", points=2000, size=4000, multiline=True), data["locale"], surface, contact, transfer_version,
    )


def register_feedback_routes(app: FastAPI, runtime: "WebRuntime") -> None:
    settings = runtime.feedback
    capacity = BoundedSemaphore(1)

    @app.get(FEEDBACK_STATUS_PATH)
    def status(request: Request):
        # Older Pages clients must leave the draft local when they cannot ask for consent.
        if settings.require_transfer_consent and request.query_params.get("transfer") != TRANSFER_CONSENT_VERSION:
            raise feedback_unavailable()
        result: dict[str, bool | str] = {"contact_enabled": settings.contact_enabled}
        if settings.require_transfer_consent:
            result["transfer_version"] = TRANSFER_CONSENT_VERSION
            if request.query_params.get("capabilities") == "1":
                result["adult_declaration_required"] = False
        return result

    def store(request: Request, report: FeedbackSubmission):
        principal = request.state.principal
        if not capacity.acquire(blocking=False):
            raise runtime.busy_error()
        try:
            with runtime.store.player_connection(principal.owner, principal.session_id) as conn:
                receipt, created = write_feedback(
                    conn, principal.owner, report, game_version=GAME_VERSION, release=runtime.version,
                    retention_days=settings.retention_days, contact_days=settings.contact_days,
                    contact_enabled=settings.contact_enabled, daily_limit=settings.daily_limit,
                )
        except InactiveSession:
            raise player_error(401, "errors.sessionExpired", "Sua sessão expirou.") from None
        except FeedbackConflict:
            raise player_error(409, "errors.feedbackConflict", "O identificador já pertence a outro relato.") from None
        except FeedbackQuota as quota:
            raise feedback_rate_limited(quota.retry_after) from None
        except FeedbackContactUnavailable:
            raise invalid_field("contact_email") from None
        except StorageBusy:
            raise runtime.busy_error() from None
        except OSError:
            request.state.api_error_code = "feedback_storage_unavailable"
            raise player_error(503, "errors.serviceUnavailable", "O servidor está indisponível.") from None
        finally:
            capacity.release()
        return JSONResponse({"receipt_id": str(receipt)}, status_code=201 if created else 200)

    @app.post(FEEDBACK_PATH, status_code=201)
    async def submit(request: Request):
        media = request.headers.getlist("content-type")
        encoding = request.headers.getlist("content-encoding")
        if len(media) != 1 or not _JSON_MEDIA.fullmatch(media[0]) or encoding not in ([], ["identity"]):
            raise player_error(415, "errors.feedbackMedia", "Formato de envio inválido.")
        report = parse_feedback(await request.body(), require_transfer_consent=settings.require_transfer_consent)
        return await run_in_threadpool(store, request, report)
