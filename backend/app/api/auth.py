from datetime import timedelta
from litestar import Controller, post, get, Request, Response
from litestar.params import Dependency
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db_session, verify_password, create_access_token, hash_password
from app.core.config import settings
from app.core import success, error
from app.models import User
from app.schemas import UserLogin, Token, UserResponse, UserInfo, LoginResponse


class AuthController(Controller):
    path = "/api/auth"
    tags = ["Authentication"]

    @post("/login")
    async def login(
        self,
        data: UserLogin,
        db_session: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        result = await db_session.execute(select(User).where(User.username == data.username))
        user = result.scalar_one_or_none()

        if not user or not verify_password(data.password, user.password_hash):
            return error(code=401, message="用户名或密码错误")

        access_token_expires = timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": str(user.id), "role": user.role, "username": user.username},
            expires_delta=access_token_expires,
        )

        user_info = UserInfo(
            id=user.id,
            username=user.username,
            role=user.role,
            real_name=user.real_name,
        )
        login_data = LoginResponse(
            access_token=access_token,
            user=user_info,
        )

        return success(data=login_data.model_dump(), message="登录成功")

    @get("/me")
    async def get_me(
        self,
        request: Request,
        db_session: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        auth_header = request.headers.get("authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            return error(code=401, message="未提供有效的认证令牌")

        token = auth_header.split(" ")[1]
        from app.core.security import get_user_by_token

        user = await get_user_by_token(token, db_session)
        if not user:
            return error(code=401, message="认证令牌无效或已过期")

        return success(data=UserResponse.model_validate(user).model_dump())

    @post("/logout")
    async def logout(
        self,
        request: Request,
    ) -> Response:
        return success(message="登出成功")
