from litestar import Router, post, get
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotFoundException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas.schemas import LoginRequest, UserSchema
from app.utils.helpers import success_response, error_response, ErrorCode


class AuthController(Controller):
    path = "/api/auth"
    dependencies = {"db": Provide(get_db)}

    @post("/login")
    async def login(self, data: LoginRequest, db: Session) -> dict:
        user = db.query(User).filter(User.username == data.username).first()
        if not user:
            return error_response(ErrorCode.NOT_FOUND, "用户不存在")

        user_data = UserSchema.model_validate(user).model_dump()
        return success_response(user_data)


class UserController(Controller):
    path = "/api/users"
    dependencies = {"db": Provide(get_db)}

    @get("/")
    async def get_users(self, db: Session) -> dict:
        users = db.query(User).all()
        user_list = [UserSchema.model_validate(u).model_dump() for u in users]
        return success_response(user_list)


auth_router = Router(path="/api/auth", route_handlers=[AuthController])
user_router = Router(path="/api/users", route_handlers=[UserController])
