import jwt
import bcrypt
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Set
from starlette.requests import Request
from starlette.responses import JSONResponse
from functools import wraps

SECRET_KEY = "pharmacy-tracing-system-secret-key-2024"
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24

ALL_ROLES: Set[str] = {
    "prescription_registrar",
    "prescription_auditor",
    "chain_reviewer",
    "regional_manager",
    "store_clerk",
    "licensed_pharmacist",
}

ROLE_HIERARCHY: Dict[str, Set[str]] = {
    "prescription_registrar": {"prescription_registrar", "store_clerk"},
    "prescription_auditor": {"prescription_auditor", "licensed_pharmacist"},
    "chain_reviewer": {"chain_reviewer"},
    "regional_manager": ALL_ROLES,
    "store_clerk": {"store_clerk"},
    "licensed_pharmacist": {"licensed_pharmacist"},
}


def expand_roles(roles) -> Set[str]:
    expanded = set()
    for r in roles:
        expanded.update(ROLE_HIERARCHY.get(r, {r}))
    return expanded


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def create_token(user_id: int, username: str, role: str, real_name: str) -> str:
    payload = {
        "user_id": user_id,
        "username": username,
        "role": role,
        "real_name": real_name,
        "exp": datetime.utcnow() + timedelta(hours=TOKEN_EXPIRE_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
        return None


def get_current_user(request: Request) -> Optional[Dict[str, Any]]:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:]
    return decode_token(token)


def require_roles(*allowed_roles: str):
    def decorator(func):
        async def wrapper(request: Request, *args, **kwargs):
            user = get_current_user(request)
            if not user:
                return JSONResponse({"error": "未登录或登录已过期"}, status_code=401)
            expanded = expand_roles(allowed_roles) if allowed_roles else ALL_ROLES
            if not allowed_roles and user["role"] not in ALL_ROLES:
                return JSONResponse({"error": "无权限执行此操作"}, status_code=403)
            if allowed_roles and user["role"] not in expanded:
                return JSONResponse({"error": "无权限执行此操作"}, status_code=403)
            request.state.user = user
            return await func(request, *args, **kwargs)
        return wrapper
    return decorator


def require_authenticated(func):
    async def wrapper(request: Request, *args, **kwargs):
        user = get_current_user(request)
        if not user:
            return JSONResponse({"error": "未登录或登录已过期"}, status_code=401)
        if user["role"] not in ALL_ROLES:
            return JSONResponse({"error": "无权限访问"}, status_code=403)
        request.state.user = user
        return await func(request, *args, **kwargs)
    return wrapper
