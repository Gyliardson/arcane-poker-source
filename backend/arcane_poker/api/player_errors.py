"""Player-readable API failures with stable, additive message metadata."""

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.responses import Response

from arcane_poker.persistence.compatibility import IncompatibleSnapshot, SnapshotProblem, SnapshotRecovery
from arcane_poker.player_text import MessageValue, PlayerText, message_fields


def error_payload(detail: PlayerText) -> dict:
    return {"detail": str(detail), **message_fields(detail)}


def player_error(status: int, key: str, detail: str, *, headers: dict[str, str] | None = None,
                 **params: MessageValue) -> HTTPException:
    return HTTPException(status, detail=PlayerText(key, detail, **params), headers=headers)


def snapshot_error(kind: str) -> HTTPException:
    if kind == IncompatibleSnapshot.kind:
        return player_error(409, "errors.snapshotIncompatible", "Este progresso foi salvo em uma versão incompatível.")
    return player_error(422, "errors.snapshotCorrupt", "Os dados deste progresso não puderam ser lidos.")


def require_recovery_confirmation(recovery: SnapshotRecovery | None, confirmed: bool) -> None:
    if recovery is not None and not confirmed:
        raise snapshot_error(recovery.kind)


async def localized_snapshot_error(request: Request, exc: SnapshotProblem) -> Response:
    return await localized_http_error(request, snapshot_error(exc.kind))


def command_error(error: ValueError, *, legacy_detail: str | None = None) -> HTTPException:
    if isinstance(error, SnapshotProblem):
        return snapshot_error(error.kind)
    detail = error.args[0] if error.args else None
    if isinstance(detail, PlayerText) and legacy_detail is None:
        return HTTPException(400, detail=detail)
    return player_error(400, "errors.actionUnavailable", legacy_detail or str(error))


async def localized_http_error(request: Request, exc: HTTPException) -> Response:
    from fastapi.exception_handlers import http_exception_handler

    if isinstance(exc.detail, PlayerText):
        if exc.detail.key == "errors.serverBusy":
            request.state.api_error_code = "capacity_exhausted"
        return JSONResponse(error_payload(exc.detail), status_code=exc.status_code, headers=exc.headers)
    return await http_exception_handler(request, exc)
