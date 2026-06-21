from __future__ import annotations

from litestar import Request
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException
from litestar.handlers.base import BaseRouteHandler

from .auth import get_user_by_token
from .schemas import UserOut


def extract_token(request: Request) -> str:
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    token = request.cookies.get("auth_token") or request.query_params.get("token")
    if token:
        return token
    raise NotAuthorizedException("未提供认证凭证")


def provide_current_user(request: Request) -> UserOut:
    token = extract_token(request)
    user = get_user_by_token(token)
    if not user:
        raise NotAuthorizedException("认证失败或已过期")
    return user


CurrentUserDep = Provide(provide_current_user, sync_to_thread=False)


class RequireRole:
    def __init__(self, *roles: str) -> None:
        self.roles = set(roles)

    async def __call__(self, connection: Request, _: BaseRouteHandler) -> None:
        token = extract_token(connection)
        user = get_user_by_token(token)
        if not user:
            raise NotAuthorizedException("认证失败或已过期")
        if user.role not in self.roles:
            raise NotAuthorizedException(f"当前角色无此操作权限，需要角色: {', '.join(self.roles)}")
