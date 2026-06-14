from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ReleaseApplication,
    ProcessRecord, AuditLog,
    BatchProcessBatch, BatchProcessItem
)
from app.schemas import (
    BatchProcessRequest, BatchProcessResponse,
    BatchProcessItemResult
)
from app.core.response import success, fail

router = APIRouter(prefix="/batch-process", tags=["批量处理管理"])

STATUS_TRANSITION_RULES = {
    Role.REGISTRAR: {
        Status.PENDING_CORRECTION: [Status.REVIEWING],
    },
    Role.AUDITOR: {
        Status.REVIEWING: [Status.COMPLETED, Status.PENDING_CORRECTION],
    },
    Role.REVIEWER: {
        Status.REVIEWING: [Status.COMPLETED, Status.PENDING_CORRECTION],
    },
}

ROLE_ACTION_NAMES = {
    (Status.PENDING_CORRECTION, Status.REVIEWING): "重新提交",
    (Status.REVIEWING, Status.COMPLETED): "审核通过",
    (Status.REVIEWING, Status.PENDING_CORRECTION): "退回补正",
}


def check_required_attachments(application: ReleaseApplication) -> tuple:
    required = application.required_attachments or []
    if not required:
        return True, None
    existing_types = set()
    for att in application.attachments:
        if att.attachment_type:
            existing_types.add(att.attachment_type)
    missing = []
    for req in required:
        if req not in existing_types:
            missing.append(req)
    if missing:
        return False, f"缺少必填附件: {', '.join(missing)}"
    return True, None


def check_duplicate_operation(
    db: Session,
    application_id: int,
    operator_id: int,
    to_status: Status,
    minutes: int = 1
) -> bool:
    one_minute_ago = datetime.utcnow() - timedelta(minutes=minutes)
    count = db.query(ProcessRecord).filter(
        ProcessRecord.application_id == application_id,
        ProcessRecord.operator_id == operator_id,
        ProcessRecord.to_status == to_status,
        ProcessRecord.operated_at >= one_minute_ago
    ).count()
    return count > 0


def normalize_fail_reason(reason: Optional[str]) -> Optional[str]:
    if not reason or not reason.strip():
        return None
    return reason


