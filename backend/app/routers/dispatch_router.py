from typing import Optional
from litestar import Router, get, post, put, delete
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException, NotFoundException
from litestar.params import Parameter
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user, get_token
from app.services.dispatch_service import (
    get_dispatch_list,
    get_dispatch_by_id,
    create_dispatch,
    update_dispatch,
    process_status_action,
    get_audit_logs,
    validate_return_visit,
    check_step_permission,
)
from app.schemas import (
    DispatchOrderOut,
    DispatchOrderDetail,
    DispatchOrderCreate,
    DispatchOrderUpdate,
    StatusUpdateRequest,
    PaginatedResponse,
    AuditLogOut,
)
from app.config import (
    ROLE_REGISTRAR,
    ROLE_AUDIT_SUPERVISOR,
    ROLE_SCHOOL_REVIEWER,
)


class DispatchController(Controller):
    path = "/dispatches"
    dependencies = {"db": Provide(get_db), "token": Provide(get_token)}

    @get()
    async def list_dispatches(
        self,
        db: Session,
        token: str,
        status: Optional[str] = None,
        main_status: Optional[str] = None,
        current_step: Optional[str] = None,
        keyword: Optional[str] = None,
        batch_id: Optional[int] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse:
        user = get_current_user(db, token)
        items, total = get_dispatch_list(
            db, status=status, main_status=main_status, current_step=current_step,
            keyword=keyword, batch_id=batch_id, page=page, page_size=page_size, user=user
        )
        return PaginatedResponse(
            items=[DispatchOrderOut.model_validate(i) for i in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    @get("/{dispatch_id:int}")
    async def get_dispatch(self, db: Session, dispatch_id: int, token: str) -> DispatchOrderDetail:
        user = get_current_user(db, token)
        dispatch = get_dispatch_by_id(db, dispatch_id)
        if not dispatch:
            raise NotFoundException("实习派遣单不存在")
        check_step_permission(user, dispatch)
        return DispatchOrderDetail.model_validate(dispatch)

    @post()
    async def create_dispatch_order(self, db: Session, data: DispatchOrderCreate, token: str) -> DispatchOrderOut:
        user = get_current_user(db, token)
        dispatch = create_dispatch(db, data, user)
        return DispatchOrderOut.model_validate(dispatch)

    @put("/{dispatch_id:int}")
    async def update_dispatch_order(
        self, db: Session, dispatch_id: int, data: DispatchOrderUpdate, token: str
    ) -> DispatchOrderOut:
        user = get_current_user(db, token)
        dispatch = update_dispatch(db, dispatch_id, data, user)
        if not dispatch:
            raise NotFoundException("实习派遣单不存在")
        return DispatchOrderOut.model_validate(dispatch)

    @post("/{dispatch_id:int}/action")
    async def dispatch_action(
        self, db: Session, dispatch_id: int, data: StatusUpdateRequest, token: str
    ) -> DispatchOrderOut:
        user = get_current_user(db, token)
        dispatch = process_status_action(
            db, dispatch_id, data, user, user.role,
            expected_version=data.expected_version
        )
        if not dispatch:
            raise NotFoundException("实习派遣单不存在")
        return DispatchOrderOut.model_validate(dispatch)

    @get("/{dispatch_id:int}/audit-logs")
    async def get_audit_logs_list(self, db: Session, dispatch_id: int, token: str) -> list:
        user = get_current_user(db, token)
        dispatch = get_dispatch_by_id(db, dispatch_id)
        if dispatch:
            check_step_permission(user, dispatch)
        logs = get_audit_logs(db, dispatch_id=dispatch_id)
        return [AuditLogOut.model_validate(log) for log in logs]

    @get("/{dispatch_id:int}/validate")
    async def validate_dispatch(self, db: Session, dispatch_id: int, token: str) -> dict:
        user = get_current_user(db, token)
        dispatch = get_dispatch_by_id(db, dispatch_id)
        if not dispatch:
            raise NotFoundException("实习派遣单不存在")
        check_step_permission(user, dispatch)
        errors = validate_return_visit(dispatch)
        return {
            "valid": len(errors) == 0,
            "errors": errors,
        }


dispatch_router = Router(path="/api", route_handlers=[DispatchController])
