from typing import Dict, Any, Optional
from litestar import Router, get, post, put, delete
from litestar.exceptions import HTTPException
from litestar.params import Query, Body, Dependency

from app.api.deps import get_current_user, get_current_role
from app.core.constants import Role
from app.db.database import get_db_context
from app.schemas.energy_bill import (
    EnergyBillCreate,
    EnergyBillUpdate,
    EnergyBillResponse,
    EnergyBillListResponse,
    EnergyBillProcessRequest,
    BatchProcessRequest,
    BatchProcessResult,
)
from app.schemas.common import ApiResponse, FilterParams, PaginationParams
from app.services.bill_service import BillService


@get("")
async def get_bills(
    status: Optional[str] = Query(default=None),
    energy_type: Optional[str] = Query(default=None),
    park_name: Optional[str] = Query(default=None),
    enterprise_name: Optional[str] = Query(default=None),
    billing_period: Optional[str] = Query(default=None),
    current_module: Optional[str] = Query(default=None),
    bill_no: Optional[str] = Query(default=None),
    batch_no: Optional[str] = Query(default=None),
    is_overdue: Optional[bool] = Query(default=None),
    has_conflict: Optional[bool] = Query(default=None),
    keyword: Optional[str] = Query(default=None),
    page: int = Query(default=1),
    page_size: int = Query(default=20),
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[EnergyBillListResponse]:
    with get_db_context() as db:
        filters = FilterParams(
            status=status,
            energy_type=energy_type,
            park_name=park_name,
            enterprise_name=enterprise_name,
            billing_period=billing_period,
            current_module=current_module,
            bill_no=bill_no,
            batch_no=batch_no,
            is_overdue=is_overdue,
            has_conflict=has_conflict,
            keyword=keyword,
        )
        pagination = PaginationParams(page=page, page_size=page_size)
        
        bill_service = BillService(db)
        result = bill_service.get_bill_list(filters, pagination, role, user["username"])
        return ApiResponse(data=result)


@get("/{bill_id:int}")
async def get_bill(
    bill_id: int,
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[EnergyBillResponse]:
    with get_db_context() as db:
        try:
            bill_service = BillService(db)
            result = bill_service.get_bill_detail(bill_id)
            return ApiResponse(data=result)
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e))


@post("")
async def create_bill(
    data: EnergyBillCreate,
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[EnergyBillResponse]:
    with get_db_context() as db:
        try:
            bill_service = BillService(db)
            result = bill_service.create_bill(data, user["username"])
            return ApiResponse(data=result, message="创建成功")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))


@put("/{bill_id:int}")
async def update_bill(
    bill_id: int,
    data: EnergyBillUpdate,
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[EnergyBillResponse]:
    with get_db_context() as db:
        try:
            bill_service = BillService(db)
            result = bill_service.update_bill(bill_id, data, user["username"], role)
            return ApiResponse(data=result, message="更新成功")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))


@post("/process")
async def process_bill(
    data: EnergyBillProcessRequest,
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[Dict[str, Any]]:
    with get_db_context() as db:
        try:
            bill_service = BillService(db)
            bill, process_result = bill_service.process_bill(data, user["username"], role)
            return ApiResponse(
                data={
                    "bill": bill,
                    "process_result": process_result,
                },
                message="处理成功"
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))


@post("/batch-process")
async def batch_process(
    data: BatchProcessRequest,
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[BatchProcessResult]:
    with get_db_context() as db:
        bill_service = BillService(db)
        result = bill_service.batch_process(data, user["username"], role)
        return ApiResponse(data=result, message=f"批量处理完成：成功{result.success_count}条，失败{result.failed_count}条")


@post("/retry")
async def retry_failed_bills(
    data: Dict[str, Any],
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[BatchProcessResult]:
    with get_db_context() as db:
        bill_ids = data.get("bill_ids", [])
        if not bill_ids:
            raise HTTPException(status_code=400, detail="请选择要重试的账单")
        
        bill_service = BillService(db)
        result = bill_service.retry_failed_bills(bill_ids, user["username"], role)
        return ApiResponse(data=result, message=f"重试处理完成：成功{result.success_count}条，失败{result.failed_count}条")


router = Router(path="/bills", route_handlers=[
    get_bills,
    get_bill,
    create_bill,
    update_bill,
    process_bill,
    batch_process,
    retry_failed_bills,
])
