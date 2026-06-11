from typing import AsyncGenerator, List
from datetime import datetime, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from litestar.connection import ASGIConnection

from app.core.config import settings
from app.core.database import async_session_factory
from app.models import User


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt


async def get_current_user(
    connection: ASGIConnection,
) -> User:
    authorization = connection.headers.get("Authorization")
    if not authorization:
        raise NotAuthorizedException("未提供认证令牌")

    try:
        token_type, token = authorization.split()
        if token_type.lower() != "bearer":
            raise NotAuthorizedException("认证令牌格式错误")
    except (ValueError, AttributeError):
        raise NotAuthorizedException("认证令牌格式错误")

    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        user_id: int = payload.get("sub")
        if user_id is None:
            raise NotAuthorizedException("认证令牌无效")
    except JWTError:
        raise NotAuthorizedException("认证令牌已过期或无效")

    async with async_session_factory() as db_session:
        result = await db_session.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if user is None:
            raise NotAuthorizedException("用户不存在")
        return user


class RoleChecker:
    def __init__(self, allowed_roles: List[str]):
        self.allowed_roles = allowed_roles

    async def __call__(self, current_user: User) -> bool:
        if current_user.role not in self.allowed_roles:
            raise PermissionDeniedException(f"需要以下角色之一: {', '.join(self.allowed_roles)}")
        return True
