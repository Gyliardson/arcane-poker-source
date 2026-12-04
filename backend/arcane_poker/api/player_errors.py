"""Player-readable API failures with stable, additive message metadata."""

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.responses import Response

from arcane_poker.player_text import MessageValue, PlayerText, message_fields


def error_payload(detail: PlayerText) -> dict:
    return {"detail": str(detail), **message_fields(detail)}


def player_error(status: int, key: str, detail: str, *, headers: dict[str, str] | None = None,
                 **params: MessageValue) -> HTTPException:
    return HTTPException(status, detail=PlayerText(key, detail, **params), headers=headers)


def command_error(error: ValueError, *, legacy_detail: str | None = None) -> HTTPException:
    detail = error.args[0] if error.args else None
    if isinstance(detail, PlayerText) and legacy_detail is None:
        return HTTPException(400, detail=detail)
    return player_error(400, "errors.actionUnavailable", legacy_detail or str(error))


async def localized_http_error(request: Request, exc: HTTPException) -> Response:
    from fastapi.exception_handlers import http_exception_handler

    if isinstance(exc.detail, PlayerText):
        return JSONResponse(error_payload(exc.detail), status_code=exc.status_code, headers=exc.headers)
    return await http_exception_handler(request, exc)
