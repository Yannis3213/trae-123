import datetime
import bcrypt
import jwt
from typing import Optional
from litestar.connection import ASGIConnection
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from litestar.security.jwt import JWTAuth, Token
from sqlalchemy.orm import Session

from .database import get_db
from .models import User, RoleEnum

JWT_SECRET = "vocational-school-equipment-borrow-secret-key-2026"
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 12


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_token(user: User) -> str:
    now = datetime.datetime.now(datetime.timezone.utc)
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role.value,
        "full_name": user.full_name,
        "iat": int(now.timestamp()),
        "exp": int((now + datetime.timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token_str: str) -> dict:
    try:
        return jwt.decode(token_str, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise NotAuthorizedException("Token 无效或已过期")


def retrieve_user_handler(token: "Token", connection: "ASGIConnection") -> Optional[User]:
    db: Session = next(get_db())
    try:
        user_id = int(token.sub)
        user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
        if not user:
            raise NotAuthorizedException("用户不存在或已停用")
        return user
    finally:
        pass


jwt_auth = JWTAuth[User](
    retrieve_user_handler=retrieve_user_handler,
    token_secret=JWT_SECRET,
    algorithm=JWT_ALGORITHM,
    exclude=["/schema", "/health", "/api/auth/login"],
)


class AuthUser:
    def __init__(self, user: User):
        self.id = user.id
        self.username = user.username
        self.full_name = user.full_name
        self.role: RoleEnum = user.role
        self.department = user.department


def require_roles(*roles: RoleEnum):
    def middleware(connection: ASGIConnection) -> None:
        user = getattr(connection, "user", None)
        if not user:
            raise NotAuthorizedException("请先登录")
        if user.role not in roles:
            raise PermissionDeniedException(
                f"当前角色 [{user.role.value}] 无权执行此操作，允许角色: {[r.value for r in roles]}"
            )
    return middleware
