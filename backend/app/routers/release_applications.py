from datetime import datetime, timedelta
from typing import List, Optional
import random
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import and_, or_, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, Priority, ReleaseApplication,
    ProcessRecord, AuditLog, Attachment
)
from app.schemas import (
    ReleaseApplicationCreate, ReleaseApplicationUpdate,
    ReleaseApplicationResponse, ReleaseApplicationListResponse,
    StatusChangeRequest,
    ProcessRecordResponse
)
from app.core.response import success, fail

router = APIRouter(prefix="/release-applications", tags=["发布申请管理"])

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


def create_audit_log(
    db: Session,
    application_id: int,
    operator_id: int,
    action: str,
    from_status: Optional[Status] = None,
    to_status: Optional[Status] = None,
    remark: Optional[str] = None,
    fail_reason: Optional[str] = None,
    is_success: bool = True,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None
):
    log = AuditLog(
        application_id=application_id,
        operator_id=operator_id,
        action=action,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
        fail_reason=fail_reason,
        is_success=is_success,
        operated_at=datetime.utcnow(),
        ip_address=ip_address,
        user_agent=user_agent
    )
    db.add(log)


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


def check_required_attachments(db: Session, application: ReleaseApplication) -> tuple:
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


def build_queue_filter(query, current_user: User, db: Session):
    role = current_user.role
    if role == Role.PM_ASSISTANT:
        query = query.filter(
            or_(
                ReleaseApplication.project_manager == current_user.full_name,
                ReleaseApplication.status == Status.PENDING_CORRECTION
            )
        )
    elif role == Role.DEV_LEAD:
        query = query.filter(
            and_(
                ReleaseApplication.dev_lead_id == current_user.id,
                ReleaseApplication.status == Status.REVIEWING
            )
        )
    elif role == Role.DELIVERY_MGR:
        query = query.filter(
            ReleaseApplication.delivery_mgr_id == current_user.id
        )
    return query


def format_app_item(app: ReleaseApplication) -> dict:
    return {
        "id": app.id,
        "apply_no": app.apply_no,
        "project_code": app.project_code,
        "project_name": app.project_name,
        "contractor": app.contractor,
        "project_manager": app.project_manager,
        "status": app.status.value if app.status else None,
        "priority": app.priority.value if app.priority else None,
        "version_no": app.version_no,
        "plan_release_time": app.plan_release_time.strftime("%Y-%m-%d %H:%M:%S") if app.plan_release_time else None,
        "deadline": app.deadline.strftime("%Y-%m-%d %H:%M:%S") if app.deadline else None,
        "is_timeout": app.is_timeout,
        "current_handler_id": app.current_handler_id,
        "current_handler_name": app.current_handler.full_name if app.current_handler else None,
        "creator_id": app.creator_id,
        "creator_name": app.creator.full_name if app.creator else None,
        "import_version": app.import_version,
        "required_attachments": app.required_attachments,
        "apply_date": app.apply_date.strftime("%Y-%m-%d %H:%M:%S") if app.apply_date else None,
        "created_at": app.created_at.strftime("%Y-%m-%d %H:%M:%S") if app.created_at else None,
        "updated_at": app.updated_at.strftime("%Y-%m-%d %H:%M:%S") if app.updated_at else None,
        "attachments_count": len(app.attachments) if app.attachments else 0,
    }


def get_status_stats(db: Session) -> dict:
    stats = {}
    for s in [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED]:
        count = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.status == s
        ).scalar() or 0
        stats[s.value] = count
    return stats


def generate_apply_no(db: Session) -> str:
    while True:
        date_str = datetime.utcnow().strftime("%Y%m%d")
        rand_suffix = str(random.randint(0, 9999)).zfill(4)
        apply_no = f"RA{date_str}{rand_suffix}"
        existing = db.query(ReleaseApplication).filter(
            ReleaseApplication.apply_no == apply_no
        ).first()
        if not existing:
            return apply_no


def generate_project_code(db: Session) -> str:
    import string
    date_part = datetime.utcnow().strftime("%Y%m%d")
    while True:
        random_part = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
        pc = f"PC{date_part}{random_part}"
        if not db.query(ReleaseApplication).filter(ReleaseApplication.project_code == pc).first():
            return pc


