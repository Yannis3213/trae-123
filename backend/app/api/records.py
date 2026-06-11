from typing import List
from litestar import Router, get, post, Response
from litestar.params import Dependency
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db_session, get_current_user
from app.core import success, error
from app.models import User, ProcessingRecord, AuditNote
from app.schemas import (
    ProcessingRecordResponse,
    AuditNoteResponse,
    AuditNoteCreate,
)
from app.services.inspection_service import InspectionService


@get("/inspection/{inspection_id:int}", description="获取巡检单的处理记录")
async def get_records_by_inspection(
    inspection_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)
    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    result = await db.execute(
        select(ProcessingRecord)
        .where(ProcessingRecord.inspection_id == inspection_id)
        .order_by(ProcessingRecord.processed_at.asc())
    )
    records = result.scalars().all()

    data = [ProcessingRecordResponse.model_validate(r).model_dump() for r in records]
    return success(data=data)


@get("/{record_id:int}", description="获取处理记录详情")
async def get_record(
    record_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    result = await db.execute(
        select(ProcessingRecord).where(ProcessingRecord.id == record_id)
    )
    record = result.scalar_one_or_none()

    if not record:
        return error(code=404, message=f"处理记录 {record_id} 不存在")

    return success(data=ProcessingRecordResponse.model_validate(record).model_dump())


@get("/audit-notes/inspection/{inspection_id:int}", description="获取巡检单的审计备注")
async def get_audit_notes_by_inspection(
    inspection_id: int,
    include_internal: bool = False,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)
    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    query = select(AuditNote).where(AuditNote.inspection_id == inspection_id)

    if not include_internal:
        query = query.where(AuditNote.note_type != "internal")
    else:
        if current_user.role not in ["兽医主管", "场长"]:
            return error(code=400, message="仅兽医主管和场长可查看内部备注")

    query = query.order_by(AuditNote.created_at.desc())
    result = await db.execute(query)
    notes = result.scalars().all()

    data = [AuditNoteResponse.model_validate(n).model_dump() for n in notes]
    return success(data=data)


@post("/audit-notes", description="添加审计备注")
async def add_audit_note(
    data: AuditNoteCreate,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(data.inspection_id)
    if not inspection:
        return error(code=404, message=f"巡检单 {data.inspection_id} 不存在")

    if data.is_internal and current_user.role not in ["兽医主管", "场长"]:
        return error(code=400, message="仅兽医主管和场长可添加内部备注")

    note = await service.add_audit_note(
        inspection_id=data.inspection_id,
        content=data.content,
        is_internal=data.is_internal,
        user_id=current_user.id,
        user_name=current_user.real_name,
        user_role=current_user.role,
    )

    return success(data=AuditNoteResponse.model_validate(note).model_dump(), message="添加成功")


@get("/audit-notes/{note_id:int}", description="获取审计备注详情")
async def get_audit_note(
    note_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    result = await db.execute(
        select(AuditNote).where(AuditNote.id == note_id)
    )
    note = result.scalar_one_or_none()

    if not note:
        return error(code=404, message=f"审计备注 {note_id} 不存在")

    if note.note_type == "internal" and current_user.role not in ["兽医主管", "场长"]:
        return error(code=400, message="仅兽医主管和场长可查看内部备注")

    return success(data=AuditNoteResponse.model_validate(note).model_dump())


records_router = Router(
    path="/api/records",
    route_handlers=[
        get_records_by_inspection,
        get_record,
        get_audit_notes_by_inspection,
        add_audit_note,
        get_audit_note,
    ],
)
