from typing import Dict, Any, Optional
from litestar import Router, get
from litestar.exceptions import HTTPException
from litestar.params import Query, Dependency

from app.api.deps import get_current_user
from app.db.database import get_db_context
from app.schemas.common import ApiResponse
from app.services.audit_service import AuditService


@get("/logs")
async def get_audit_logs(
    bill_id: Optional[int] = Query(default=None),
    batch_no: Optional[str] = Query(default=None),
    operator: Optional[str] = Query(default=None),
    operation_type: Optional[str] = Query(default=None),
    skip: int = Query(default=0),
    limit: int = Query(default=100),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[list]:
    with get_db_context() as db:
        audit_service = AuditService(db)
        logs = audit_service.get_audit_logs(
            bill_id=bill_id,
            batch_no=batch_no,
            operator=operator,
            operation_type=operation_type,
            skip=skip,
            limit=limit,
        )
        return ApiResponse(data=logs)


@get("/bill/{bill_id:int}")
async def get_bill_audit_trail(
    bill_id: int,
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[Dict[str, Any]]:
    with get_db_context() as db:
        try:
            audit_service = AuditService(db)
            result = audit_service.get_bill_audit_trail(bill_id)
            return ApiResponse(data=result)
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e))


@get("/records/{bill_id:int}")
async def get_processing_records(
    bill_id: int,
    skip: int = Query(default=0),
    limit: int = Query(default=50),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[list]:
    with get_db_context() as db:
        audit_service = AuditService(db)
        records = audit_service.get_processing_records(bill_id, skip=skip, limit=limit)
        return ApiResponse(data=records)


router = Router(path="/audit", route_handlers=[
    get_audit_logs,
    get_bill_audit_trail,
    get_processing_records,
])