@router.post("", status_code=201)
def create_application(
    data: ReleaseApplicationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    request: Request = None
):
    if current_user.role not in [Role.REGISTRAR, Role.PM_ASSISTANT]:
        return fail("只有发布登记员或PM助理可以新建申请", 403)
    apply_no = data.apply_no
    if not apply_no:
        apply_no = generate_apply_no(db)
    else:
        existing = db.query(ReleaseApplication).filter(
            ReleaseApplication.apply_no == apply_no
        ).first()
        if existing:
            return fail(f"申请单号 {apply_no} 已存在", 400)

    project_code = data.project_code
    if not project_code:
        project_code = generate_project_code(db)
    else:
        existing_pc = db.query(ReleaseApplication).filter(
            ReleaseApplication.project_code == project_code
        ).first()
        if existing_pc:
            return fail(f"项目编号 {project_code} 已存在", 400)

    target_status = data.status or Status.REVIEWING
    current_handler_id = None
    if target_status == Status.PENDING_CORRECTION:
        current_handler_id = current_user.id
    elif target_status == Status.REVIEWING:
        first_auditor = db.query(User).filter(User.role == Role.AUDITOR).first()
        if first_auditor:
            current_handler_id = first_auditor.id
    create_data = data.model_dump(exclude={"status", "apply_no", "project_code"})
    app = ReleaseApplication(
        **create_data,
        apply_no=apply_no,
        project_code=project_code,
        status=target_status,
        import_version=1,
        current_handler_id=current_handler_id,
        creator_id=current_user.id,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    db.add(app)
    db.flush()
    db.add(ProcessRecord(
        application_id=app.id,
        from_status=None,
        to_status=target_status,
        operator_id=current_user.id,
        remark=f"创建发布申请: {app.apply_no}",
        operated_at=datetime.utcnow()
    ))
    create_audit_log(
        db, app.id, current_user.id,
        action="发起",
        from_status=None,
        to_status=target_status,
        remark=f"创建发布申请: {app.apply_no}",
        ip_address=request.client.host if request else None,
        user_agent=request.headers.get("user-agent") if request else None
    )
    db.commit()
    db.refresh(app)
    return success(data=format_app_item(app))


@router.get("")
def list_applications(
    keyword: Optional[str] = None,
    status: Optional[Status] = None,
    status_filter: Optional[Status] = None,
    priority: Optional[Priority] = None,
    project_code: Optional[str] = None,
    project_manager: Optional[str] = None,
    dev_lead_id: Optional[int] = None,
    delivery_mgr_id: Optional[int] = None,
    apply_date_from: Optional[datetime] = None,
    apply_date_to: Optional[datetime] = None,
    is_timeout: Optional[bool] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(ReleaseApplication)
    query = build_queue_filter(query, current_user, db)
    if keyword:
        search_pattern = f"%{keyword}%"
        query = query.filter(
            or_(
                ReleaseApplication.apply_no.like(search_pattern),
                ReleaseApplication.project_code.like(search_pattern),
                ReleaseApplication.project_name.like(search_pattern)
            )
        )
    final_status = status or status_filter
    if final_status:
        query = query.filter(ReleaseApplication.status == final_status)
    if priority:
        query = query.filter(ReleaseApplication.priority == priority)
    if project_code:
        query = query.filter(ReleaseApplication.project_code == project_code)
    if project_manager:
        query = query.filter(ReleaseApplication.project_manager.like(f"%{project_manager}%"))
    if dev_lead_id:
        query = query.filter(ReleaseApplication.dev_lead_id == dev_lead_id)
    if delivery_mgr_id:
        query = query.filter(ReleaseApplication.delivery_mgr_id == delivery_mgr_id)
    if apply_date_from:
        query = query.filter(ReleaseApplication.apply_date >= apply_date_from)
    if apply_date_to:
        query = query.filter(ReleaseApplication.apply_date <= apply_date_to)
    if is_timeout is not None:
        query = query.filter(ReleaseApplication.is_timeout == is_timeout)
    total = query.count()
    items = (
        query.order_by(ReleaseApplication.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    response_items = [format_app_item(app) for app in items]
    stats = get_status_stats(db)
    return success(data={
        "items": response_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "stats": stats
    })


@router.get("/{application_id}")
def get_application(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role in [Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR]:
        base_q = db.query(ReleaseApplication).filter(
            ReleaseApplication.id == application_id
        )
        allowed = build_queue_filter(base_q, current_user, db).first()
        if not allowed:
            return fail("无权查看此申请", 403)
    return success(data=format_app_item(app))


@router.put("/{application_id}")
def update_application(
    application_id: int,
    data: ReleaseApplicationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    request: Request = None
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role not in [Role.REGISTRAR, Role.PM_ASSISTANT]:
        return fail("只有发布登记员或PM助理可以编辑申请", 403)
    if app.status == Status.COMPLETED:
        return fail("已办结的申请不能修改", 400)
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(app, field, value)
    app.import_version += 1
    app.updated_at = datetime.utcnow()
    create_audit_log(
        db, app.id, current_user.id,
        action="修改申请",
        remark=f"修改申请信息",
        ip_address=request.client.host if request else None,
        user_agent=request.headers.get("user-agent") if request else None
    )
    db.commit()
    db.refresh(app)
    return success(data=ReleaseApplicationResponse.model_validate(app).model_dump())


@router.delete("/{application_id}", status_code=200)
def delete_application(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    request: Request = None
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role not in [Role.REGISTRAR]:
        return fail("只有发布登记员可以删除申请", 403)
    if app.status != Status.PENDING_CORRECTION:
        return fail("只有待补正状态的申请可以删除", 400)
    create_audit_log(
        db, app.id, current_user.id,
        action="删除申请",
        from_status=app.status,
        remark=f"删除申请: {app.apply_no}",
        ip_address=request.client.host if request else None,
        user_agent=request.headers.get("user-agent") if request else None
    )
    db.delete(app)
    db.commit()
    return success(data=None, message="删除成功")


@router.post("/{application_id}/change-status")
def change_status(
    application_id: int,
    data: StatusChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    request: Request = None
):
    ip = request.client.host if request else None
    ua = request.headers.get("user-agent") if request else None
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    from_status = app.status
    to_status = data.to_status
    transition_rules = STATUS_TRANSITION_RULES.get(current_user.role, {})
    allowed_transitions = transition_rules.get(from_status, [])
    if to_status not in allowed_transitions:
        fail_reason = (
            f"角色[{current_user.role.value}]不允许从[{from_status.value}]"
            f"变更到[{to_status.value}]"
        )
        create_audit_log(
            db, app.id, current_user.id,
            action="状态变更",
            from_status=from_status,
            to_status=to_status,
            remark=data.remark,
            fail_reason=fail_reason,
            is_success=False,
            ip_address=ip,
            user_agent=ua
        )
        db.add(ProcessRecord(
            application_id=app.id,
            from_status=from_status,
            to_status=to_status,
            operator_id=current_user.id,
            remark=data.remark,
            fail_reason=fail_reason,
            operated_at=datetime.utcnow()
        ))
        db.commit()
        return fail(fail_reason, 400)
    if app.current_handler_id and app.current_handler_id != current_user.id:
        if current_user.role not in [Role.AUDITOR, Role.REVIEWER]:
            fail_reason = (
                f"当前处理人为ID[{app.current_handler_id}]，您无权操作"
            )
            create_audit_log(
                db, app.id, current_user.id,
                action="状态变更",
                from_status=from_status,
                to_status=to_status,
                remark=data.remark,
                fail_reason=fail_reason,
                is_success=False,
                ip_address=ip,
                user_agent=ua
            )
            db.add(ProcessRecord(
                application_id=app.id,
                from_status=from_status,
                to_status=to_status,
                operator_id=current_user.id,
                remark=data.remark,
                fail_reason=fail_reason,
                operated_at=datetime.utcnow()
            ))
            db.commit()
            return fail(fail_reason, 400)
    if to_status == Status.COMPLETED:
        ok, msg = check_required_attachments(db, app)
        if not ok:
            fail_reason = msg
            create_audit_log(
                db, app.id, current_user.id,
                action="状态变更",
                from_status=from_status,
                to_status=to_status,
                remark=data.remark,
                fail_reason=fail_reason,
                is_success=False,
                ip_address=ip,
                user_agent=ua
            )
            db.add(ProcessRecord(
                application_id=app.id,
                from_status=from_status,
                to_status=to_status,
                operator_id=current_user.id,
                remark=data.remark,
                fail_reason=fail_reason,
                operated_at=datetime.utcnow()
            ))
            db.commit()
            return fail(fail_reason, 400)
    request_import_version = data.import_version if data.import_version is not None else app.import_version
    if request_import_version != app.import_version:
        fail_reason = (
            f"版本号不匹配: 请求版本[{request_import_version}] != "
            f"数据库版本[{app.import_version}]，请刷新后重试"
        )
        create_audit_log(
            db, app.id, current_user.id,
            action="状态变更",
            from_status=from_status,
            to_status=to_status,
            remark=data.remark,
            fail_reason=fail_reason,
            is_success=False,
            ip_address=ip,
            user_agent=ua
        )
        db.add(ProcessRecord(
            application_id=app.id,
            from_status=from_status,
            to_status=to_status,
            operator_id=current_user.id,
            remark=data.remark,
            fail_reason=fail_reason,
            operated_at=datetime.utcnow()
        ))
        db.commit()
        return fail(fail_reason, 400)
    if check_duplicate_operation(db, app.id, current_user.id, to_status, 1):
        fail_reason = "检测到近1分钟内有重复操作，请稍后再试"
        create_audit_log(
            db, app.id, current_user.id,
            action="状态变更",
            from_status=from_status,
            to_status=to_status,
            remark=data.remark,
            fail_reason=fail_reason,
            is_success=False,
            ip_address=ip,
            user_agent=ua
        )
        db.add(ProcessRecord(
            application_id=app.id,
            from_status=from_status,
            to_status=to_status,
            operator_id=current_user.id,
            remark=data.remark,
            fail_reason=fail_reason,
            operated_at=datetime.utcnow()
        ))
        db.commit()
        return fail(fail_reason, 400)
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
        (from_status, to_status), "状态变更"
    )
    db.add(ProcessRecord(
        application_id=app.id,
        from_status=from_status,
        to_status=to_status,
        operator_id=current_user.id,
        remark=data.remark,
        operated_at=datetime.utcnow()
    ))
    create_audit_log(
        db, app.id, current_user.id,
        action=action_name,
        from_status=from_status,
        to_status=to_status,
        remark=data.remark,
        is_success=True,
        ip_address=ip,
        user_agent=ua
    )
    db.commit()
    db.refresh(app)
    return success(data=format_app_item(app))


@router.get("/{application_id}/process-records")
def get_process_records(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role in [Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR]:
        base_q = db.query(ReleaseApplication).filter(
            ReleaseApplication.id == application_id
        )
        allowed = build_queue_filter(base_q, current_user, db).first()
        if not allowed:
            return fail("无权查看此申请的处理记录", 403)
    records = db.query(ProcessRecord).filter(
        ProcessRecord.application_id == application_id
    ).order_by(ProcessRecord.operated_at.asc()).all()
    data = []
    for r in records:
        item = {
            "id": r.id,
            "application_id": r.application_id,
            "from_status": r.from_status.value if r.from_status else None,
            "to_status": r.to_status.value if r.to_status else None,
            "operator_id": r.operator_id,
            "operator_name": r.operator.full_name if r.operator else None,
            "remark": r.remark,
            "fail_reason": r.fail_reason,
            "operated_at": r.operated_at.strftime("%Y-%m-%d %H:%M:%S") if r.operated_at else None
        }
        data.append(item)
    return success(data=data)


@router.get("/{application_id}/audit-logs")
def get_audit_logs(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role in [Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR]:
        base_q = db.query(ReleaseApplication).filter(
            ReleaseApplication.id == application_id
        )
        allowed = build_queue_filter(base_q, current_user, db).first()
        if not allowed:
            return fail("无权查看此申请的审计日志", 403)
    logs = db.query(AuditLog).filter(
        AuditLog.application_id == application_id
    ).order_by(AuditLog.operated_at.desc()).all()
    data = []
    for l in logs:
        item = {
            "id": l.id,
            "application_id": l.application_id,
            "application_no": app.apply_no,
            "operator_id": l.operator_id,
            "operator_name": l.operator.full_name if l.operator else None,
            "action": l.action,
            "from_status": l.from_status.value if l.from_status else None,
            "to_status": l.to_status.value if l.to_status else None,
            "remark": l.remark,
            "fail_reason": l.fail_reason,
            "is_success": l.is_success,
            "operated_at": l.operated_at.strftime("%Y-%m-%d %H:%M:%S") if l.operated_at else None,
            "ip_address": l.ip_address
        }
        data.append(item)
    return success(data=data)


@router.get("/{application_id}/attachments")
def get_application_attachments(
    application_id: int,
    attachment_type: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role in [Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR]:
        base_q = db.query(ReleaseApplication).filter(
            ReleaseApplication.id == application_id
        )
        allowed = build_queue_filter(base_q, current_user, db).first()
        if not allowed:
            return fail("无权查看此申请的附件", 403)
    query = db.query(Attachment).filter(
        Attachment.application_id == application_id
    )
    if attachment_type:
        query = query.filter(Attachment.attachment_type == attachment_type)
    attachments = query.order_by(Attachment.uploaded_at.desc()).all()
    data = []
    for a in attachments:
        item = {
            "id": a.id,
            "application_id": a.application_id,
            "attachment_type": a.attachment_type,
            "file_name": a.file_name,
            "file_path": a.file_path,
            "file_size": a.file_size,
            "file_url": f"/uploads/{a.file_path}",
            "uploaded_by": a.uploaded_by,
            "uploaded_by_name": a.uploader.full_name if a.uploader else None,
            "uploaded_at": a.uploaded_at.strftime("%Y-%m-%d %H:%M:%S") if a.uploaded_at else None
        }
        data.append(item)
    return success(data=data)


@router.get("/statistics")
def statistics_dashboard_alias(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    total = db.query(func.count(ReleaseApplication.id)).scalar() or 0
    pending_correction = db.query(func.count(ReleaseApplication.id)).filter(
        ReleaseApplication.status == Status.PENDING_CORRECTION
    ).scalar() or 0
    reviewing = db.query(func.count(ReleaseApplication.id)).filter(
        ReleaseApplication.status == Status.REVIEWING
    ).scalar() or 0
    completed = db.query(func.count(ReleaseApplication.id)).filter(
        ReleaseApplication.status == Status.COMPLETED
    ).scalar() or 0
    now = datetime.utcnow()
    overdue = db.query(func.count(ReleaseApplication.id)).filter(
        and_(
            ReleaseApplication.deadline.isnot(None),
            ReleaseApplication.deadline < now,
            ReleaseApplication.status != Status.COMPLETED
        )
    ).scalar() or 0
    
    pending_mine = 0
    if current_user.role in [Role.AUDITOR, Role.REVIEWER]:
        pending_mine = db.query(func.count(ReleaseApplication.id)).filter(
            and_(
                ReleaseApplication.current_handler_id == current_user.id,
                ReleaseApplication.status == Status.REVIEWING
            )
        ).scalar() or 0
    elif current_user.role == Role.REGISTRAR:
        pending_mine = db.query(func.count(ReleaseApplication.id)).filter(
            and_(
                ReleaseApplication.creator_id == current_user.id,
                ReleaseApplication.status == Status.PENDING_CORRECTION
            )
        ).scalar() or 0
    
    status_distribution = []
    for s in [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED]:
        count = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.status == s
        ).scalar() or 0
        status_distribution.append({
            "status": s.value,
            "count": count
        })
    
    def get_queue(filter_cond, limit=5):
        items = db.query(ReleaseApplication).filter(filter_cond).order_by(
            ReleaseApplication.updated_at.desc()
        ).limit(limit).all()
        result = []
        for app in items:
            result.append({
                "id": app.id,
                "apply_no": app.apply_no,
                "project_name": app.project_name,
                "status": app.status.value,
                "priority": app.priority.value if app.priority else None,
                "deadline": app.deadline.strftime("%Y-%m-%d %H:%M:%S") if app.deadline else None,
                "current_handler_name": app.current_handler.full_name if app.current_handler else None
            })
        return result
    
    pm_assistant_queue = get_queue(ReleaseApplication.status == Status.PENDING_CORRECTION)
    dev_lead_queue = get_queue(
        and_(
            ReleaseApplication.dev_lead_id == current_user.id,
            ReleaseApplication.status == Status.REVIEWING
        )
    )
    delivery_mgr_queue = get_queue(
        ReleaseApplication.delivery_mgr_id == current_user.id
    )
    
    return success(data={
        "pendingMine": pending_mine,
        "pendingCorrection": pending_correction,
        "reviewing": reviewing,
        "completed": completed,
        "overdue": overdue,
        "statusDistribution": status_distribution,
        "pmAssistantQueue": pm_assistant_queue,
        "devLeadQueue": dev_lead_queue,
        "deliveryMgrQueue": delivery_mgr_queue
    })


class ApplyNosRequest(BaseModel):
    apply_nos: List[str]


@router.post("/by-apply-nos")
def get_applications_by_apply_nos(
    data: ApplyNosRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    apply_nos = data.apply_nos or []
    if not apply_nos:
        return success(data={"items": [], "not_found_nos": []})
    query = db.query(ReleaseApplication).filter(
        ReleaseApplication.apply_no.in_(apply_nos)
    )
    query = build_queue_filter(query, current_user, db)
    items = query.all()
    found_nos = {app.apply_no for app in items}
    not_found_nos = [no for no in apply_nos if no not in found_nos]
    response_items = [format_app_item(app) for app in items]
    return success(data={
        "items": response_items,
        "not_found_nos": not_found_nos
    })



