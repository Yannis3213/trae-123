from typing import Optional, Dict, Any
from litestar.connection import ASGIConnection
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from litestar import Request
from litestar.middleware import AbstractMiddleware

from app.services.auth_service import AuthService
from app.services.permissions import Role, can_operate


class AuthMiddleware(AbstractMiddleware):
    async def __call__(self, connection: ASGIConnection, handle) -> None:
        path = connection.url.path

        public_paths = [
            "/api/v1/auth/login",
            "/api/v1/health",
            "/api/v1/config",
            "/docs",
            "/openapi.json",
            "/redoc",
            "/static",
        ]

        is_public = False
        for p in public_paths:
            if path.startswith(p) or path == p:
                is_public = True
                break

        if is_public or path.endswith("/login") or path == "/" or path == "":
            await handle(connection)
            return

        auth_header = connection.headers.get("authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            raise NotAuthorizedException("缺少认证令牌")

        token = auth_header.split(" ", 1)[1] if " " in auth_header else auth_header
        payload = AuthService.decode_token(token)

        if not payload:
            raise NotAuthorizedException("认证令牌无效或已过期")

        user_id = payload.get("user_id")
        username = payload.get("username")
        role = payload.get("role")
        real_name = payload.get("real_name")

        if not all([user_id, username, role]):
            raise NotAuthorizedException("认证令牌内容不完整")

        connection.state.user = {
            "user_id": user_id,
            "username": username,
            "role": role,
            "real_name": real_name,
        }

        await handle(connection)


async def get_current_user(request: Request) -> Dict[str, Any]:
    user = getattr(request.state, "user", None)
    if not user:
        raise NotAuthorizedException("未认证")
    return user


async def require_role(request: Request, allowed_roles: list) -> Dict[str, Any]:
    user = await get_current_user(request)
    if user["role"] not in allowed_roles:
        role_names = [Role.get_role_name(r) for r in allowed_roles]
        raise PermissionDeniedException(
            detail="需要以下角色之一：" + ", ".join(role_names)
        )
    return user


async def require_registrar(request: Request) -> Dict[str, Any]:
    return await require_role(request, [Role.REGISTRAR])


async def require_supervisor(request: Request) -> Dict[str, Any]:
    return await require_role(request, [Role.SUPERVISOR])


async def require_reviewer(request: Request) -> Dict[str, Any]:
    return await require_role(request, [Role.REVIEWER])


async def require_any_role(request: Request) -> Dict[str, Any]:
    return await require_role(request, [Role.REGISTRAR, Role.SUPERVISOR, Role.REVIEWER])


async def require_operation(request: Request, operation: str) -> Dict[str, Any]:
    user = await get_current_user(request)
    if not can_operate(user["role"], operation):
        role_name = Role.get_role_name(user["role"])
        raise PermissionDeniedException(
            detail=f"角色 {role_name} 无权执行操作 {operation}"
        )
    return user


def check_version(current_version: int, provided_version: Optional[int]) -> None:
    if provided_version is not None and provided_version != current_version:
        raise PermissionDeniedException(
            detail=f"版本冲突：当前版本为 {current_version}，您提交的版本为 {provided_version}，请刷新后重试",
            extra={
                "error_type": "VERSION_CONFLICT",
                "server_version": current_version,
                "provided_version": provided_version,
            },
        )
