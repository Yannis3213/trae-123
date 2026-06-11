from datetime import date
from typing import Optional, List
from litestar import Router, get, post, put, Response
from litestar.params import Dependency, Body
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db_session, get_current_user
from app.core import success, error, paginated, batch_response
from app.models import User
from app.schemas import (
    InspectionCreate,
    InspectionUpdate,
    InspectionListItem,
    InspectionDetailResponse,
    VerifyRequest,
    ReviewRequest,
    ReturnRequest,
    BatchVerifyRequest,
    BatchReviewRequest,
    BatchRequest,
    AttachmentResponse,
    ProcessingRecordResponse,
    AuditNoteResponse,
    ExceptionReasonResponse,
)
from app.services.inspection_service import InspectionService


def _enrich_list_item(service: InspectionService, item):
    warning_status = service.calculate_warning_status(item.due_date, item.status)
    remaining_days = service.calculate_remaining_days(item.due_date, item.status)
    inspector_name = service.get_inspector_name(item)
    attachments_count = service.get_attachments_count(item)

    item_dict = {c.name: getattr(item, c.name) for c in item.__table__.columns}
    item_dict["warning_status"] = warning_status
    item_dict["remaining_days"] = remaining_days
    item_dict["inspector_name"] = inspector_name
    item_dict["attachments_count"] = attachments_count
    return item_dict


def _enrich_detail(service: InspectionService, item, user: User):
    warning_status = service.calculate_warning_status(item.due_date, item.status)
    remaining_days = service.calculate_remaining_days(item.due_date, item.status)

    item_dict = {c.name: getattr(item, c.name) for c in item.__table__.columns}
    item_dict["warning_status"] = warning_status
    item_dict["remaining_days"] = remaining_days

    item_dict["attachments"] = [
        AttachmentResponse.model_validate(a).model_dump() for a in item.attachments
    ]

    sorted_records = sorted(
        item.processing_records,
        key=lambda r: r.processed_at,
        reverse=True
    )
    item_dict["processing_records"] = [
        ProcessingRecordResponse.model_validate(r).model_dump() for r in sorted_records
    ]

    item_dict["audit_notes"] = [
        AuditNoteResponse.model_validate(n).model_dump() for n in item.audit_notes
        if n.note_type != "internal" or user.role in ["兽医主管", "场长"]
    ]

    item_dict["exception_reasons"] = [
        ExceptionReasonResponse.model_validate(e).model_dump() for e in item.exception_reasons
    ]

    return item_dict


