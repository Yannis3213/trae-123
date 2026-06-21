from __future__ import annotations

from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig, OpenAPIController
from litestar.status_codes import HTTP_200_OK, HTTP_404_NOT_FOUND
from litestar.exceptions.http_exceptions import (
    MethodNotAllowedException, NotFoundException,
)
from litestar.exceptions import ClientException, NotAuthorizedException

from . import on_startup
from .controllers import AuthController, MeController, PlanController


class CustomOpenAPIController(OpenAPIController):
    path = "/api/docs"


cors_config = CORSConfig(
    allow_origins=["http://localhost:3004", "http://127.0.0.1:3004"],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
)


def json_exception_handler(status_code: int):
    def handler(_request, exc):
        from litestar.response import Response
        detail = getattr(exc, "detail", None) or str(exc)
        return Response(content={"detail": detail}, status_code=status_code)
    return handler


def client_exception_handler(_request, exc: ClientException):
    from litestar.response import Response
    return Response(content={"detail": exc.detail}, status_code=exc.status_code)


app = Litestar(
    route_handlers=[AuthController, MeController, PlanController],
    on_startup=[on_startup],
    cors_config=cors_config,
    openapi_config=OpenAPIConfig(
        title="口腔连锁门诊-历史记录追溯治疗计划单系统 API",
        version="1.0.0",
        openapi_controller=CustomOpenAPIController,
    ),
    exception_handlers={
        HTTP_404_NOT_FOUND: json_exception_handler(HTTP_404_NOT_FOUND),
        405: json_exception_handler(405),
        NotAuthorizedException: json_exception_handler(401),
        ClientException: client_exception_handler,
    },
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8004, reload=True)
