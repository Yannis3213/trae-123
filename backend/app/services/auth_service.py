from datetime import timedelta
from typing import Optional
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import verify_password, create_access_token, hash_password
from app.core.constants import Role, ROLE_NAMES
from app.models.user import User
from app.schemas.user import UserLogin, UserResponse, UserCreate


class AuthService:
    def __init__(self, db: Session):
        self.db = db

    def authenticate(self, username: str, password: str) -> Optional[User]:
        user = self.db.query(User).filter(User.username == username, User.is_active == True).first()
        if not user:
            return None
        if not verify_password(password, user.password_hash):
            return None
        return user

    def login(self, login_data: UserLogin) -> UserResponse:
        user = self.authenticate(login_data.username, login_data.password)
        if not user:
            raise ValueError("用户名或密码错误")
        
        access_token = create_access_token(
            data={
                "username": user.username,
                "role": user.role,
                "full_name": user.full_name,
                "user_id": user.id,
            },
            expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        )
        
        return UserResponse(
            id=user.id,
            username=user.username,
            full_name=user.full_name,
            role=user.role,
            role_name=ROLE_NAMES.get(Role(user.role), user.role),
            department=user.department,
            phone=user.phone,
            email=user.email,
            is_active=user.is_active,
            created_at=user.created_at,
            token=access_token,
        )

    def create_user(self, user_data: UserCreate) -> UserResponse:
        existing = self.db.query(User).filter(User.username == user_data.username).first()
        if existing:
            raise ValueError(f"用户名 {user_data.username} 已存在")
        
        hashed_pw = hash_password(user_data.password)
        user = User(
            username=user_data.username,
            full_name=user_data.full_name,
            password_hash=hashed_pw,
            role=user_data.role,
            department=user_data.department,
            phone=user_data.phone,
            email=user_data.email,
            is_active=True,
        )
        
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        
        return UserResponse(
            id=user.id,
            username=user.username,
            full_name=user.full_name,
            role=user.role,
            role_name=ROLE_NAMES.get(Role(user.role), user.role),
            department=user.department,
            phone=user.phone,
            email=user.email,
            is_active=user.is_active,
            created_at=user.created_at,
        )

    def get_user_by_username(self, username: str) -> Optional[User]:
        return self.db.query(User).filter(User.username == username, User.is_active == True).first()
