import os
import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import (
    APIRouter, Depends,
    UploadFile, File, Query
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ReleaseApplication, Attachment, AuditLog
)
from app.schemas import AttachmentResponse
from app.core.response import success, fail

router = APIRouter(prefix="/attachments", tags=["附件管理"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(os.path.dirname(BASE_DIR), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".xls", ".xlsx",
    ".ppt", ".pptx", ".txt", ".zip", ".rar",
    ".jpg", ".jpeg", ".png", ".gif", ".bmp"
}
MAX_FILE_SIZE = 50 * 1024 * 1024


def create_audit_log(
    db: Session,
    application_id: int,
    operator_id: int,
    action: str,
    remark: Optional[str] = None
):
    log = AuditLog(
        application_id=application_id,
        operator_id=operator_id,
        action=action,
        remark=remark,
        operated_at=datetime.utcnow()
    )
    db.add(log)


@router.post("/upload")
async def upload_attachment(
    application_id: int = Query(..., description="申请ID"),
    attachment_type: Optional[str] = Query(None, description="附件类型"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if app.status == Status.COMPLETED:
        return fail("已办结的申请不能上传附件", 400)
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in ALLOWED_EXTENSIONS:
        return fail(f"不支持的文件类型: {file_ext}", 400)
    file_content = await file.read()
    file_size = len(file_content)
    if file_size > MAX_FILE_SIZE:
        return fail("文件大小超过限制 (最大 50MB)", 400)
    unique_filename = f"{uuid.uuid4().hex}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    with open(file_path, "wb") as f:
        f.write(file_content)
    original_filename = file.filename or unique_filename
    attachment = Attachment(
        application_id=application_id,
        attachment_type=attachment_type,
        file_name=original_filename,
        file_path=unique_filename,
        file_size=file_size,
        uploaded_by=current_user.id,
        uploaded_at=datetime.utcnow()
    )
    db.add(attachment)
    db.flush()
    create_audit_log(
        db, application_id, current_user.id,
        action="上传附件",
        remark=f"上传附件: {original_filename}, 类型: {attachment_type or '未分类'}"
    )
    db.commit()
    db.refresh(attachment)
    return success(data=AttachmentResponse.model_validate(attachment).model_dump())


@router.get("")
def list_attachments(
    application_id: int = Query(..., description="申请ID"),
    attachment_type: Optional[str] = Query(None, description="按附件类型筛选"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    query = db.query(Attachment).filter(
        Attachment.application_id == application_id
    )
    if attachment_type:
        query = query.filter(Attachment.attachment_type == attachment_type)
    attachments = query.order_by(Attachment.uploaded_at.desc()).all()
    data = [AttachmentResponse.model_validate(a).model_dump() for a in attachments]
    return success(data=data)


@router.get("/{attachment_id}/download")
def download_attachment(
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    attachment = db.query(Attachment).filter(
        Attachment.id == attachment_id
    ).first()
    if not attachment:
        return fail("附件不存在", 404)
    file_full_path = os.path.join(UPLOAD_DIR, attachment.file_path)
    if not os.path.exists(file_full_path):
        return fail("文件不存在或已被删除", 404)
    create_audit_log(
        db, attachment.application_id, current_user.id,
        action="下载附件",
        remark=f"下载附件: {attachment.file_name}"
    )
    db.commit()
    return FileResponse(
        path=file_full_path,
        filename=attachment.file_name,
        media_type="application/octet-stream"
    )


@router.delete("/{attachment_id}", status_code=200)
def delete_attachment(
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    attachment = db.query(Attachment).filter(
        Attachment.id == attachment_id
    ).first()
    if not attachment:
        return fail("附件不存在", 404)
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == attachment.application_id
    ).first()
    if app and app.status == Status.COMPLETED:
        return fail("已办结申请的附件不能删除", 400)
    if current_user.role not in [Role.REGISTRAR, Role.PM_ASSISTANT]:
        if attachment.uploaded_by != current_user.id:
            return fail("只能删除自己上传的附件", 403)
    file_full_path = os.path.join(UPLOAD_DIR, attachment.file_path)
    try:
        if os.path.exists(file_full_path):
            os.remove(file_full_path)
    except Exception:
        pass
    create_audit_log(
        db, attachment.application_id, current_user.id,
        action="删除附件",
        remark=f"删除附件: {attachment.file_name}"
    )
    db.delete(attachment)
    db.commit()
    return success(data=None, message="删除成功")
