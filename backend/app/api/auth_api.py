from litestar import Router, get, post, Request
from litestar.controller import Controller
from litestar.di import Provide
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import issue_token, get_user_role_label
from app.core.config import ROLE_LABELS
from app.models.models import User
from app.schemas.schemas import UserLogin, LoginResponse, UserInfo


class AuthController(Controller):
    path = "/auth"
    dependencies = {"db": Provide(get_db)}

    @post("/login", tags=["认证"])
    async def login(self, data: UserLogin, db: Session) -> LoginResponse:
        user = db.query(User).filter(User.username == data.username).first()
        if not user or user.password != data.password:
            from litestar.exceptions import NotAuthorizedException
            raise NotAuthorizedException("用户名或密码错误")
        token = issue_token(user)
        return LoginResponse(
            token=token,
            user=UserInfo(
                id=user.id,
                username=user.username,
                full_name=user.full_name,
                role=user.role,
                role_label=get_user_role_label(user),
                department=user.department,
            ),
        )

    @get("/me", tags=["认证"])
    async def me(self, request: Request, db: Session) -> UserInfo:
        user = request.state.current_user
        return UserInfo(
            id=user.id,
            username=user.username,
            full_name=user.full_name,
            role=user.role,
            role_label=get_user_role_label(user),
            department=user.department,
        )

    @get("/roles", tags=["认证"])
    async def get_roles(self) -> dict:
        return {"roles": ROLE_LABELS}


auth_router = Router(path="/api", route_handlers=[AuthController])
