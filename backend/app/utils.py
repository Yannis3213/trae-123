import hashlib
import os
import uuid
from datetime import datetime, timedelta
from typing import Optional
from passlib.context import CryptContext
from jose import jwt

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key-change-in-production")
ALGORITHM = os.environ.get("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", 1440))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def generate_event_no() -> str:
    date_str = datetime.now().strftime("%Y%m%d")
    random_str = hashlib.md5(str(uuid.uuid4()).encode()).hexdigest()[:6].upper()
    return f"EV{date_str}{random_str}"


def generate_import_batch_no() -> str:
    date_str = datetime.now().strftime("%Y%m%d%H%M%S")
    random_str = hashlib.md5(str(uuid.uuid4()).encode()).hexdigest()[:4].upper()
    return f"IMP{date_str}{random_str}"


def get_current_datetime() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def get_date_str(days_ago: int = 0) -> str:
    date = datetime.now() - timedelta(days=days_ago)
    return date.strftime("%Y-%m-%d")
