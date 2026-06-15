from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.status_codes import HTTP_500_INTERNAL_SERVER_ERROR
from litestar.exceptions import ValidationException, HTTPException
from litestar.response import Response

from app.database import engine, Base
from app.routes.auth import AuthController, UserController
from app.routes.claims import ClaimController
from app.middleware.auth import auth_middleware_factory
from app.utils.helpers import error_response, ErrorCode


def validation_exception_handler(request, exc: ValidationException) -> Response:
    return Response(
        content=error_response(ErrorCode.PARAM_ERROR, f"参数校验失败：{exc.detail}"),
        status_code=400
    )


def http_exception_handler(request, exc: HTTPException) -> Response:
    return Response(
        content=error_response(exc.status_code, str(exc.detail)),
        status_code=exc.status_code
    )


def server_error_handler(request, exc) -> Response:
    return Response(
        content=error_response(ErrorCode.SERVER_ERROR, "服务器内部错误"),
        status_code=HTTP_500_INTERNAL_SERVER_ERROR
    )


cors_config = CORSConfig(
    allow_origins=["http://localhost:3008"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    allow_credentials=True,
    max_age=3600,
)


@get("/")
async def root() -> dict:
    return {
        "name": "保险理赔案件管理系统 API",
        "version": "1.0.0",
        "docs": "/docs"
    }


def create_app() -> Litestar:
    Base.metadata.create_all(bind=engine)

    app = Litestar(
        route_handlers=[
            root,
            AuthController,
            UserController,
            ClaimController,
        ],
        cors_config=cors_config,
        middleware=[auth_middleware_factory],
        exception_handlers={
            ValidationException: validation_exception_handler,
            HTTPException: http_exception_handler,
            HTTP_500_INTERNAL_SERVER_ERROR: server_error_handler,
        },
        openapi_config=OpenAPIConfig(
            title="保险理赔案件管理系统 API",
            version="1.0.0",
        ),
    )

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8008, reload=True)
