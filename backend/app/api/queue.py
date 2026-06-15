from typing import Dict, Any, Optional
from litestar import Router, get
from litestar.params import Query, Dependency

from app.api.deps import get_current_user, get_current_role
from app.core.constants import Role
from app.db.database import get_db_context
from app.schemas.common import ApiResponse, QueueResponse
from app.services.queue_service import QueueService


@get("")
async def get_my_queues(
    tab: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[QueueResponse]:
    with get_db_context() as db:
        queue_service = QueueService(db)
        result = queue_service.get_queue_for_role(
            role, user["username"], tab=tab, page=page, page_size=page_size
        )
        return ApiResponse(data=QueueResponse(**result))


@get("/statistics")
async def get_queue_statistics(
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[Dict[str, Any]]:
    with get_db_context() as db:
        queue_service = QueueService(db)
        statistics = queue_service.get_queue_statistics(role, user["username"])
        return ApiResponse(data=statistics)


router = Router(path="/queue", route_handlers=[
    get_my_queues,
    get_queue_statistics,
])
