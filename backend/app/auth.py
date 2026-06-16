import hashlib
import base64
from datetime import datetime, timedelta
from typing import Optional

from jose import JWTError, jwt
from sqlalchemy.orm import Session
from litestar.exceptions import NotAuthorizedException
from litestar.connection import Request

from app.config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES
from app.models import User


def _hash_password_sha256(password: str, salt: str = "voc-school-salt") -> str:
    h = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000)
    return base64.b64encode(h).decode("utf-8")


def hash_password(password: str) -> str:
    return _hash_password_sha256(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return _hash_password_sha256(plain_password) == hashed_password


def extract_token_from_request(request: Request) -> str:
    token = request.query_params.get("token", "")
    if token:
        return token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:]
    return ""


def get_token(request: Request) -> str:
    token = extract_token_from_request(request)
    if not token:
        raise NotAuthorizedException("Not authenticated")
    return token


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def authenticate_user(db: Session, username: str, password: str) -> Optional[User]:
    user = db.query(User).filter(User.username == username).first()
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    if not user.is_active:
        return None
    return user


def get_current_user(db: Session, token: str) -> User:
    credentials_exception = NotAuthorizedException("Could not validate credentials")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    return user


def require_role(allowed_roles: list):
    def decorator(fn):
        async def wrapper(*args, **kwargs):
            user = kwargs.get("current_user")
            if not user or user.role not in allowed_roles:
                raise NotAuthorizedException("Insufficient permissions")
            return await fn(*args, **kwargs)
        return wrapper
    return decorator