def process_single_application(
    db: Session,
    application_id: int,
    to_status: Status,
    request_import_version: Optional[int],
    remark: Optional[str],
    current_user: User,
    batch: BatchProcessBatch,
    ip: Optional[str],
    ua: Optional[str]
) -> BatchProcessItemResult:
    from_status = None
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        fail_reason = normalize_fail_reason("申请不存在")
        item = BatchProcessItem(
            batch_id=batch.id,
            application_id=application_id,
            is_success=False,
            from_status=None,
            to_status=to_status,
            fail_reason=fail_reason
        )
        db.add(item)
        return BatchProcessItemResult(
            application_id=application_id,
            application_no=None,
            project_name=None,
            is_success=False,
            from_status=None,
            to_status=to_status.value if to_status else None,
            fail_reason=fail_reason
        )
    from_status = app.status
    try:
        transition_rules = STATUS_TRANSITION_RULES.get(current_user.role, {})
        allowed_transitions = transition_rules.get(from_status, [])
        if to_status not in allowed_transitions:
            fail_reason = normalize_fail_reason(
                f"角色[{current_user.role.value}]不允许从[{from_status.value}]"
                f"变更到[{to_status.value}]"
            )
            db.add(BatchProcessItem(
                batch_id=batch.id,
                application_id=app.id,
                is_success=False,
                from_status=from_status,
                to_status=to_status,
                fail_reason=fail_reason
            ))
            db.add(ProcessRecord(
                application_id=app.id,
                from_status=from_status,
                to_status=to_status,
                operator_id=current_user.id,
                remark=remark,
                fail_reason=fail_reason,
                batch_process_id=batch.id,
                operated_at=datetime.utcnow()
            ))
            db.add(AuditLog(
                application_id=app.id,
                operator_id=current_user.id,
                action="批量处理",
                from_status=from_status,
                to_status=to_status,
                remark=remark,
                fail_reason=fail_reason,
                is_success=False,
                operated_at=datetime.utcnow(),
                ip_address=ip,
                user_agent=ua
            ))
            return BatchProcessItemResult(
                application_id=app.id,
                application_no=app.apply_no,
                project_name=app.project_name,
                is_success=False,
                from_status=from_status.value if from_status else None,
                to_status=to_status.value if to_status else None,
                fail_reason=fail_reason
            )
        if app.current_handler_id and app.current_handler_id != current_user.id:
            if current_user.role not in [Role.AUDITOR, Role.REVIEWER]:
                fail_reason = normalize_fail_reason(
                    f"当前处理人为ID[{app.current_handler_id}]，您无权操作"
                )
                db.add(BatchProcessItem(
                    batch_id=batch.id,
                    application_id=app.id,
                    is_success=False,
                    from_status=from_status,
                    to_status=to_status,
                    fail_reason=fail_reason
                ))
                db.add(ProcessRecord(
                    application_id=app.id,
                    from_status=from_status,
                    to_status=to_status,
                    operator_id=current_user.id,
                    remark=remark,
                    fail_reason=fail_reason,
                    batch_process_id=batch.id,
                    operated_at=datetime.utcnow()
                ))
                db.add(AuditLog(
                    application_id=app.id,
                    operator_id=current_user.id,
                    action="批量处理",
                    from_status=from_status,
                    to_status=to_status,
                    remark=remark,
                    fail_reason=fail_reason,
                    is_success=False,
                    operated_at=datetime.utcnow(),
                    ip_address=ip,
                    user_agent=ua
                ))
                return BatchProcessItemResult(
                    application_id=app.id,
                    application_no=app.apply_no,
                    project_name=app.project_name,
                    is_success=False,
                    from_status=from_status.value if from_status else None,
                    to_status=to_status.value if to_status else None,
                    fail_reason=fail_reason
                )
        if to_status == Status.COMPLETED:
            ok, msg = check_required_attachments(app)
            if not ok:
                fail_reason = normalize_fail_reason(msg)
                db.add(BatchProcessItem(
                    batch_id=batch.id,
                    application_id=app.id,
                    is_success=False,
                    from_status=from_status,
                    to_status=to_status,
                    fail_reason=fail_reason
                ))
                db.add(ProcessRecord(
                    application_id=app.id,
                    from_status=from_status,
                    to_status=to_status,
                    operator_id=current_user.id,
                    remark=remark,
                    fail_reason=fail_reason,
                    batch_process_id=batch.id,
                    operated_at=datetime.utcnow()
                ))
                db.add(AuditLog(
                    application_id=app.id,
                    operator_id=current_user.id,
                    action="批量处理",
                    from_status=from_status,
                    to_status=to_status,
                    remark=remark,
                    fail_reason=fail_reason,
                    is_success=False,
                    operated_at=datetime.utcnow(),
                    ip_address=ip,
                    user_agent=ua
                ))
                return BatchProcessItemResult(
                    application_id=app.id,
                    application_no=app.apply_no,
                    project_name=app.project_name,
                    is_success=False,
                    from_status=from_status.value if from_status else None,
                    to_status=to_status.value if to_status else None,
                    fail_reason=fail_reason
                )
        request_version = request_import_version if request_import_version is not None else app.import_version
        if request_version != app.import_version:
            fail_reason = normalize_fail_reason(
                f"版本号不匹配: 请求版本[{request_version}] != "
                f"数据库版本[{app.import_version}]，请刷新后重试"
            )
            db.add(BatchProcessItem(
                batch_id=batch.id,
                application_id=app.id,
                is_success=False,
                from_status=from_status,
                to_status=to_status,
                fail_reason=fail_reason
            ))
            db.add(ProcessRecord(
                application_id=app.id,
                from_status=from_status,
                to_status=to_status,
                operator_id=current_user.id,
                remark=remark,
                fail_reason=fail_reason,
                batch_process_id=batch.id,
                operated_at=datetime.utcnow()
            ))
            db.add(AuditLog(
                application_id=app.id,
                operator_id=current_user.id,
                action="批量处理",
                from_status=from_status,
                to_status=to_status,
                remark=remark,
                fail_reason=fail_reason,
                is_success=False,
                operated_at=datetime.utcnow(),
                ip_address=ip,
                user_agent=ua
            ))
            return BatchProcessItemResult(
                application_id=app.id,
                application_no=app.apply_no,
                project_name=app.project_name,
                is_success=False,
                from_status=from_status.value if from_status else None,
                to_status=to_status.value if to_status else None,
                fail_reason=fail_reason
            )
        if check_duplicate_operation(db, app.id, current_user.id, to_status, 1):
            fail_reason = normalize_fail_reason("检测到近1分钟内有重复操作，请稍后再试")
            db.add(BatchProcessItem(
                batch_id=batch.id,
                application_id=app.id,
                is_success=False,
                from_status=from_status,
                to_status=to_status,
                fail_reason=fail_reason
            ))
            db.add(ProcessRecord(
                application_id=app.id,
                from_status=from_status,
                to_status=to_status,
                operator_id=current_user.id,
                remark=remark,
                fail_reason=fail_reason,
                batch_process_id=batch.id,
                operated_at=datetime.utcnow()
            ))
            db.add(AuditLog(
                application_id=app.id,
                operator_id=current_user.id,
                action="批量处理",
                from_status=from_status,
                to_status=to_status,
                remark=remark,
                fail_reason=fail_reason,
                is_success=False,
                operated_at=datetime.utcnow(),
                ip_address=ip,
                user_agent=ua
            ))
            return BatchProcessItemResult(
                application_id=app.id,
                application_no=app.apply_no,
                project_name=app.project_name,
                is_success=False,
                from_status=from_status.value if from_status else None,
                to_status=to_status.value if to_status else None,
                fail_reason=fail_reason
            )
        app.status = to_status
        app.import_version += 1
        app.updated_at = datetime.utcnow()
        if to_status == Status.PENDING_CORRECTION:
            app.current_handler_id = app.creator_id
        elif to_status == Status.REVIEWING:
            prev_handler = db.query(User).filter(User.id == app.current_handler_id).first()
            if prev_handler and prev_handler.role == Role.AUDITOR:
                app.current_handler_id = prev_handler.id
            else:
                first_auditor = db.query(User).filter(User.role == Role.AUDITOR).first()
                app.current_handler_id = first_auditor.id if first_auditor else None
        elif to_status == Status.COMPLETED:
            app.current_handler_id = None
        action_name = ROLE_ACTION_NAMES.get(
            (from_status, to_status), "批量处理"
        )
        db.add(BatchProcessItem(
            batch_id=batch.id,
            application_id=app.id,
            is_success=True,
            from_status=from_status,
            to_status=to_status,
            fail_reason=None
        ))
        db.add(ProcessRecord(
            application_id=app.id,
            from_status=from_status,
            to_status=to_status,
            operator_id=current_user.id,
            remark=remark,
            batch_process_id=batch.id,
            operated_at=datetime.utcnow()
        ))
        db.add(AuditLog(
            application_id=app.id,
            operator_id=current_user.id,
            action=action_name,
            from_status=from_status,
            to_status=to_status,
            remark=remark,
            is_success=True,
            operated_at=datetime.utcnow(),
            ip_address=ip,
            user_agent=ua
        ))
        return BatchProcessItemResult(
            application_id=app.id,
            application_no=app.apply_no,
            project_name=app.project_name,
            is_success=True,
            from_status=from_status.value if from_status else None,
            to_status=to_status.value if to_status else None,
            fail_reason=None
        )
    except Exception as e:
        db.rollback()
        fail_reason = normalize_fail_reason(f"系统异常: {str(e)}")
        app_no = app.apply_no if app else None
        proj_name = app.project_name if app else None
        return BatchProcessItemResult(
            application_id=application_id,
            application_no=app_no,
            project_name=proj_name,
            is_success=False,
            from_status=from_status.value if from_status else None,
            to_status=to_status.value if to_status else None,
            fail_reason=fail_reason
        )


