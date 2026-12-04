"""Accept small JSON commands, including bodies sent without Content-Length."""

from starlette.responses import JSONResponse

from arcane_poker.api.player_errors import error_payload
from arcane_poker.player_text import PlayerText


class CommandBodyLimit:
    def __init__(self, app, limit: int) -> None:
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/") or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > self.limit:
                response = JSONResponse(error_payload(PlayerText("errors.commandTooLarge", "O pedido excede o tamanho permitido.")), status_code=413)
                await response(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        complete = False

        async def read_body():
            nonlocal complete
            if complete:
                return await receive()
            complete = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, read_body, send)
