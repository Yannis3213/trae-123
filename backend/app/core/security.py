from typing import Optional
from datetime import datetime

from litestar import Request, Response
from litestar.connection import ASGIConnection
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from litestar.middleware.base import AbstractMiddleware

from app.core.config import (
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_MANAGER,
    ROLE_LABELS,
)
from app.core.database import SessionLocal
from app.models.models import User


def issue_token(user: User) -> str:
    return f"tk_{user.id}_{user.username}_{int(datetime.now().timestamp())}"


def decode_token(token: str) -> Optional[int]:
    try:
        if not token.startswith("tk_"):
            return None
        parts = token.split("_")
        if len(parts) < 3:
            return None
        return int(parts[1])
    except Exception:
        return None


def get_current_user(request: Request) -> User:
    auth_header = request.headers.get("authorization") or request.headers.get("Authorization") or ""
    token = auth_header.replace("Bearer ", "").strip()
    if not token:
        raise NotAuthorizedException("未登录")
    user_id = decode_token(token)
    if not user_id:
        raise NotAuthorizedException("登录凭证无效")
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise NotAuthorizedException("用户不存在")
        return user
    finally:
        db.close()


def require_roles(allowed_roles):
    def decorator(handler):
        return handler

    return decorator


def check_role(user: User, allowed_roles):
    if user.role not in allowed_roles:
        raise PermissionDeniedException("当前身份无权限执行该操作")


def get_user_role_label(user: User) -> str:
    return ROLE_LABELS.get(user.role, user.role)


class AuthMiddleware(AbstractMiddleware):
    async def __call__(self, scope, receive, send):
        conn = ASGIConnection(scope, receive, send)
        path = conn.url.path
        if path in ("/api/auth/login", "/health", "/") or path.startswith("/schema") or path.startswith("/static"):
            return await self.app(scope, receive, send)
        if not path.startswith("/api/"):
            return await self.app(scope, receive, send)
        try:
            user = get_current_user(Request(scope, receive, send))
            scope["state"]["current_user"] = user
        except NotAuthorizedException as e:
            res = Response(content={"detail": str(e.detail)}, status_code=401)
            return await res(scope, receive, send)
        return await self.app(scope, receive, send)
