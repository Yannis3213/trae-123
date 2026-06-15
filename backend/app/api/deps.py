from typing import Annotated, Dict, Any
from litestar import Request, Response
from litestar.exceptions import HTTPException
from litestar.params import Header, Dependency

from app.core.security import get_current_user_info
from app.core.constants import Role
from app.db.database import get_db_context


def get_current_user(authorization: Annotated[str, Header()]) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="缺少认证令牌",
        )
    token = authorization.replace("Bearer ", "")
    return get_current_user_info(token)


def get_current_role(user: Dict[str, Any] = Dependency(get_current_user)) -> Role:
    try:
        return Role(user["role"])
    except ValueError:
        raise HTTPException(
            status_code=403,
            detail="无效的用户角色",
        )


def get_db():
    with get_db_context() as db:
        yield db
