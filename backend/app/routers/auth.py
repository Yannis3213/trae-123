from typing import Annotated
from litestar import Router, post, get
from litestar.connection import Request
from litestar.response import Response
from litestar.params import Body
from litestar.exceptions import HTTPException
from litestar.datastructures import State
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.schemas import UserLogin, Token, UserResponse
from app.utils import verify_password, create_access_token, decode_token
from datetime import datetime


async def get_current_user(request: Request, state: State) -> User:
    auth_header = request.headers.get("authorization", "")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="未提供有效的身份验证令牌")
    token = auth_header.split(" ", 1)[1]
    try:
        payload = decode_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="身份验证令牌无效或已过期")

    user_id: int = payload.get("user_id")
    if user_id is None:
        raise HTTPException(status_code=401, detail="身份验证令牌无效")

    db: Session = next(get_db())
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=401, detail="用户不存在")
    return user


async def require_roles(*roles: str):
    def decorator(request: Request, state: State):
        user = request.app.state.current_user
        if user.role not in roles:
            raise HTTPException(status_code=403, detail=f"权限不足，需要角色: {', '.join(roles)}")
        return user
    return decorator


@post("/login")
async def login(data: Annotated[UserLogin, Body()], state: State) -> Token:
    db: Session = next(get_db())
    user = db.query(User).filter(User.username == data.username).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    token_data = {
        "user_id": user.id,
        "username": user.username,
        "role": user.role,
    }
    access_token = create_access_token(token_data)

    user_resp = UserResponse.model_validate(user)
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=user_resp,
    )


@get("/me")
async def get_me(request: Request, state: State) -> UserResponse:
    user = await get_current_user(request, state)
    request.app.state.current_user = user
    return UserResponse.model_validate(user)


auth_router = Router(
    path="/api/auth",
    route_handlers=[login, get_me],
    tags=["认证"],
)
