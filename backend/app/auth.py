from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send
from typing import List, Optional
from jose import JWTError
import json

from .utils import decode_token
from .database import get_db_context
from .models import row_to_user


class AuthMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp, exclude_paths: Optional[List[str]] = None):
        super().__init__(app)
        self.exclude_paths = exclude_paths or ["/api/auth/login", "/docs", "/openapi.json", "/health"]

    async def dispatch(self, request: Request, call_next):
        path = request.url.path

        if any(path.startswith(p) for p in self.exclude_paths):
            return await call_next(request)

        auth_header = request.headers.get("Authorization")
        if not auth_header:
            return JSONResponse(
                status_code=401,
                content={"detail": "未提供认证令牌"}
            )

        try:
            scheme, token = auth_header.split()
            if scheme.lower() != "bearer":
                raise ValueError("无效的认证方案")
            payload = decode_token(token)
            user_id = payload.get("sub")
            if not user_id:
                raise JWTError("无效的令牌载荷")

            with get_db_context() as conn:
                row = conn.execute(
                    "SELECT * FROM users WHERE id = ?",
                    (int(user_id),)
                ).fetchone()
                if not row:
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "用户不存在"}
                    )
                user = row_to_user(row)
                request.state.user = user

        except (JWTError, ValueError) as e:
            return JSONResponse(
                status_code=401,
                content={"detail": f"认证失败: {str(e)}"}
            )
        except Exception as e:
            return JSONResponse(
                status_code=500,
                content={"detail": f"认证错误: {str(e)}"}
            )

        return await call_next(request)


def require_roles(allowed_roles: List[str]):
    def decorator(func):
        async def wrapper(request: Request, *args, **kwargs):
            user = getattr(request.state, "user", None)
            if not user:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "未认证"}
                )
            if user.role not in allowed_roles:
                return JSONResponse(
                    status_code=403,
                    content={"detail": f"权限不足，需要角色: {', '.join(allowed_roles)}"}
                )
            return await func(request, *args, **kwargs)
        return wrapper
    return decorator


def get_current_user(request: Request):
    return getattr(request.state, "user", None)
