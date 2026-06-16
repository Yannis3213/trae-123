from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from datetime import timedelta

from .. import database
from ..auth import (
    authenticate_user,
    create_access_token,
    ACCESS_TOKEN_EXPIRE_MINUTES,
    get_current_user,
    ROLE_NAMES,
)
from ..schemas import TokenResponse, UserResponse

router = APIRouter()


@router.post("/login", response_model=TokenResponse)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={
            "sub": user["username"],
            "role": user["role"],
            "user_id": user["id"],
        },
        expires_delta=access_token_expires,
    )
    user_resp = UserResponse(
        id=user["id"],
        username=user["username"],
        real_name=user["real_name"],
        role=user["role"],
        role_name=ROLE_NAMES.get(user["role"], user["role"]),
        created_at=user["created_at"],
    )
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=user_resp,
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user=Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        username=current_user["username"],
        real_name=current_user["real_name"],
        role=current_user["role"],
        role_name=ROLE_NAMES.get(current_user["role"], current_user["role"]),
        created_at=current_user["created_at"],
    )
