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
    SubmitRequest,
    VerifyRequest,
    ReviewRequest,
    ReturnRequest,
    BatchVerifyRequest,
    BatchReviewRequest,
    BatchRequest,
    InspectionListItem,
    InspectionDetailResponse,
)
from app.services.inspection_service import InspectionService


def _enrich_list_item(service: InspectionService, item):
    warning_status = service.calculate_warning_status(item.due_date, item.status)
    remaining_days = service.calculate_remaining_days(item.due_date, item.status)
    attachments_count = service.get_attachments_count(item)

    item_dict = {c.name: getattr(item, c.name) for c in item.__table__.columns}
    item_dict["warning_status"] = warning_status
    item_dict["remaining_days"] = remaining_days
    item_dict["attachments_count"] = attachments_count
    return item_dict


def _enrich_detail(service: InspectionService, item, user: User):
    warning_status = service.calculate_warning_status(item.due_date, item.status)
    remaining_days = service.calculate_remaining_days(item.due_date, item.status)

    item_dict = {c.name: getattr(item, c.name) for c in item.__table__.columns}
    item_dict["warning_status"] = warning_status
    item_dict["remaining_days"] = remaining_days

    from app.schemas import (
        AttachmentResponse,
        ProcessingRecordResponse,
        AuditNoteResponse,
        ExceptionReasonResponse,
    )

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

    items, total = await service.list_inspections(
        status=status,
        role=role,
        start_date=start_date,
        end_date=end_date,
        barn_no=barn_no,
        warning_status=warning_status,
        page=page,
        page_size=page_size,
        current_user=current_user,
    )

    enriched_items = [_enrich_list_item(service, item) for item in items]
    validated_items = [InspectionListItem(**item) for item in enriched_items]

    return paginated(
        data=[item.model_dump() for item in validated_items],
        total=total,
        page=page,
        page_size=page_size,
    )


