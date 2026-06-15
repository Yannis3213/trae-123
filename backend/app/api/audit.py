from typing import Dict, Any, Optional
from litestar import Router, get
from litestar.exceptions import HTTPException
from litestar.params import Query, Dependency

from app.api.deps import get_current_user
from app.db.database import get_db_context
from app.schemas.common import ApiResponse, AuditLogListResponse, ProcessingRecordListResponse
from app.services.audit_service import AuditService


@get("/logs")
async def get_audit_logs(
    bill_id: Optional[int] = Query(default=None),
    batch_no: Optional[str] = Query(default=None),
    operator: Optional[str] = Query(default=None),
    operation_type: Optional[str] = Query(default=None),
    bill_no: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=500),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[AuditLogListResponse]:
    with get_db_context() as db:
        try:
            audit_service = AuditService(db)
            result = audit_service.get_audit_logs(
                bill_id=bill_id,
                batch_no=batch_no,
                operator=operator,
                operation_type=operation_type,
                bill_no=bill_no,
                start_date=start_date,
                end_date=end_date,
                page=page,
                page_size=page_size,
            )
            return ApiResponse(data=AuditLogListResponse(**result))
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))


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
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[ProcessingRecordListResponse]:
    with get_db_context() as db:
        audit_service = AuditService(db)
        result = audit_service.get_processing_records(
            bill_id,
            page=page,
            page_size=page_size,
        )
        return ApiResponse(data=ProcessingRecordListResponse(**result))


router = Router(path="/audit", route_handlers=[
    get_audit_logs,
    get_bill_audit_trail,
    get_processing_records,
])