ACTION_TO_STATUS = {
    "approve": Status.COMPLETED,
    "reject": Status.PENDING_CORRECTION,
    "resubmit": Status.REVIEWING,
    "complete": Status.COMPLETED,
    "return": Status.PENDING_CORRECTION,
}


@router.post("/process")
def batch_process(
    request_data: BatchProcessRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    request: Request = None
):
    if not request_data.apply_ids:
        return fail("请选择要处理的申请", 400)
    if len(request_data.apply_ids) > 100:
        return fail("单次批量处理不能超过100条", 400)
    if current_user.role not in [
        Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER
    ]:
        return fail("当前角色不允许执行批量处理操作", 403)
    to_status = request_data.to_status
    if to_status is None:
        action_lower = request_data.action.lower()
        to_status = ACTION_TO_STATUS.get(action_lower)
        if to_status is None:
            return fail(f"不支持的操作类型: {request_data.action}", 400)
    ip = request.client.host if request else None
    ua = request.headers.get("user-agent") if request else None
    batch = BatchProcessBatch(
        operator_id=current_user.id,
        action=request_data.action,
        remark=request_data.remark,
        total_count=len(request_data.apply_ids),
        processed_at=datetime.utcnow()
    )
    db.add(batch)
    db.flush()
    results = []
    success_count = 0
    fail_count = 0
    for app_id in request_data.apply_ids:
        result = process_single_application(
            db=db,
            application_id=app_id,
            to_status=to_status,
            request_import_version=request_data.import_version,
            remark=request_data.remark,
            current_user=current_user,
            batch=batch,
            ip=ip,
            ua=ua
        )
        results.append(result)
        if result.is_success:
            success_count += 1
        else:
            fail_count += 1
    batch.success_count = success_count
    batch.fail_count = fail_count
    db.commit()
    db.refresh(batch)
    result_data = {
        "batch_id": batch.id,
        "batch_no": f"PRC{str(batch.id).zfill(6)}",
        "action": batch.action,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "processed_at": batch.processed_at.strftime("%Y-%m-%d %H:%M:%S") if batch.processed_at else None,
        "remark": batch.remark,
        "items": [r.model_dump() for r in results]
    }
    return success(data=result_data)


