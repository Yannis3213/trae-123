from typing import List

from litestar import Router, get, Request
from litestar.controller import Controller
from litestar.di import Provide
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_user_role_label
from app.core.config import ROLE_REGISTRAR, ROLE_SUPERVISOR, ROLE_MANAGER
from app.models.models import User
from app.schemas.schemas import UserInfo


class UserController(Controller):
    path = "/users"
    dependencies = {"db": Provide(get_db)}

    @get("/registrars", tags=["用户"])
    async def list_registrars(self, request: Request, db: Session) -> List[UserInfo]:
        users = db.query(User).filter(User.role == ROLE_REGISTRAR).all()
        return [
            UserInfo(
                id=u.id,
                username=u.username,
                full_name=u.full_name,
                role=u.role,
                role_label=get_user_role_label(u),
                department=u.department,
            )
            for u in users
        ]

    @get("/supervisors", tags=["用户"])
    async def list_supervisors(self, request: Request, db: Session) -> List[UserInfo]:
        users = db.query(User).filter(User.role == ROLE_SUPERVISOR).all()
        return [
            UserInfo(
                id=u.id,
                username=u.username,
                full_name=u.full_name,
                role=u.role,
                role_label=get_user_role_label(u),
                department=u.department,
            )
            for u in users
        ]

    @get("/managers", tags=["用户"])
    async def list_managers(self, request: Request, db: Session) -> List[UserInfo]:
        users = db.query(User).filter(User.role == ROLE_MANAGER).all()
        return [
            UserInfo(
                id=u.id,
                username=u.username,
                full_name=u.full_name,
                role=u.role,
                role_label=get_user_role_label(u),
                department=u.department,
            )
            for u in users
        ]

    @get("/", tags=["用户"])
    async def list_all(self, request: Request, db: Session) -> List[UserInfo]:
        users = db.query(User).all()
        return [
            UserInfo(
                id=u.id,
                username=u.username,
                full_name=u.full_name,
                role=u.role,
                role_label=get_user_role_label(u),
                department=u.department,
            )
            for u in users
        ]


user_router = Router(path="/api", route_handlers=[UserController])
