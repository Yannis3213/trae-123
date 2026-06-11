from typing import List
from litestar import Controller, get, post, put, delete, Request, Response
from litestar.params import Dependency
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db_session, hash_password, RoleChecker
from app.core.security import get_user_by_token
from app.core import success, error, paginated
from app.models import User
from app.schemas import UserCreate, UserUpdate, UserResponse, UserListResponse


class UsersController(Controller):
    path = "/api/users"
    tags = ["Users"]

    async def _get_current_user(
        self, request: Request, db: AsyncSession
    ) -> Response | User:
        auth_header = request.headers.get("authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            return error(code=401, message="未授权")

        token = auth_header.split(" ")[1]
        user = await get_user_by_token(token, db)
        if not user:
            return error(code=401, message="未授权")
        return user

    @get("/")
    async def get_users(
        self,
        request: Request,
        page: int = 1,
        page_size: int = 20,
        db: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        user = await self._get_current_user(request, db)
        if isinstance(user, Response):
            return user

        if user.role != "场长" and user.role != "admin":
            return error(code=403, message="需要管理员权限")

        result = await db.execute(
            select(User)
            .order_by(User.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        users = result.scalars().all()

        count_result = await db.execute(select(func.count()).select_from(User))
        total = count_result.scalar()

        items = [UserResponse.model_validate(u).model_dump() for u in users]
        return paginated(data=items, total=total, page=page, page_size=page_size)

    @get("/{user_id:int}")
    async def get_user(
        self,
        request: Request,
        user_id: int,
        db: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        current_user = await self._get_current_user(request, db)
        if isinstance(current_user, Response):
            return current_user

        if current_user.id != user_id and current_user.role not in ["场长", "admin"]:
            return error(code=403, message="无权访问此用户信息")

        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()

        if not user:
            return error(code=404, message="用户不存在")

        return success(data=UserResponse.model_validate(user).model_dump())

    @post("/")
    async def create_user(
        self,
        request: Request,
        data: UserCreate,
        db: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        current_user = await self._get_current_user(request, db)
        if isinstance(current_user, Response):
            return current_user

        if current_user.role not in ["场长", "admin"]:
            return error(code=403, message="需要管理员权限")

        existing = await db.execute(
            select(User).where(User.username == data.username)
        )
        if existing.scalar_one_or_none():
            return error(code=400, message="用户名已存在")

        user = User(
            username=data.username,
            password_hash=hash_password(data.password),
            role=data.role,
            real_name=data.real_name,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

        return success(data=UserResponse.model_validate(user).model_dump(), code=201, message="创建成功")

    @put("/{user_id:int}")
    async def update_user(
        self,
        request: Request,
        user_id: int,
        data: UserUpdate,
        db: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        current_user = await self._get_current_user(request, db)
        if isinstance(current_user, Response):
            return current_user

        if current_user.id != user_id and current_user.role not in ["场长", "admin"]:
            return error(code=403, message="无权修改此用户信息")

        if data.role and current_user.role not in ["场长", "admin"]:
            return error(code=403, message="无权修改用户角色")

        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()

        if not user:
            return error(code=404, message="用户不存在")

        update_data = data.model_dump(exclude_unset=True)

        if "password" in update_data:
            update_data["password_hash"] = hash_password(update_data.pop("password"))

        for field, value in update_data.items():
            setattr(user, field, value)

        await db.commit()
        await db.refresh(user)

        return success(data=UserResponse.model_validate(user).model_dump(), message="更新成功")

    @delete("/{user_id:int}")
    async def delete_user(
        self,
        request: Request,
        user_id: int,
        db: AsyncSession = Dependency(get_db_session),
    ) -> Response:
        current_user = await self._get_current_user(request, db)
        if isinstance(current_user, Response):
            return current_user

        if current_user.role not in ["场长", "admin"]:
            return error(code=403, message="需要管理员权限")

        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()

        if not user:
            return error(code=404, message="用户不存在")

        if user.id == current_user.id:
            return error(code=400, message="不能删除自己的账户")

        await db.delete(user)
        await db.commit()

        return success(message="用户删除成功")
