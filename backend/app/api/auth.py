from typing import Dict, Any
from litestar import Router, post, get
from litestar.exceptions import HTTPException
from litestar.params import Dependency

from app.api.deps import get_current_user
from app.schemas.user import UserLogin, UserResponse
from app.schemas.common import ApiResponse
from app.services.auth_service import AuthService
from app.db.database import get_db_context
from app.core.constants import ROLE_NAMES, Role


@post("/login")
async def login(data: UserLogin) -> ApiResponse[UserResponse]:
    with get_db_context() as db:
        try:
            auth_service = AuthService(db)
            result = auth_service.login(data)
            return ApiResponse(data=result, message="登录成功")
        except ValueError as e:
            raise HTTPException(status_code=401, detail=str(e))


@get("/me")
async def get_me(user: Dict[str, Any] = Dependency(get_current_user)) -> ApiResponse[Dict[str, Any]]:
    with get_db_context() as db:
        auth_service = AuthService(db)
        db_user = auth_service.get_user_by_username(user["username"])
        if not db_user:
            raise HTTPException(status_code=404, detail="用户不存在")
        
        return ApiResponse(data={
            "id": db_user.id,
            "username": db_user.username,
            "full_name": db_user.full_name,
            "role": db_user.role,
            "role_name": ROLE_NAMES.get(Role(db_user.role), db_user.role),
            "department": db_user.department,
            "phone": db_user.phone,
            "email": db_user.email,
        })


router = Router(path="/auth", route_handlers=[login, get_me])
