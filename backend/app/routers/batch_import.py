import os
import io
import uuid
import pandas as pd
from datetime import datetime
from typing import Optional
from fastapi import (
    APIRouter, Depends,
    UploadFile, File, Query
)
from sqlalchemy import and_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ConflictType,
    ReleaseApplication, BatchImportBatch, BatchImportItem
)
from app.schemas import BatchImportResponse, BatchImportItemResult
from app.core.response import success, fail

router = APIRouter(prefix="/batch-import", tags=["批量导入管理"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(os.path.dirname(BASE_DIR), "uploads", "batch_import")
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {".xlsx", ".xls", ".csv"}


def normalize_fail_reason(reason: Optional[str]) -> Optional[str]:
    if not reason or not reason.strip():
        return None
    return reason


def generate_batch_no() -> str:
    now = datetime.now()
    return f"IMP{now.strftime('%Y%m%d%H%M%S')}"


def parse_apply_date(val):
    if pd.isna(val):
        return None
    if isinstance(val, datetime):
        return val
    try:
        return pd.to_datetime(val).to_pydatetime()
    except Exception:
        return None


def parse_deadline(val):
    if pd.isna(val):
        return None
    if isinstance(val, datetime):
        return val
    try:
        return pd.to_datetime(val).to_pydatetime()
    except Exception:
        return None


def check_conflicts(
    db: Session,
    apply_no: str,
    project_code: str,
    apply_date: Optional[datetime],
    row: pd.Series
) -> tuple:
    existing = db.query(ReleaseApplication).filter(
        ReleaseApplication.apply_no == apply_no
    ).first()
    if existing:
        if existing.status != Status.PENDING_CORRECTION:
            return (
                False, ConflictType.OVERWRITE,
                f"申请单号已存在且状态为[{existing.status.value}]，不允许覆盖"
            )
        return (
            False, ConflictType.DUPLICATE,
            f"申请单号已存在（待补正状态），可通过补正渠道更新"
        )
    if project_code and apply_date:
        same_day_app = db.query(ReleaseApplication).filter(
            and_(
                ReleaseApplication.project_code == project_code,
                ReleaseApplication.apply_date == apply_date.date()
                if hasattr(apply_date, 'date') else apply_date
            )
        ).first()
        if same_day_app and same_day_app.apply_no != apply_no:
            return (
                False, ConflictType.CONFLICT,
                f"同一项目[{project_code}]在[{apply_date.date()}]已有其他版本申请"
            )
    return True, None, None


@router.post("/import")
async def batch_import(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in [Role.REGISTRAR, Role.PM_ASSISTANT]:
        return fail("只有发布登记员或PM助理可以批量导入", 403)
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in ALLOWED_EXTENSIONS:
        return fail(f"不支持的文件类型: {file_ext}，仅支持 .xlsx/.xls/.csv", 400)
    file_content = await file.read()
    try:
        if file_ext == ".csv":
            df = pd.read_csv(io.BytesIO(file_content))
        else:
            df = pd.read_excel(io.BytesIO(file_content), engine="openpyxl")
    except Exception as e:
        return fail(f"文件解析失败: {str(e)}", 400)
    if df.empty:
        return fail("导入文件为空", 400)
    required_cols = [
        "apply_no", "project_code", "project_name"
    ]
    missing_cols = [c for c in required_cols if c not in df.columns]
    if missing_cols:
        return fail(f"缺少必要列: {', '.join(missing_cols)}", 400)
    batch_no = generate_batch_no()
    batch = BatchImportBatch(
        batch_no=batch_no,
        operator_id=current_user.id,
        file_name=file.filename,
        total_count=len(df),
        imported_at=datetime.utcnow()
    )
    db.add(batch)
    db.flush()
    item_results = []
    success_count = 0
    fail_count = 0
    duplicate_count = 0
    conflict_count = 0
    overwrite_count = 0
    for idx, row in df.iterrows():
        row_no = idx + 2
        apply_no = str(row.get("apply_no", "")).strip()
        project_code = str(row.get("project_code", "")).strip()
        project_name = str(row.get("project_name", "")).strip()
        if not apply_no or not project_code or not project_name:
            fail_reason = normalize_fail_reason("缺少必填字段：apply_no、project_code、project_name")
            item = BatchImportItem(
                batch_id=batch.id,
                row_no=row_no,
                apply_no=apply_no or None,
                is_success=False,
                conflict_type=None,
                fail_reason=fail_reason
            )
            db.add(item)
            fail_count += 1
            item_results.append(BatchImportItemResult(
                row_no=row_no,
                apply_no=apply_no or None,
                is_success=False,
                conflict_type=None,
                fail_reason=fail_reason,
                application_id=None,
                application_name=None
            ))
            continue
        apply_date = parse_apply_date(row.get("apply_date"))
        is_ok, conflict_type, fail_reason = check_conflicts(
            db, apply_no, project_code, apply_date, row
        )
        if not is_ok:
            if conflict_type == ConflictType.DUPLICATE:
                duplicate_count += 1
            elif conflict_type == ConflictType.CONFLICT:
                conflict_count += 1
            elif conflict_type == ConflictType.OVERWRITE:
                overwrite_count += 1
            fail_count += 1
            fail_reason = normalize_fail_reason(fail_reason)
            item = BatchImportItem(
                batch_id=batch.id,
                row_no=row_no,
                apply_no=apply_no,
                is_success=False,
                conflict_type=conflict_type,
                fail_reason=fail_reason
            )
            db.add(item)
            item_results.append(BatchImportItemResult(
                row_no=row_no,
                apply_no=apply_no,
                is_success=False,
                conflict_type=conflict_type.value if conflict_type else None,
                fail_reason=fail_reason,
                application_id=None,
                application_name=None
            ))
            continue
        try:
            contractor = str(row.get("contractor", "")).strip() or None
            project_manager = str(row.get("project_manager", "")).strip() or None
            dev_lead_name = str(row.get("dev_lead", "")).strip() or None
            delivery_mgr_name = str(row.get("delivery_mgr", "")).strip() or None
            description = str(row.get("description", "")).strip() or None
            deadline = parse_deadline(row.get("deadline"))
            required_str = str(row.get("required_attachments", "")).strip() or ""
            required_attachments = (
                [x.strip() for x in required_str.split(",") if x.strip()]
                if required_str else []
            )
            dev_lead_id = None
            if dev_lead_name:
                dev_user = db.query(User).filter(
                    User.full_name == dev_lead_name
                ).first()
                if dev_user:
                    dev_lead_id = dev_user.id
            delivery_mgr_id = None
            if delivery_mgr_name:
                mgr_user = db.query(User).filter(
                    User.full_name == delivery_mgr_name
                ).first()
                if mgr_user:
                    delivery_mgr_id = mgr_user.id
            app = ReleaseApplication(
                apply_no=apply_no,
                project_code=project_code,
                project_name=project_name,
                contractor=contractor,
                project_manager=project_manager,
                dev_lead_id=dev_lead_id,
                delivery_mgr_id=delivery_mgr_id,
                description=description,
                status=Status.REVIEWING,
                import_version=1,
                creator_id=current_user.id,
                required_attachments=required_attachments,
                apply_date=apply_date or datetime.utcnow(),
                deadline=deadline,
                created_at=datetime.utcnow(),
                updated_at=datetime.utcnow()
            )
            db.add(app)
            db.flush()
            item = BatchImportItem(
                batch_id=batch.id,
                row_no=row_no,
                apply_no=apply_no,
                is_success=True,
                conflict_type=None,
                fail_reason=None,
                application_id=app.id
            )
            db.add(item)
            success_count += 1
            item_results.append(BatchImportItemResult(
                row_no=row_no,
                apply_no=apply_no,
                is_success=True,
                conflict_type=None,
                fail_reason=None,
                application_id=app.id,
                application_name=project_name
            ))
        except Exception as e:
            fail_count += 1
            db.rollback()
            fail_reason = normalize_fail_reason(f"导入异常: {str(e)}")
            item = BatchImportItem(
                batch_id=batch.id,
                row_no=row_no,
                apply_no=apply_no,
                is_success=False,
                conflict_type=None,
                fail_reason=fail_reason
            )
            db.add(item)
            item_results.append(BatchImportItemResult(
                row_no=row_no,
                apply_no=apply_no,
                is_success=False,
                conflict_type=None,
                fail_reason=fail_reason,
                application_id=None,
                application_name=None
            ))
    batch.success_count = success_count
    batch.fail_count = fail_count
    batch.duplicate_count = duplicate_count
    batch.conflict_count = conflict_count
    batch.overwrite_count = overwrite_count
    db.commit()
    db.refresh(batch)
    diff_summary = {
        "total": len(df),
        "success": success_count,
        "fail": fail_count,
        "duplicate": duplicate_count,
        "conflict": conflict_count,
        "overwrite": overwrite_count
    }
    result = {
        "id": batch.id,
        "batch_no": batch.batch_no,
        "file_name": batch.file_name,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "total_count": len(df),
        "success_count": success_count,
        "fail_count": fail_count,
        "duplicate_count": duplicate_count,
        "conflict_count": conflict_count,
        "overwrite_count": overwrite_count,
        "imported_at": batch.imported_at.strftime("%Y-%m-%d %H:%M:%S") if batch.imported_at else None,
        "items": [r.model_dump() for r in item_results],
        "diff_summary": diff_summary
    }
    return success(data=result)


@router.get("/batches/{batch_no}")
def get_batch_result(
    batch_no: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    batch = db.query(BatchImportBatch).filter(
        BatchImportBatch.batch_no == batch_no
    ).first()
    if not batch:
        return fail(f"批次号 {batch_no} 不存在", 404)
    items = db.query(BatchImportItem).filter(
        BatchImportItem.batch_id == batch.id
    ).order_by(BatchImportItem.row_no.asc()).all()
    app_ids = [item.application_id for item in items if item.application_id]
    apps_map = {}
    if app_ids:
        apps = db.query(ReleaseApplication).filter(
            ReleaseApplication.id.in_(app_ids)
        ).all()
        apps_map = {a.id: a for a in apps}
    item_results = []
    for item in items:
        app = apps_map.get(item.application_id)
        item_results.append({
            "id": item.id,
            "row_no": item.row_no,
            "apply_no": item.apply_no,
            "is_success": item.is_success,
            "conflict_type": item.conflict_type.value if item.conflict_type else None,
            "fail_reason": item.fail_reason if item.fail_reason and item.fail_reason.strip() else None,
            "application_id": item.application_id,
            "application_name": app.project_name if app else None
        })
    diff_summary = {
        "total": batch.total_count,
        "success": batch.success_count,
        "fail": batch.fail_count,
        "duplicate": batch.duplicate_count,
        "conflict": batch.conflict_count,
        "overwrite": batch.overwrite_count
    }
    result = {
        "id": batch.id,
        "batch_no": batch.batch_no,
        "file_name": batch.file_name,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "duplicate_count": batch.duplicate_count,
        "conflict_count": batch.conflict_count,
        "overwrite_count": batch.overwrite_count,
        "imported_at": batch.imported_at.strftime("%Y-%m-%d %H:%M:%S") if batch.imported_at else None,
        "items": item_results,
        "diff_summary": diff_summary
    }
    return success(data=result)


@router.get("/batches")
def list_import_batches(
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(BatchImportBatch)
    if current_user.role not in [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.ADMIN if hasattr(Role, 'ADMIN') else '']:
        query = query.filter(BatchImportBatch.operator_id == current_user.id)
    total = query.count()
    batches = query.order_by(BatchImportBatch.imported_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    data = []
    for b in batches:
        data.append({
            "id": b.id,
            "batch_no": b.batch_no,
            "operator_id": b.operator_id,
            "operator_name": b.operator.full_name if b.operator else None,
            "file_name": b.file_name,
            "total_count": b.total_count,
            "success_count": b.success_count,
            "fail_count": b.fail_count,
            "duplicate_count": b.duplicate_count,
            "conflict_count": b.conflict_count,
            "overwrite_count": b.overwrite_count,
            "imported_at": b.imported_at.strftime("%Y-%m-%d %H:%M:%S") if b.imported_at else None
        })
    return success(data={"items": data, "total": total, "page": page, "page_size": page_size})


@router.get("/batches/id/{batch_id}")
def get_import_batch_by_id(
    batch_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    batch = db.query(BatchImportBatch).filter(BatchImportBatch.id == batch_id).first()
    if not batch:
        return fail(f"批次ID {batch_id} 不存在", 404)
    items = db.query(BatchImportItem).filter(
        BatchImportItem.batch_id == batch.id
    ).order_by(BatchImportItem.row_no.asc()).all()
    app_ids = [item.application_id for item in items if item.application_id]
    apps_map = {}
    if app_ids:
        apps = db.query(ReleaseApplication).filter(
            ReleaseApplication.id.in_(app_ids)
        ).all()
        apps_map = {a.id: a for a in apps}
    item_results = []
    for item in items:
        app = apps_map.get(item.application_id)
        item_results.append({
            "id": item.id,
            "row_no": item.row_no,
            "apply_no": item.apply_no,
            "is_success": item.is_success,
            "conflict_type": item.conflict_type.value if item.conflict_type else None,
            "fail_reason": item.fail_reason if item.fail_reason and item.fail_reason.strip() else None,
            "application_id": item.application_id,
            "application_name": app.project_name if app else None
        })
    diff_summary = {
        "total": batch.total_count,
        "success": batch.success_count,
        "fail": batch.fail_count,
        "duplicate": batch.duplicate_count,
        "conflict": batch.conflict_count,
        "overwrite": batch.overwrite_count
    }
    return success(data={
        "id": batch.id,
        "batch_no": batch.batch_no,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "file_name": batch.file_name,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "duplicate_count": batch.duplicate_count,
        "conflict_count": batch.conflict_count,
        "overwrite_count": batch.overwrite_count,
        "imported_at": batch.imported_at.strftime("%Y-%m-%d %H:%M:%S") if batch.imported_at else None,
        "items": item_results,
        "diff_summary": diff_summary
    })