@get("/", description="巡检单列表查询，支持按状态、角色、日期、barn_no、warning_status筛选")
async def list_inspections(
    status: Optional[str] = None,
    role: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    barn_no: Optional[str] = None,
    warning_status: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    user_id = current_user.id if role and role == current_user.role else None

    items, total = await service.list_inspections(
        status=status,
        role=role,
        user_id=user_id,
        start_date=start_date,
        end_date=end_date,
        barn_no=barn_no,
        warning_status=warning_status,
        page=page,
        page_size=page_size,
    )

    enriched_items = []
    for item in items:
        item_dict = _enrich_list_item(service, item)
        enriched_items.append(InspectionListItem(**item_dict).model_dump())

    return paginated(data=enriched_items, total=total, page=page, page_size=page_size)


@get("/{inspection_id:int}", description="巡检单详情查询，包含所有关联数据")
async def get_inspection_detail(
    inspection_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    inspection_dict = _enrich_detail(service, inspection, current_user)
    data = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=data)


@post("/", description="创建巡检单（饲养员）")
async def create_inspection(
    data: InspectionCreate,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    if current_user.role != "饲养员":
        return error(code=400, message="仅饲养员可创建巡检单")

    service = InspectionService(db)
    inspection = await service.create(
        data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )

    inspection_dict = _enrich_detail(service, inspection, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="创建成功")


@put("/{inspection_id:int}", description="更新巡检单草稿")
async def update_inspection(
    inspection_id: int,
    data: InspectionUpdate,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    updated, err = await service.update_draft(
        inspection,
        data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )
    if err:
        return error(code=400, message=err)

    inspection_dict = _enrich_detail(service, updated, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="更新成功")


@post("/{inspection_id:int}/submit", description="提交巡检单（草稿→待核验）")
async def submit_inspection(
    inspection_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    updated, err = await service.submit(
        inspection,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )
    if err:
        return error(code=400, message=err)

    inspection_dict = _enrich_detail(service, updated, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="提交成功")


@post("/{inspection_id:int}/verify", description="兽医主管核验（待核验→核验中→待复核）")
async def verify_inspection(
    inspection_id: int,
    data: VerifyRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    updated, err = await service.verify(
        inspection,
        data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )
    if err:
        return error(code=400, message=err)

    inspection_dict = _enrich_detail(service, updated, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="核验成功")


@post("/{inspection_id:int}/review", description="场长复核（待复核→已归档/已退回）")
async def review_inspection(
    inspection_id: int,
    data: ReviewRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    updated, err = await service.review(
        inspection,
        data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )
    if err:
        return error(code=400, message=err)

    inspection_dict = _enrich_detail(service, updated, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="复核成功")


@post("/{inspection_id:int}/return", description="退回补正（任何状态→草稿）")
async def return_inspection(
    inspection_id: int,
    data: ReturnRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    if current_user.role not in ["兽医主管", "场长"]:
        return error(code=400, message="仅兽医主管和场长可执行退回操作")

    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)

    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    updated, err = await service.return_inspection(
        inspection,
        data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )
    if err:
        return error(code=400, message=err)

    inspection_dict = _enrich_detail(service, updated, current_user)
    result = InspectionDetailResponse(**inspection_dict).model_dump()
    return success(data=result, message="退回成功")


@post("/batch/verify", description="批量核验，逐条返回成功/失败原因")
async def batch_verify(
    data: BatchVerifyRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    if current_user.role != "兽医主管":
        return error(code=400, message="仅兽医主管可执行批量核验")

    if not data.ids:
        return error(code=400, message="请选择要核验的巡检单")

    service = InspectionService(db)
    verify_data = VerifyRequest(
        result=data.result,
        remark=data.remark,
        version=2,
    )
    results = await service.batch_verify(
        data.ids,
        verify_data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )

    results_dicts = [r.model_dump() for r in results]
    success_count = sum(1 for r in results if r.success)
    failed_count = len(results) - success_count

    return batch_response(
        results=results_dicts,
        success_count=success_count,
        failed_count=failed_count,
    )


@post("/batch/review", description="批量复核，逐条返回成功/失败原因")
async def batch_review(
    data: BatchReviewRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    if current_user.role != "场长":
        return error(code=400, message="仅场长可执行批量复核")

    if not data.ids:
        return error(code=400, message="请选择要复核的巡检单")

    service = InspectionService(db)
    review_data = ReviewRequest(
        result=data.result,
        remark=data.remark,
        version=3,
    )
    results = await service.batch_review(
        data.ids,
        review_data,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )

    results_dicts = [r.model_dump() for r in results]
    success_count = sum(1 for r in results if r.success)
    failed_count = len(results) - success_count

    return batch_response(
        results=results_dicts,
        success_count=success_count,
        failed_count=failed_count,
    )


@post("/batch/push-overdue", description="逾期批量推进，逐条返回拦截结果")
async def batch_push_overdue(
    data: BatchRequest,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    if current_user.role not in ["兽医主管", "场长"]:
        return error(code=400, message="仅兽医主管和场长可执行逾期推进")

    if not data.ids:
        return error(code=400, message="请选择要推进的巡检单")

    service = InspectionService(db)
    results = await service.batch_push_overdue(
        data.ids,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )

    results_dicts = [r.model_dump() for r in results]
    success_count = sum(1 for r in results if r.success)
    failed_count = len(results) - success_count

    return batch_response(
        results=results_dicts,
        success_count=success_count,
        failed_count=failed_count,
    )


inspections_router = Router(
    path="/api/inspections",
    route_handlers=[
        list_inspections,
        get_inspection_detail,
        create_inspection,
        update_inspection,
        submit_inspection,
        verify_inspection,
        review_inspection,
        return_inspection,
        batch_verify,
        batch_review,
        batch_push_overdue,
    ],
)