@router.get("/batches/{batch_id}")
def get_batch_process_result(
    batch_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    batch = db.query(BatchProcessBatch).filter(
        BatchProcessBatch.id == batch_id
    ).first()
    if not batch:
        return fail(f"批次 {batch_id} 不存在", 404)
    items = db.query(BatchProcessItem).filter(
        BatchProcessItem.batch_id == batch.id
    ).all()
    app_ids = [item.application_id for item in items if item.application_id]
    apps_map = {}
    if app_ids:
        apps = db.query(ReleaseApplication).filter(
            ReleaseApplication.id.in_(app_ids)
        ).all()
        apps_map = {a.id: a for a in apps}
    results = []
    for item in items:
        app = apps_map.get(item.application_id)
        results.append({
            "id": item.id,
            "application_id": item.application_id,
            "application_no": app.apply_no if app else None,
            "project_name": app.project_name if app else None,
            "is_success": item.is_success,
            "from_status": item.from_status.value if item.from_status else None,
            "to_status": item.to_status.value if item.to_status else None,
            "fail_reason": item.fail_reason if item.fail_reason and item.fail_reason.strip() else None
        })
    result_data = {
        "batch_id": batch.id,
        "batch_no": f"PRC{str(batch.id).zfill(6)}",
        "action": batch.action,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "processed_at": batch.processed_at.strftime("%Y-%m-%d %H:%M:%S") if batch.processed_at else None,
        "remark": batch.remark,
        "items": results
    }
    return success(data=result_data)


@router.get("/batches")
def list_process_batches(
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(BatchProcessBatch)
    if current_user.role not in [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER]:
        query = query.filter(BatchProcessBatch.operator_id == current_user.id)
    total = query.count()
    batches = query.order_by(BatchProcessBatch.processed_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    data = []
    for b in batches:
        data.append({
            "id": b.id,
            "batch_no": f"PRC{str(b.id).zfill(6)}",
            "action": b.action,
            "remark": b.remark,
            "operator_id": b.operator_id,
            "operator_name": b.operator.full_name if b.operator else None,
            "total_count": b.total_count,
            "success_count": b.success_count,
            "fail_count": b.fail_count,
            "processed_at": b.processed_at.strftime("%Y-%m-%d %H:%M:%S") if b.processed_at else None
        })
    return success(data={"items": data, "total": total, "page": page, "page_size": page_size})


@router.get("/batches/id/{batch_id}")
def get_process_batch_by_id(
    batch_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    batch = db.query(BatchProcessBatch).filter(BatchProcessBatch.id == batch_id).first()
    if not batch:
        return fail(f"批次ID {batch_id} 不存在", 404)
    items = db.query(BatchProcessItem).filter(
        BatchProcessItem.batch_id == batch.id
    ).all()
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
            "application_id": item.application_id,
            "application_no": app.apply_no if app else None,
            "project_name": app.project_name if app else None,
            "is_success": item.is_success,
            "from_status": item.from_status.value if item.from_status else None,
            "to_status": item.to_status.value if item.to_status else None,
            "fail_reason": item.fail_reason if item.fail_reason and item.fail_reason.strip() else None
        })
    return success(data={
        "id": batch.id,
        "batch_no": f"PRC{str(batch.id).zfill(6)}",
        "action": batch.action,
        "remark": batch.remark,
        "operator_id": batch.operator_id,
        "operator_name": batch.operator.full_name if batch.operator else None,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "processed_at": batch.processed_at.strftime("%Y-%m-%d %H:%M:%S") if batch.processed_at else None,
        "items": item_results
    })
