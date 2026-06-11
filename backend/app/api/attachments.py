import os
import uuid
from typing import List
from litestar import Router, get, post, delete, Response
from litestar.params import Dependency, Body
from litestar.datastructures import UploadFile
from litestar.enums import RequestEncodingType
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.deps import get_db_session, get_current_user
from app.core import success, error
from app.models import User, Attachment
from app.schemas import AttachmentResponse
from app.services.inspection_service import InspectionService


@post("/", description="上传巡检单附件")
async def upload_attachment(
    inspection_id: int,
    evidence_type: str = "normal",
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
    data: UploadFile = Body(media_type=RequestEncodingType.MULTI_PART),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)
    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    if not data or not data.filename:
        return error(code=400, message="缺少上传文件")

    max_size = 10 * 1024 * 1024
    content = await data.read()
    if len(content) > max_size:
        return error(code=400, message=f"文件大小超过限制，最大为 {max_size // 1024 // 1024}MB")

    upload_dir = os.path.join(settings.BASE_DIR, "uploads")
    os.makedirs(upload_dir, exist_ok=True)

    file_ext = os.path.splitext(data.filename)[1]
    unique_filename = f"{uuid.uuid4().hex}{file_ext}"
    file_path = os.path.join(upload_dir, unique_filename)

    with open(file_path, "wb") as f:
        f.write(content)

    attachment = await service.add_attachment(
        inspection_id=inspection_id,
        file_name=data.filename,
        file_path=file_path,
        file_size=len(content),
        content_type=data.content_type,
        user_id=current_user.id,
        user_name=current_user.real_name,
        evidence_type=evidence_type,
    )

    return success(data=AttachmentResponse.model_validate(attachment).model_dump(), message="上传成功")


@get("/inspection/{inspection_id:int}", description="获取巡检单的所有附件")
async def get_attachments_by_inspection(
    inspection_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    service = InspectionService(db)
    inspection = await service.get_by_id(inspection_id)
    if not inspection:
        return error(code=404, message=f"巡检单 {inspection_id} 不存在")

    result = await db.execute(
        select(Attachment)
        .where(Attachment.inspection_id == inspection_id)
        .order_by(Attachment.uploaded_at.desc())
    )
    attachments = result.scalars().all()

    data = [AttachmentResponse.model_validate(a).model_dump() for a in attachments]
    return success(data=data)


@get("/{attachment_id:int}", description="获取附件详情")
async def get_attachment(
    attachment_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    result = await db.execute(
        select(Attachment).where(Attachment.id == attachment_id)
    )
    attachment = result.scalar_one_or_none()

    if not attachment:
        return error(code=404, message=f"附件 {attachment_id} 不存在")

    return success(data=AttachmentResponse.model_validate(attachment).model_dump())


@delete("/{attachment_id:int}", description="删除附件")
async def delete_attachment(
    attachment_id: int,
    db: AsyncSession = Dependency(get_db_session),
    current_user: User = Dependency(get_current_user),
) -> Response:
    result = await db.execute(
        select(Attachment).where(Attachment.id == attachment_id)
    )
    attachment = result.scalar_one_or_none()

    if not attachment:
        return error(code=404, message=f"附件 {attachment_id} 不存在")

    if attachment.uploader_id != current_user.id:
        return error(code=400, message="仅上传者可删除附件")

    if os.path.exists(attachment.file_path):
        os.remove(attachment.file_path)

    await db.delete(attachment)
    await db.commit()

    return success(message="删除成功")


attachments_router = Router(
    path="/api/attachments",
    route_handlers=[
        upload_attachment,
        get_attachments_by_inspection,
        get_attachment,
        delete_attachment,
    ],
)
