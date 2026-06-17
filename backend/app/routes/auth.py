from __future__ import annotations

from typing import Optional, Any

from litestar import Router, get, post, Request
from litestar.exceptions import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session
from app.models import User, UserRole
from app.schemas import LoginRequest, LoginResponse, UserInfo


async def get_current_user(request: Request) -> Optional[User]:
    token = request.headers.get("Authorization", "")
    if not token:
        return None
    username = token.replace("Bearer ", "")
    async with async_session() as session:
        result = await session.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        return user


async def require_user(request: Request) -> User:
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="未登录")
    return user


@post("/login")
async def login(data: LoginRequest) -> LoginResponse:
    async with async_session() as session:
        result = await session.execute(
            select(User).where(User.username == data.username)
        )
        user = result.scalar_one_or_none()
        if not user or user.password != data.password:
            raise HTTPException(status_code=401, detail="用户名或密码错误")
        return LoginResponse(
            user=UserInfo.model_validate(user),
            token=user.username,
        )


@get("/me")
async def get_me(request: Request) -> UserInfo:
    user = await require_user(request)
    return UserInfo.model_validate(user)


auth_router = Router(path="/api/auth", route_handlers=[login, get_me])
