from __future__ import annotations

import secrets
from datetime import datetime
from typing import Optional

from .db import get_connection
from .schemas import Role, UserOut


_tokens: dict[str, dict] = {}


def authenticate(username: str, password: str) -> Optional[dict]:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id, username, name, role, store FROM users WHERE username = ? AND password = ?",
            (username, password),
        ).fetchone()
        if not row:
            return None
        user = dict(row)
        token = secrets.token_hex(32)
        _tokens[token] = {**user, "login_at": datetime.now().isoformat()}
        return {"token": token, "user": user}
    finally:
        conn.close()


def get_user_by_token(token: str) -> Optional[UserOut]:
    data = _tokens.get(token)
    if not data:
        return None
    return UserOut(
        id=data["id"],
        username=data["username"],
        name=data["name"],
        role=data["role"],
        store=data["store"],
    )
