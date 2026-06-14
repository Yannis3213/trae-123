from typing import Optional, Dict, Any
from datetime import datetime, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from jose import jwt, JWTError
from passlib.context import CryptContext

from app.config import settings
from app.models import User
from app.services.permissions import Role

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class AuthService:

    @staticmethod
    def verify_password(plain_password: str, hashed_password: str) -> bool:
        return pwd_context.verify(plain_password, hashed_password)

    @staticmethod
    def get_password_hash(password: str) -> str:
        return pwd_context.hash(password)

    @staticmethod
    def create_access_token(data: Dict[str, Any], expires_delta: timedelta = None) -> str:
        to_encode = data.copy()
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        to_encode.update({"exp": expire})
        encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        return encoded_jwt

    @staticmethod
    def decode_token(token: str) -> Optional[Dict[str, Any]]:
        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
            return payload
        except JWTError:
            return None

    @staticmethod
    async def authenticate_user(db: AsyncSession, username: str, password: str) -> Optional[User]:
        query = select(User).where(User.username == username)
        result = await db.execute(query)
        user = result.scalar_one_or_none()

        if not user or not user.is_active:
            return None

        if not AuthService.verify_password(password, user.password_hash):
            return None

        return user

    @staticmethod
    async def get_user_by_id(db: AsyncSession, user_id: int) -> Optional[User]:
        query = select(User).where(User.id == user_id)
        result = await db.execute(query)
        return result.scalar_one_or_none()

    @staticmethod
    async def create_user(
        db: AsyncSession,
        username: str,
        password: str,
        real_name: str,
        role: str,
        department: str = None,
        phone: str = None,
        email: str = None
    ) -> User:
        hashed_password = AuthService.get_password_hash(password)
        user = User(
            username=username,
            password_hash=hashed_password,
            real_name=real_name,
            role=role,
            department=department,
            phone=phone,
            email=email
        )
        db.add(user)
        await db.flush()
        await db.refresh(user)
        return user

    @staticmethod
    async def init_default_users(db: AsyncSession):
        default_users = [
            {
                "username": "registrar",
                "password": "registrar123",
                "real_name": "张登记",
                "role": Role.REGISTRAR,
                "department": "行政后勤中心",
                "phone": "13800138001",
                "email": "registrar@company.com"
            },
            {
                "username": "supervisor",
                "password": "supervisor123",
                "real_name": "李审核",
                "role": Role.SUPERVISOR,
                "department": "行政后勤中心",
                "phone": "13800138002",
                "email": "supervisor@company.com"
            },
            {
                "username": "reviewer",
                "password": "reviewer123",
                "real_name": "王复核",
                "role": Role.REVIEWER,
                "department": "行政后勤中心",
                "phone": "13800138003",
                "email": "reviewer@company.com"
            }
        ]

        for user_data in default_users:
            query = select(User).where(User.username == user_data["username"])
            result = await db.execute(query)
            existing = result.scalar_one_or_none()
            if not existing:
                await AuthService.create_user(db, **user_data)

        await db.commit()
