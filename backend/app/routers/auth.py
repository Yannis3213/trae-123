from typing import Annotated, List
from litestar import Router, post, get
from litestar.connection import Request
from litestar.response import Response
from litestar.params import Body
from litestar.exceptions import HTTPException
from litestar.datastructures import State
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, OperationLog
from app.schemas import UserLogin, Token, UserResponse, SwitchRolePayload, AvailableRoleItem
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


@post("/switch-role")
async def switch_role(
    request: Request,
    state: State,
    data: Annotated[SwitchRolePayload, Body()],
) -> Token:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    target_user = (
        db.query(User)
        .filter(User.role == data.target_role)
        .order_by(User.id.asc())
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail=f"系统中不存在角色为 {data.target_role} 的用户")

    token_data = {
        "user_id": target_user.id,
        "username": target_user.username,
        "role": target_user.role,
    }
    access_token = create_access_token(token_data)

    op_log = OperationLog(
        complaint_id=None,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="角色切换",
        remark=f"从 {current_user.real_name}({current_user.role}) 切换身份到 {target_user.real_name}({target_user.role})",
    )
    db.add(op_log)
    db.commit()

    user_resp = UserResponse.model_validate(target_user)
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=user_resp,
    )


@get("/available-roles")
async def get_available_roles(
    request: Request,
    state: State,
) -> List[AvailableRoleItem]:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    roles = ["agent", "supervisor", "manager"]
    result = []
    for role in roles:
        user = (
            db.query(User)
            .filter(User.role == role)
            .order_by(User.id.asc())
            .first()
        )
        if user:
            result.append(AvailableRoleItem(
                id=user.id,
                username=user.username,
                real_name=user.real_name,
                role=user.role,
                available=True,
            ))
    return result


auth_router = Router(
    path="/api/auth",
    route_handlers=[login, get_me, switch_role, get_available_roles],
    tags=["认证"],
)