@get("/{inspection_id:int}", description="获取巡检单详情，包含附件、处理记录、审计备注、异常原因")
async def get_inspection_detail(
    inspection_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_inspection_by_id(inspection_id)

    if not inspection:
        return error(code=404, message="巡检单不存在")

    if current_user.role == InspectionService.ROLE_FEEDER:
        if inspection.inspector_id != current_user.id:
            return error(code=403, message="越权访问：无权查看此单据")

    enriched = _enrich_detail(service, inspection, current_user)
    detail = InspectionDetailResponse(**enriched)

    return success(data=detail.model_dump(), message="获取详情成功")


@post("/", description="创建巡检单草稿（饲养员）")
async def create_inspection(
    data: InspectionCreate = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    try:
        inspection = await service.create_inspection(data, current_user)
        await db.commit()
        await db.refresh(inspection)

        enriched = _enrich_detail(service, inspection, current_user)
        detail = InspectionDetailResponse(**enriched)

        return success(data=detail.model_dump(), message="创建成功")
    except ValueError as e:
        return error(code=400, message=str(e))


@put("/{inspection_id:int}", description="更新巡检单草稿")
async def update_inspection(
    inspection_id: int,
    data: InspectionUpdate = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_inspection_by_id(inspection_id)

    if not inspection:
        return error(code=404, message="巡检单不存在")

    try:
        updated = await service.update_inspection(inspection, data, current_user)
        await db.commit()
        await db.refresh(updated)

        enriched = _enrich_detail(service, updated, current_user)
        detail = InspectionDetailResponse(**enriched)

        return success(data=detail.model_dump(), message="更新成功")
    except ValueError as e:
        return error(code=400, message=str(e))


@post("/{inspection_id:int}/submit", description="提交巡检单（草稿→待核验）")
async def submit_inspection(
    inspection_id: int,
    data: SubmitRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_inspection_by_id(inspection_id)

    if not inspection:
        return error(code=404, message="巡检单不存在")

    vet = await service.get_user_by_role(InspectionService.ROLE_VET_SUPERVISOR)
    if not vet:
        return error(code=500, message="系统错误：未配置兽医主管账号")

    farm_manager = await service.get_user_by_role(InspectionService.ROLE_FARM_MANAGER)
    if not farm_manager:
        return error(code=500, message="系统错误：未配置场长账号")

    try:
        updated = await service.submit_inspection(inspection, data, current_user, vet, farm_manager)
        await db.commit()
        await db.refresh(updated)

        enriched = _enrich_detail(service, updated, current_user)
        detail = InspectionDetailResponse(**enriched)

        return success(data=detail.model_dump(), message="提交成功，等待兽医主管核验")
    except ValueError as e:
        return error(code=400, message=str(e))


@post("/{inspection_id:int}/verify", description="兽医主管核验（待核验/核验中→待复核）")
async def verify_inspection(
    inspection_id: int,
    data: VerifyRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role != InspectionService.ROLE_VET_SUPERVISOR:
        return error(code=403, message="越权操作：仅兽医主管可执行核验")

    inspection = await service.get_inspection_by_id(inspection_id)
    if not inspection:
        return error(code=404, message="巡检单不存在")

    try:
        updated = await service.verify_inspection(inspection, data, current_user)
        await db.commit()
        await db.refresh(updated)

        enriched = _enrich_detail(service, updated, current_user)
        detail = InspectionDetailResponse(**enriched)

        return success(data=detail.model_dump(), message="核验完成")
    except ValueError as e:
        return error(code=400, message=str(e))


@post("/{inspection_id:int}/review", description="场长复核（待复核→已归档/已退回）")
async def review_inspection(
    inspection_id: int,
    data: ReviewRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role != InspectionService.ROLE_FARM_MANAGER:
        return error(code=403, message="越权操作：仅场长可执行复核")

    inspection = await service.get_inspection_by_id(inspection_id)
    if not inspection:
        return error(code=404, message="巡检单不存在")

    try:
        updated = await service.review_inspection(inspection, data, current_user)
        await db.commit()
        await db.refresh(updated)

        enriched = _enrich_detail(service, updated, current_user)
        detail = InspectionDetailResponse(**enriched)

        result_msg = "复核通过，已归档" if data.result != "returned" else "已退回补正"
        return success(data=detail.model_dump(), message=result_msg)
    except ValueError as e:
        return error(code=400, message=str(e))


@post("/{inspection_id:int}/return", description="退回补正")
async def return_inspection(
    inspection_id: int,
    data: ReturnRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role not in [InspectionService.ROLE_VET_SUPERVISOR, InspectionService.ROLE_FARM_MANAGER]:
        return error(code=403, message="越权操作：仅兽医主管或场长可执行退回")

    inspection = await service.get_inspection_by_id(inspection_id)
    if not inspection:
        return error(code=404, message="巡检单不存在")

    try:
        updated = await service.return_inspection(inspection, data, current_user)
        await db.commit()
        await db.refresh(updated)

        enriched = _enrich_detail(service, updated, current_user)
        detail = InspectionDetailResponse(**enriched)

        return success(data=detail.model_dump(), message="已退回补正")
    except ValueError as e:
        return error(code=400, message=str(e))


@post("/batch/verify", description="批量核验（兽医主管）")
async def batch_verify(
    data: BatchVerifyRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role != InspectionService.ROLE_VET_SUPERVISOR:
        return error(code=403, message="越权操作：仅兽医主管可执行批量核验")

    result = await service.batch_verify(data.ids, data.result, data.remark, current_user)
    return batch_response(
        results=result["results"],
        success_count=result["success_count"],
        failed_count=result["failed_count"],
        message="批量核验完成",
    )


@post("/batch/review", description="批量复核（场长）")
async def batch_review(
    data: BatchReviewRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role != InspectionService.ROLE_FARM_MANAGER:
        return error(code=403, message="越权操作：仅场长可执行批量复核")

    result = await service.batch_review(data.ids, data.result, data.remark, current_user)
    return batch_response(
        results=result["results"],
        success_count=result["success_count"],
        failed_count=result["failed_count"],
        message="批量复核完成",
    )


@post("/batch/push-overdue", description="逾期批量推进")
async def batch_push_overdue(
    data: BatchRequest = Body(),
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)

    if current_user.role not in [InspectionService.ROLE_VET_SUPERVISOR, InspectionService.ROLE_FARM_MANAGER]:
        return error(code=403, message="越权操作：仅兽医主管或场长可执行批量逾期推进")

    result = await service.batch_push_overdue(data.ids, data.remark, current_user)
    return batch_response(
        results=result["results"],
        success_count=result["success_count"],
        failed_count=result["failed_count"],
        message="批量逾期推进完成",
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
    tags=["养殖巡检单"],
)
