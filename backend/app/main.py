from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.openapi.plugins import SwaggerRenderPlugin
from litestar.status_codes import HTTP_500_INTERNAL_SERVER_ERROR
from litestar.exceptions import HTTPException, ValidationException
from litestar.response import Response

from app.core.config import settings
from app.api import (
    auth_router,
    bills_router,
    audit_router,
    import_router,
    export_router,
    queue_router,
)


def validation_exception_handler(request, exc: ValidationException) -> Response:
    return Response(
        content={
            "code": 400,
            "message": "参数校验失败",
            "data": exc.errors(),
            "timestamp": exc.__str__(),
        },
        status_code=400,
    )


def http_exception_handler(request, exc: HTTPException) -> Response:
    return Response(
        content={
            "code": exc.status_code,
            "message": exc.detail,
            "data": None,
            "timestamp": "",
        },
        status_code=exc.status_code,
    )


def internal_server_error_handler(request, exc: Exception) -> Response:
    return Response(
        content={
            "code": 500,
            "message": f"服务器内部错误: {str(exc)}",
            "data": None,
            "timestamp": "",
        },
        status_code=500,
    )


@get("/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "port": settings.BACKEND_PORT,
        "frontend_url": settings.FRONTEND_URL,
    }


cors_config = CORSConfig(
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    max_age=3600,
)


app = Litestar(
    route_handlers=[
        health_check,
        auth_router,
        bills_router,
        audit_router,
        import_router,
        export_router,
        queue_router,
    ],
    cors_config=cors_config,
    path="/api",
    openapi_config=OpenAPIConfig(
        title=settings.APP_NAME,
        version="1.0.0",
        description="产业园物业-批量导入后校验能耗账单系统 API",
        render_plugins=[SwaggerRenderPlugin()],
        path="/docs",
    ),
    exception_handlers={
        HTTPException: http_exception_handler,
        ValidationException: validation_exception_handler,
        HTTP_500_INTERNAL_SERVER_ERROR: internal_server_error_handler,
    },
    debug=True,
)


def start_server():
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.BACKEND_HOST,
        port=settings.BACKEND_PORT,
        reload=True,
    )


if __name__ == "__main__":
    start_server()
