from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.middleware.logging import LoggingMiddlewareConfig
from litestar.openapi.config import OpenAPIConfig
from litestar.openapi.plugins import SwaggerRenderPlugin
from litestar.status_codes import HTTP_500_INTERNAL_SERVER_ERROR
from litestar.exceptions import HTTPException, ValidationException
from litestar.connection import Request
from litestar.response import Response
from litestar.types import ASGIApp, Scope, Receive, Send, Message
from camel_converter import to_camel, to_snake
from app.config import settings
from app.routers.auth import auth_router
from app.routers.batches import batches_router, ledgers_router
from app.routers.complaints import complaints_router
from app.seed import init_db
import json


cors_config = CORSConfig(
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    expose_headers=["*"],
)


def http_exception_handler(request: Request, exc: HTTPException) -> Response:
    return Response(
        content={"detail": exc.detail, "status_code": exc.status_code},
        status_code=exc.status_code,
    )


def validation_exception_handler(request: Request, exc: ValidationException) -> Response:
    return Response(
        content={"detail": "请求参数验证失败", "errors": exc._extra, "status_code": 400},
        status_code=400,
    )


def internal_server_error_handler(request: Request, exc: Exception) -> Response:
    return Response(
        content={"detail": "服务器内部错误", "status_code": 500},
        status_code=HTTP_500_INTERNAL_SERVER_ERROR,
    )


def convert_keys(obj, fn):
    if isinstance(obj, dict):
        return {fn(k): convert_keys(v, fn) for k, v in obj.items()}
    if isinstance(obj, list):
        return [convert_keys(i, fn) for i in obj]
    return obj


def update_content_length(headers: list, new_len: int) -> list:
    new_headers = []
    for name, value in headers:
        if name.lower() == b"content-length":
            continue
        new_headers.append((name, value))
    new_headers.append((b"content-length", str(new_len).encode("latin-1")))
    return new_headers


class CaseConverterMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        content_type = b""
        for name, val in scope.get("headers", []):
            if name.lower() == b"content-type":
                content_type = val.lower()
                break
        is_json_request = b"application/json" in content_type

        if not is_json_request:
            # 非 JSON 请求（multipart/form-data, form-urlencoded 等）直接透传
            await self.app(scope, receive, send)
            return

        request_body_chunks = []

        async def snakify_receive() -> Message:
            message = await receive()
            if message["type"] == "http.request" and message.get("body"):
                try:
                    body_bytes = message["body"]
                    more_body = message.get("more_body", False)
                    if not more_body:
                        request_body_chunks.append(body_bytes)
                        full_body = b"".join(request_body_chunks)
                        if full_body:
                            text = full_body.decode("utf-8")
                            data = json.loads(text)
                            data = convert_keys(data, to_snake)
                            new_body = json.dumps(data, ensure_ascii=False).encode("utf-8")
                            message["body"] = new_body
                            if scope.get("headers"):
                                scope["headers"] = update_content_length(
                                    list(scope["headers"]), len(new_body)
                                )
                        request_body_chunks.clear()
                    else:
                        request_body_chunks.append(body_bytes)
                        message["body"] = b""
                except Exception:
                    pass
            return message

        response_body_chunks = []
        start_message = {"type": "http.response.start"}
        is_json = False

        async def camelify_send(message: Message) -> None:
            nonlocal start_message, is_json
            if message["type"] == "http.response.start":
                start_message = message
                headers = message.get("headers", [])
                for name, val in headers:
                    if name.lower() == b"content-type":
                        if b"application/json" in val.lower():
                            is_json = True
                            break
                return
            if message["type"] == "http.response.body":
                if is_json and message.get("body"):
                    response_body_chunks.append(message["body"])
                    if not message.get("more_body", False):
                        full_body = b"".join(response_body_chunks)
                        try:
                            text = full_body.decode("utf-8")
                            if text and text[:1] in ("{", "["):
                                data = json.loads(text)
                                data = convert_keys(data, to_camel)
                                new_body = json.dumps(data, ensure_ascii=False).encode("utf-8")
                                start_message["headers"] = update_content_length(
                                    list(start_message.get("headers", [])), len(new_body)
                                )
                                await send(start_message)
                                message["body"] = new_body
                                response_body_chunks.clear()
                            else:
                                await send(start_message)
                        except Exception:
                            await send(start_message)
                    else:
                        message["body"] = b""
                        return
                elif response_body_chunks:
                    await send(start_message)
            await send(message)

        await self.app(scope, snakify_receive, camelify_send)


logging_middleware_config = LoggingMiddlewareConfig()


def on_startup() -> None:
    init_db()


app = Litestar(
    route_handlers=[auth_router, batches_router, complaints_router, ledgers_router],
    cors_config=cors_config,
    csrf_config=None,
    exception_handlers={
        HTTPException: http_exception_handler,
        ValidationException: validation_exception_handler,
        HTTP_500_INTERNAL_SERVER_ERROR: internal_server_error_handler,
    },
    on_startup=[on_startup],
    openapi_config=OpenAPIConfig(
        title=settings.app_name,
        version="1.0.0",
        description="客服呼叫中心-批量导入后校验升级投诉单系统 API",
        render_plugins=[SwaggerRenderPlugin()],
        security=[{"BearerAuth": []}],
    ),
    middleware=[logging_middleware_config.middleware, CaseConverterMiddleware],
    debug=True,
)
