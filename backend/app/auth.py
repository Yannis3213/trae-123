import hashlib
import hmac
import os

SECRET_KEY = os.environ.get("SECRET_KEY", "community-group-buying-platform-secret-2024")


def hash_password(password: str) -> str:
    return hashlib.sha256((password + SECRET_KEY).encode()).hexdigest()


def verify_password(password: str, password_hash: str) -> bool:
    return hmac.compare_digest(hash_password(password), password_hash)


def generate_token(user_id: str, role: str) -> str:
    import base64
    import json
    payload = json.dumps({"user_id": user_id, "role": role})
    return base64.urlsafe_b64encode(payload.encode()).decode()


def decode_token(token: str) -> dict:
    import base64
    import json
    try:
        payload = json.loads(base64.urlsafe_b64decode(token.encode()).decode())
        return payload
    except Exception:
        return {}
