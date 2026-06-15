from typing import Dict, Any
from litestar import Router, get
from litestar.params import Dependency

from app.api.deps import get_current_user, get_current_role
from app.core.constants import Role
from app.db.database import get_db_context
from app.schemas.common import ApiResponse
from app.services.queue_service import QueueService


@get("")
async def get_my_queues(
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[Dict[str, Any]]:
    with get_db_context() as db:
        queue_service = QueueService(db)
        queues = queue_service.get_queue_for_role(role, user["username"])
        statistics = queue_service.get_queue_statistics(role, user["username"])
        return ApiResponse(data={
            "queues": queues,
            "statistics": statistics,
        })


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
