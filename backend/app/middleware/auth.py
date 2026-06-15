from typing import TYPE_CHECKING
from litestar.connection import Request
from litestar.exceptions import NotAuthorizedException

if TYPE_CHECKING:
    from litestar.types import ASGIApp, Scope, Receive, Send


def auth_middleware_factory(app: "ASGIApp") -> "ASGIApp":
    async def auth_middleware(scope: "Scope", receive: "Receive", send: "Send") -> None:
        if scope["type"] != "http":
            await app(scope, receive, send)
            return

        path = scope.get("path", "")
        if path == "/api/auth/login" or path.startswith("/docs") or path.startswith("/openapi") or path == "/" or path == "/favicon.ico":
            await app(scope, receive, send)
            return

        headers = scope.get("headers", [])
        username = None
        user_role = None

        for key, value in headers:
            key_str = key.decode().lower()
            if key_str == "x-username":
                username = value.decode()
            if key_str == "x-role":
                user_role = value.decode()

        scope["user"] = {
            "username": username,
            "role": user_role
        }

        await app(scope, receive, send)

    return auth_middleware


def get_current_user(request: Request) -> dict:
    user = request.scope.get("user") if isinstance(request.scope, dict) else None
    if not user or not user.get("username"):
        raise NotAuthorizedException(detail="未登录或登录已过期")
    return user
