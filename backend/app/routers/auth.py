from datetime import timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.dependencies import get_current_user
from app.auth import verify_password, create_access_token, ACCESS_TOKEN_EXPIRE_MINUTES
from app.models import User, Role
from app.schemas import (
    UserResponse, SwitchRoleRequest, Token
)
from app.core.response import success, fail

router = APIRouter(prefix="/auth", tags=["认证管理"])

ROLE_NAMES = {
    Role.REGISTRAR: "发布登记员",
    Role.AUDITOR: "发布审核主管",
    Role.REVIEWER: "软件外包项目组复核负责人",
    Role.PM_ASSISTANT: "项目助理",
    Role.DEV_LEAD: "开发负责人",
    Role.DELIVERY_MGR: "交付经理"
}

ROLE_ID_MAP = {
    Role.REGISTRAR: 1,
    Role.AUDITOR: 2,
    Role.REVIEWER: 3,
    Role.PM_ASSISTANT: 4,
    Role.DEV_LEAD: 5,
    Role.DELIVERY_MGR: 6
}


def build_user_dict(user: User) -> dict:
    user_resp = UserResponse.model_validate(user)
    user_dict = user_resp.model_dump()
    full_name = user_dict.pop("full_name", None)
    user_dict["name"] = full_name
    role_val = user.role.value if hasattr(user.role, 'value') else user.role
    user_dict["roleInfo"] = {
        "id": ROLE_ID_MAP.get(user.role, 0),
        "code": role_val,
        "name": ROLE_NAMES.get(user.role, role_val)
    }
    return user_dict


@router.post("/login")
async def login(
    request: Request,
    db: Session = Depends(get_db)
):
    username = None
    password = None
    try:
        body = await request.json()
        username = body.get("username")
        password = body.get("password")
    except Exception:
        pass
    if not username:
        try:
            form = await request.form()
            username = form.get("username")
            password = form.get("password")
        except Exception:
            pass
    if not username or not password:
        return fail("用户名和密码不能为空", 400)
    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.hashed_password):
        return fail("用户名或密码错误", 401)
    if not user.is_active:
        return fail("用户已被禁用", 400)
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username, "role": user.role.value},
        expires_delta=access_token_expires
    )
    user_dict = build_user_dict(user)
    return success(data={
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_dict
    })


@router.get("/me")
def get_current_user_info(
    current_user: User = Depends(get_current_user)
):
    user_dict = build_user_dict(current_user)
    return success(data=user_dict)


@router.post("/switch-role")
def switch_role(
    request: SwitchRoleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    allowed_roles_map = {
        Role.REGISTRAR: [Role.REGISTRAR, Role.PM_ASSISTANT],
        Role.AUDITOR: [Role.AUDITOR, Role.DEV_LEAD],
        Role.REVIEWER: [Role.REVIEWER, Role.DELIVERY_MGR],
        Role.PM_ASSISTANT: [Role.PM_ASSISTANT, Role.REGISTRAR],
        Role.DEV_LEAD: [Role.DEV_LEAD, Role.AUDITOR],
        Role.DELIVERY_MGR: [Role.DELIVERY_MGR, Role.REVIEWER],
    }
    allowed_roles = allowed_roles_map.get(current_user.role, [current_user.role])
    if request.role not in allowed_roles:
        return fail(f"不允许切换到角色: {request.role.value}", 403)
    user = db.query(User).filter(User.id == current_user.id).first()
    user.role = request.role
    db.commit()
    db.refresh(user)
    user_dict = build_user_dict(user)
    return success(data=user_dict)


@router.post("/token")
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        return fail("用户名或密码错误", 401)
    if not user.is_active:
        return fail("用户已被禁用", 400)
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return success(data=Token(access_token=access_token, token_type="bearer").model_dump())
