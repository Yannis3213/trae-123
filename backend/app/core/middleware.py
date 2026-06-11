import re
from typing import Optional
from litestar import Request, Response, ASGIConnection, MiddlewareProtocol
from litestar.status_codes import HTTP_401_UNAUTHORIZED, HTTP_403_FORBIDDEN
from litestar.datastructures import Headers
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.core.security import get_user_by_token


PUBLIC_PATHS = [
    re.compile(r"^/api/auth/login$"),
    re.compile(r"^/health$"),
    re.compile(r"^/docs$"),
    re.compile(r"^/openapi.json$"),
    re.compile(r"^/redoc$"),
    re.compile(r"^/static/.*$"),
    re.compile(r"^/favicon.ico$"),
]

ROLE_PATH_PERMISSIONS = [
    (re.compile(r"^/api/users.*$"), ["场长", "admin"]),
]


def is_public_path(path: str) -> bool:
    return any(pattern.match(path) for pattern in PUBLIC_PATHS)


def get_required_roles(path: str) -> Optional[list[str]]:
    for pattern, roles in ROLE_PATH_PERMISSIONS:
        if pattern.match(path):
            return roles
    return None


async def get_current_user_from_request(request: Request, db: AsyncSession):
    auth_header = request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None

    token = auth_header.split(" ")[1]
    return await get_user_by_token(token, db)


def _error_response(code: int, message: str) -> Response:
    return Response(
        content={
            "code": code,
            "message": message,
            "data": None,
        },
        status_code=code,
    )


class AuthMiddleware(MiddlewareProtocol):
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "/")

        if is_public_path(path):
            await self.app(scope, receive, send)
            return

        headers = Headers.from_scope(scope)
        auth_header = headers.get("authorization")

        if not auth_header or not auth_header.startswith("Bearer "):
            response = _error_response(HTTP_401_UNAUTHORIZED, "未提供认证令牌")
            await response(scope, receive, send)
            return

        token = auth_header.split(" ")[1]

        async with async_session_factory() as db:
            user = await get_user_by_token(token, db)

            if not user:
                response = _error_response(HTTP_401_UNAUTHORIZED, "认证令牌无效或已过期")
                await response(scope, receive, send)
                return

            required_roles = get_required_roles(path)
            if required_roles and user.role not in required_roles:
                response = _error_response(HTTP_403_FORBIDDEN, "权限不足，无法访问此资源")
                await response(scope, receive, send)
                return

            scope["user"] = {
                "id": user.id,
                "username": user.username,
                "role": user.role,
                "real_name": user.real_name,
            }

        await self.app(scope, receive, send)
