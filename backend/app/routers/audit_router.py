from typing import Optional
from litestar import Router, get
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user, get_token
from app.services.dispatch_service import get_audit_logs
from app.schemas import AuditLogOut


class AuditController(Controller):
    path = "/audit-logs"
    dependencies = {"db": Provide(get_db), "token": Provide(get_token)}

    @get()
    async def list_audit_logs(
        self,
        db: Session,
        token: str,
        dispatch_id: Optional[int] = None,
        user_id: Optional[int] = None,
        limit: int = 100,
    ) -> list:
        get_current_user(db, token)
        logs = get_audit_logs(db, dispatch_id=dispatch_id, user_id=user_id, limit=limit)
        return [AuditLogOut.model_validate(log) for log in logs]


audit_router = Router(path="/api", route_handlers=[AuditController])
