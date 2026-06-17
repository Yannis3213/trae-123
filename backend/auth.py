from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt
from passlib.context import CryptContext
from starlette.requests import Request
from starlette.responses import JSONResponse

from config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if "sub" in to_encode:
        to_encode["sub"] = str(to_encode["sub"])
    expire = datetime.now(timezone.utc) + (
        expires_delta
        or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(
        to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM
    )
    return encoded_jwt


async def get_current_user(request: Request) -> Optional[dict]:
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None

    token = auth_header[7:]
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        user_id_raw = payload.get("sub")
        try:
            user_id: int = int(user_id_raw) if user_id_raw is not None else None
        except (ValueError, TypeError):
            user_id = None
        username: str = payload.get("username")
        role: str = payload.get("role")
        real_name: str = payload.get("real_name")
        department: str = payload.get("department")
        if user_id is None or role is None:
            return None
        return {
            "id": user_id,
            "username": username,
            "role": role,
            "real_name": real_name,
            "department": department,
        }
    except JWTError:
        return None


def require_role(*roles: str):
    def decorator(func):
        async def wrapper(request: Request):
            user = await get_current_user(request)
            if not user:
                return JSONResponse(
                    {
                        "code": 401,
                        "message": "未登录或登录已过期，请重新登录",
                        "current_role": None,
                    },
                    status_code=401,
                )
            if roles and user["role"] not in roles:
                return JSONResponse(
                    {
                        "code": 403,
                        "message": f"权限不足，当前角色[{user['role']}]无权执行此操作",
                        "current_role": user["role"],
                    },
                    status_code=403,
                )
            request.state.user = user
            return await func(request)

        return wrapper

    return decorator
