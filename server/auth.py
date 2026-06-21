from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from aiosqlite import Connection
from database import get_db
from models import TokenData, User, UserRole

SECRET_KEY = "tcm-prescription-transfer-secret-key-2024"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


async def get_user(db: Connection, username: str):
    cursor = await db.execute(
        "SELECT * FROM users WHERE username = ?", (username,)
    )
    row = await cursor.fetchone()
    if row:
        return dict(row)
    return None


async def authenticate_user(db: Connection, username: str, password: str):
    user = await get_user(db, username)
    if not user:
        return False
    if not verify_password(password, user["password_hash"]):
        return False
    return user


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Connection = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="无法验证凭据",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
        token_data = TokenData(username=username)
    except JWTError:
        raise credentials_exception
    user = await get_user(db, username=token_data.username)
    if user is None:
        raise credentials_exception
    return user


async def get_current_active_user(
    current_user: dict = Depends(get_current_user)
):
    return current_user


class RoleChecker:
    def __init__(self, allowed_roles: list):
        self.allowed_roles = allowed_roles

    def __call__(self, current_user: dict = Depends(get_current_active_user)):
        if current_user["role"] not in self.allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="权限不足，无法执行此操作"
            )
        return current_user


def get_role_display_name(role: str) -> str:
    role_map = {
        "registrar": "处方流转登记员",
        "auditor": "处方流转审核主管",
        "reviewer": "中医馆复核负责人"
    }
    return role_map.get(role, role)


def get_operation_by_role(role: str) -> str:
    role_map = {
        "registrar": "补正",
        "auditor": "办理",
        "reviewer": "归档"
    }
    return role_map.get(role, "处理")


async def write_audit_trail(
    db: Connection,
    transfer_order_id: int,
    operation_type: str,
    operator_id: int,
    operator_role: str,
    old_status: Optional[str] = None,
    new_status: Optional[str] = None,
    remark: Optional[str] = None,
    request: Optional[Request] = None
):
    ip_address = None
    user_agent = None
    if request:
        ip_address = request.client.host if request.client else None
        user_agent = request.headers.get("user-agent")

    await db.execute(
        """
        INSERT INTO audit_trails (
            transfer_order_id, operation_type, operator_id, operator_role,
            old_status, new_status, remark, ip_address, user_agent
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            transfer_order_id, operation_type, operator_id, operator_role,
            old_status, new_status, remark, ip_address, user_agent
        )
    )
    await db.commit()
