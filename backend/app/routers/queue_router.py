from typing import Optional
from litestar import Router, get, post
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException, NotFoundException
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user, get_token
from app.services.dispatch_service import (
    get_queue_list,
    get_queue_stats,
    process_status_action,
    check_queue_role_permission,
)
from app.schemas import (
    DispatchOrderOut,
    StatusUpdateRequest,
    PaginatedResponse,
)
from app.config import (
    ROLE_REGISTRAR,
    ROLE_AUDIT_SUPERVISOR,
    ROLE_SCHOOL_REVIEWER,
    QUEUE_ADMISSION_CONSULTANT,
    QUEUE_ACADEMIC_DIRECTOR,
    QUEUE_SCHOOL_ADMIN,
    STATUS_PENDING_SIGN,
    STATUS_ABNORMAL_RETURN,
    STATUS_SIGN_COMPLETED,
    ACTION_CORRECT,
    ACTION_PROCESS,
    ACTION_ARCHIVE,
)


class QueueController(Controller):
    path = "/queues"
    dependencies = {"db": Provide(get_db), "token": Provide(get_token)}

    @get("/{queue_type:str}")
    async def get_queue(
        self,
        db: Session,
        queue_type: str,
        token: str,
        status: Optional[str] = None,
        keyword: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse:
        user = get_current_user(db, token)

        valid_queues = [QUEUE_ADMISSION_CONSULTANT, QUEUE_ACADEMIC_DIRECTOR, QUEUE_SCHOOL_ADMIN]
        if queue_type not in valid_queues:
            raise NotFoundException("队列类型不存在")

        check_queue_role_permission(user, queue_type)

        items, total = get_queue_list(
            db, queue_role=queue_type, status=status, keyword=keyword,
            page=page, page_size=page_size
        )
        return PaginatedResponse(
            items=[DispatchOrderOut.model_validate(i) for i in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    @get("/{queue_type:str}/stats")
    async def get_queue_statistics(self, db: Session, queue_type: str, token: str) -> dict:
        user = get_current_user(db, token)

        valid_queues = [QUEUE_ADMISSION_CONSULTANT, QUEUE_ACADEMIC_DIRECTOR, QUEUE_SCHOOL_ADMIN]
        if queue_type not in valid_queues:
            raise NotFoundException("队列类型不存在")

        check_queue_role_permission(user, queue_type)

        stats = get_queue_stats(db, queue_role=queue_type)
        return stats

    @get("/my")
    async def get_my_queue(self, db: Session, token: str) -> dict:
        user = get_current_user(db, token)
        queue_type = user.queue_role

        stats = get_queue_stats(db, queue_role=queue_type)
        items, total = get_queue_list(db, queue_role=queue_type, page=1, page_size=10)

        return {
            "queue_type": queue_type,
            "stats": stats,
            "items": [DispatchOrderOut.model_validate(i) for i in items],
            "total": total,
        }

    @post("/{queue_type:str}/{dispatch_id:int}/action")
    async def queue_action(
        self,
        db: Session,
        queue_type: str,
        dispatch_id: int,
        data: StatusUpdateRequest,
        token: str,
    ) -> DispatchOrderOut:
        user = get_current_user(db, token)

        valid_queues = [QUEUE_ADMISSION_CONSULTANT, QUEUE_ACADEMIC_DIRECTOR, QUEUE_SCHOOL_ADMIN]
        if queue_type not in valid_queues:
            raise NotFoundException("队列类型不存在")

        check_queue_role_permission(user, queue_type)

        dispatch = process_status_action(
            db, dispatch_id, data, user, user.role,
            expected_version=data.expected_version
        )
        if not dispatch:
            raise NotFoundException("实习派遣单不存在")
        return DispatchOrderOut.model_validate(dispatch)


queue_router = Router(path="/api", route_handlers=[QueueController])
