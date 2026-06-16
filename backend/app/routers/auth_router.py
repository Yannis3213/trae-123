from datetime import timedelta
from litestar import Router, post, get
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import authenticate_user, create_access_token, get_current_user, get_token
from app.schemas import LoginRequest, TokenResponse, UserOut
from app.config import ACCESS_TOKEN_EXPIRE_MINUTES


class AuthController(Controller):
    path = "/auth"
    dependencies = {"db": Provide(get_db)}

    @post("/login")
    async def login(self, db: Session, data: LoginRequest) -> TokenResponse:
        user = authenticate_user(db, data.username, data.password)
        if not user:
            raise NotAuthorizedException("用户名或密码错误")
        access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": user.username, "role": user.role},
            expires_delta=access_token_expires,
        )
        return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))

    @get("/me", dependencies={"token": Provide(get_token)})
    async def get_me(self, db: Session, token: str) -> UserOut:
        user = get_current_user(db, token)
        return UserOut.model_validate(user)


auth_router = Router(path="/api", route_handlers=[AuthController])
