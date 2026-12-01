import logging

from fastapi import HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)


def finance_error(status_code: int, code: str, message: str, meta: dict | None = None):
    detail: dict = {"code": code, "message": message}
    if meta:
        detail["meta"] = meta
    return HTTPException(status_code=status_code, detail=detail)


async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )


async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for error in exc.errors():
        location = ".".join(str(part) for part in error.get("loc", []) if part != "body")
        message = error.get("msg", "Invalid value")
        errors.append(f"{location}: {message}" if location else message)

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": "; ".join(errors) or "Invalid request payload"},
    )


class UnhandledExceptionMiddleware:
    """Convierte excepciones no controladas en un 500 JSON.

    Debe registrarse *antes* que ``CORSMiddleware`` para que este último quede
    por fuera y añada las cabeceras CORS también a las respuestas 500. Sin
    esto, el navegador descarta la respuesta y el cliente la interpreta como
    un fallo de red (``status: 0``) en lugar de un error del servidor.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        response_started = False

        async def send_wrapper(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        except Exception:
            if response_started:
                raise
            logger.exception("Error no controlado en %s %s", scope.get("method"), scope.get("path"))
            response = JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={"detail": "Internal server error"},
            )
            await response(scope, receive, send)
