from datetime import datetime, timedelta
from typing import Optional, Dict, Any
import hashlib
import secrets
from starlette.requests import Request
from starlette.responses import JSONResponse

from .database import get_db

SECRET_KEY = "food-inspection-secret-key-2024"
TOKEN_HEADER = "X-Auth-Token"

active_tokens: Dict[str, Dict[str, Any]] = {}


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def verify_password(password: str, password_hash: str) -> bool:
    return hash_password(password) == password_hash


def create_token(user: Dict[str, Any]) -> str:
    token = secrets.token_hex(32)
    active_tokens[token] = {
        "user_id": user["id"],
        "username": user["username"],
        "real_name": user["real_name"],
        "role": user["role"],
        "created_at": datetime.now().isoformat(),
    }
    return token


def get_current_user(request: Request) -> Optional[Dict[str, Any]]:
    token = request.headers.get(TOKEN_HEADER) or request.cookies.get(TOKEN_HEADER)
    if not token or token not in active_tokens:
        return None
    return active_tokens[token]


def require_auth(request: Request) -> Optional[Dict[str, Any]]:
    user = get_current_user(request)
    if not user:
        return None
    return user


def require_role(request: Request, allowed_roles: list) -> Optional[Dict[str, Any]]:
    user = require_auth(request)
    if not user:
        return None
    if user["role"] not in allowed_roles:
        return None
    return user


def init_demo_users() -> None:
    demo_users = [
        {"username": "shouyang", "password": "shouyang123", "real_name": "王收样", "role": "receiver"},
        {"username": "jiance", "password": "jiance123", "real_name": "李检测", "role": "engineer"},
        {"username": "zhuren", "password": "zhuren123", "real_name": "张主任", "role": "director"},
    ]
    with get_db() as conn:
        for u in demo_users:
            existing = conn.execute(
                "SELECT id FROM users WHERE username = ?", (u["username"],)
            ).fetchone()
            if not existing:
                conn.execute(
                    "INSERT INTO users (username, password_hash, real_name, role) VALUES (?, ?, ?, ?)",
                    (u["username"], hash_password(u["password"]), u["real_name"], u["role"]),
                )
