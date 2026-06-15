from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from jose import JWTError, jwt
from passlib.context import CryptContext
from litestar import Request
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import User

ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

ROLE_HIERARCHY = {
    "会籍顾问": ["待补正"],
    "私教主管": ["待补正", "复核中"],
    "门店经理": ["待补正", "复核中", "办结"],
}

ROLE_TRANSITION_MAP = {
    "会籍顾问": {
        "待补正": ["复核中"],
    },
    "私教主管": {
        "待补正": ["复核中"],
        "复核中": ["待补正", "办结"],
    },
    "门店经理": {
        "待补正": ["复核中"],
        "复核中": ["待补正", "办结"],
        "办结": [],
    },
}

ANOMALY_BLOCKED_TARGETS = ["办结"]


def is_anomaly_order(order) -> bool:
    from .models import InspectionOrder
    if not isinstance(order, InspectionOrder):
        return False
    if order.anomaly_type and order.anomaly_type.strip():
        return True
    if order.material_status == "缺料":
        return True
    if order.deadline and datetime.utcnow() > order.deadline and order.status != "办结":
        return True
    return False


def filter_transitions_for_anomaly(
    role: str, current_status: str, order
) -> list:
    base = ROLE_TRANSITION_MAP.get(role, {}).get(current_status, [])
    if not is_anomaly_order(order):
        return list(base)
    return [t for t in base if t not in ANOMALY_BLOCKED_TARGETS]


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(
    data: Dict[str, Any], expires_delta: Optional[timedelta] = None
) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(
        to_encode, settings.SECRET_KEY, algorithm=ALGORITHM
    )
    return encoded_jwt


def get_current_user(request: Request) -> Dict[str, Any]:
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        raise NotAuthorizedException("缺少认证令牌")

    try:
        scheme, token = auth_header.split(" ")
        if scheme.lower() != "bearer":
            raise NotAuthorizedException("认证方案无效")
    except ValueError:
        raise NotAuthorizedException("认证令牌格式无效")

    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[ALGORITHM]
        )
        username: str = payload.get("sub")
        role: str = payload.get("role")
        user_id: int = payload.get("user_id")
        name: str = payload.get("name")
        if username is None or role is None:
            raise NotAuthorizedException("认证令牌无效")
    except JWTError:
        raise NotAuthorizedException("认证令牌已过期或无效")

    return {
        "username": username,
        "role": role,
        "user_id": user_id,
        "name": name,
    }


def require_role(allowed_roles: list):
    def decorator(fn):
        async def wrapper(*args, **kwargs):
            request = kwargs.get("request") or args[0] if args else None
            if not request:
                raise PermissionDeniedException("无法获取请求上下文")

            user = get_current_user(request)
            if user["role"] not in allowed_roles:
                raise PermissionDeniedException(
                    f"角色 '{user['role']}' 无权限执行此操作"
                )
            kwargs["current_user"] = user
            return await fn(*args, **kwargs)

        wrapper.__name__ = fn.__name__
        return wrapper

    return decorator


def can_transition(role: str, current_status: str, target_status: str) -> bool:
    if role not in ROLE_TRANSITION_MAP:
        return False
    if current_status not in ROLE_TRANSITION_MAP[role]:
        return False
    return target_status in ROLE_TRANSITION_MAP[role][current_status]


def get_allowed_handlers(target_status: str) -> str:
    handler_map = {
        "待补正": "会籍顾问",
        "复核中": "私教主管",
        "办结": "门店经理",
    }
    return handler_map.get(target_status, "会籍顾问")
