from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
import bcrypt
from litestar import Request, Response
from litestar.exceptions import HTTPException
from database import SessionLocal, User

SECRET_KEY = "warehouse-return-order-secret-key-2026"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None


def get_current_user(request: Request) -> User:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="缺少有效的认证令牌")

    token = auth_header.replace("Bearer ", "")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="认证令牌已失效或无效")

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="认证令牌格式错误")

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
        if not user:
            raise HTTPException(status_code=401, detail="用户不存在")
        return user
    finally:
        db.close()


def require_roles(*roles):
    def decorator(fn):
        async def wrapper(request: Request, *args, **kwargs):
            user = get_current_user(request)
            if user.role not in roles:
                raise HTTPException(
                    status_code=403,
                    detail=f"权限不足，需要角色：{', '.join([r.value for r in roles])}"
                )
            request.state.user = user
            return await fn(request, *args, **kwargs)
        return wrapper
    return decorator
