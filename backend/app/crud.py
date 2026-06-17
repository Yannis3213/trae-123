import uuid
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional, Tuple

from .models import TestDriveApplication, Evidence, ProcessRecord, AuditNote, ExceptionReason, User
from .schemas import (
    TestDriveApplicationCreate, TestDriveApplicationUpdate, TestDriveApplicationRectify,
    StatusUpdateRequest, BatchProcessRequest, BatchResult, BatchFailure,
    ExceptionReasonCode, ApplicationStatus, ProcessRecordCreate, AuditNoteCreate,
    EvidenceCreate, QueueStats, MonthlyBoardItem, WarningLevel
)
from .exceptions import (
    ApplicationNotFoundException, MissingEvidenceException, UnauthorizedException,
    OldVersionException, StatusConflictException
)
from .auth import check_permission


def _to_evidence_schema(e: Evidence):
    return {
        "id": e.id,
        "applicationId": e.application_id,
        "type": e.type,
        "name": e.name,
        "url": e.url,
        "uploadedAt": e.uploaded_at,
    }


def _to_record_schema(r: ProcessRecord):
    return {
        "id": r.id,
        "applicationId": r.application_id,
        "operator": r.operator,
        "operatorRole": r.operator_role,
        "action": r.action,
        "fromStatus": r.from_status,
        "toStatus": r.to_status,
        "remark": r.remark,
        "createdAt": r.created_at,
    }


def _to_note_schema(n: AuditNote):
    return {
        "id": n.id,
        "applicationId": n.application_id,
        "author": n.author,
        "content": n.content,
        "createdAt": n.created_at,
    }


def _to_exception_schema(ex: ExceptionReason):
    return {
        "id": ex.id,
        "applicationId": ex.application_id,
        "reasonCode": ex.reason_code,
        "reasonDetail": ex.reason_detail,
        "reportedBy": ex.reported_by,
        "createdAt": ex.created_at,
    }


def _to_application_schema(app: TestDriveApplication):
    return {
        "id": app.id,
        "customerName": app.customer_name,
        "phone": app.phone,
        "idCard": app.id_card,
        "carModel": app.car_model,
        "testDriveDate": app.test_drive_date,
        "testDriveTime": app.test_drive_time,
        "status": app.status,
        "createdBy": app.created_by,
        "createdAt": app.created_at,
        "updatedAt": app.updated_at,
        "version": app.version,
        "exceptionReason": app.exception_reason,
        "rectificationNote": app.rectification_note,
        "evidences": [_to_evidence_schema(e) for e in app.evidences],
        "processRecords": [_to_record_schema(r) for r in app.process_records],
        "auditNotes": [_to_note_schema(n) for n in app.audit_notes],
        "exceptionReasons": [_to_exception_schema(ex) for ex in app.exception_reasons],
    }


def get_applications(db: Session, queue: Optional[str] = None, status: Optional[str] = None):
    query = db.query(TestDriveApplication)
    
    if queue == "advisor":
        query = query.filter(TestDriveApplication.status == "pending_review")
    elif queue == "technician":
        query = query.filter(TestDriveApplication.status == "pending_review")
    elif queue == "manager":
        query = query.filter(TestDriveApplication.status.in_(["review_passed", "synced"]))
    
    if status:
        query = query.filter(TestDriveApplication.status == status)
    
    apps = query.order_by(TestDriveApplication.created_at.desc()).all()
    return [_to_application_schema(a) for a in apps]


def get_application(db: Session, app_id: str):
    app = db.query(TestDriveApplication).filter(TestDriveApplication.id == app_id).first()
    if not app:
        raise ApplicationNotFoundException(app_id)
    return _to_application_schema(app)


def create_application(db: Session, data: TestDriveApplicationCreate, user_id: str, user_name: str):
    app_id = f"app{uuid.uuid4().hex[:8]}"
    app = TestDriveApplication(
        id=app_id,
        customer_name=data.customerName,
        phone=data.phone,
        id_card=data.idCard,
        car_model=data.carModel,
        test_drive_date=data.testDriveDate,
        test_drive_time=data.testDriveTime,
        status="pending_review",
        created_by=user_id,
    )
    db.add(app)
    
    if data.evidences:
        for ev in data.evidences:
            e = Evidence(
                id=f"e{uuid.uuid4().hex[:8]}",
                application_id=app_id,
                type=ev.type,
                name=ev.name,
                url=ev.url,
            )
            db.add(e)
    
    record = ProcessRecord(
        id=f"r{uuid.uuid4().hex[:8]}",
        application_id=app_id,
        operator=user_name,
        operator_role="advisor",
        action="创建申请",
        to_status="pending_review",
        remark="新建试驾申请",
    )
    db.add(record)
    db.commit()
    db.refresh(app)
    return _to_application_schema(app)


def _validate_status_transition(current: str, target: str) -> bool:
    transitions = {
        "pending_review": ["review_passed"],
        "review_passed": ["synced", "pending_review"],
        "synced": [],
    }
    return target in transitions.get(current, [])


def _check_evidence_complete(app: TestDriveApplication) -> Tuple[bool, str]:
    has_id = any(e.type == "id_card" for e in app.evidences)
    has_license = any(e.type == "driving_license" for e in app.evidences)
    has_signature = any(e.type == "signature" for e in app.evidences)
    
    if not has_id:
        return False, "缺少身份证扫描件"
    if not has_license:
        return False, "缺少驾驶证扫描件"
    return True, ""


def _check_risk_signature(app: TestDriveApplication) -> Tuple[bool, str]:
    has_signature = any(e.type == "signature" for e in app.evidences)
    if not has_signature:
        return False, "缺少风险告知书客户签字"
    return True, ""


def _add_exception_reason(db: Session, app_id: str, reason_code: str, reason_detail: str, reported_by: str):
    ex = ExceptionReason(
        id=f"ex{uuid.uuid4().hex[:8]}",
        application_id=app_id,
        reason_code=reason_code,
        reason_detail=reason_detail,
        reported_by=reported_by,
    )
    db.add(ex)


def update_application_status(
    db: Session, app_id: str, data: StatusUpdateRequest, user_role: str, user_name: str
):
    app = db.query(TestDriveApplication).filter(TestDriveApplication.id == app_id).first()
    if not app:
        raise ApplicationNotFoundException(app_id)
    
    if app.version != data.currentVersion:
        raise OldVersionException(app_id)
    
    if not check_permission(user_role, app.status):
        raise UnauthorizedException(app_id)
    
    if not _validate_status_transition(app.status, data.status):
        raise StatusConflictException(app_id, app.status, data.status)
    
    if data.status == "review_passed":
        ok, msg = _check_evidence_complete(app)
        if not ok:
            raise MissingEvidenceException(app_id, msg)
    
    if data.status == "synced":
        ok, msg = _check_risk_signature(app)
        if not ok:
            _add_exception_reason(db, app_id, "missing_evidence", msg, user_name)
            app.exception_reason = f"missing_evidence:{msg}"
            app.version += 1
            app.updated_at = datetime.now().isoformat()
            record = ProcessRecord(
                id=f"r{uuid.uuid4().hex[:8]}",
                application_id=app_id,
                operator=user_name,
                operator_role=user_role,
                action="风险告知复核驳回",
                from_status=app.status,
                to_status=app.status,
                remark=f"缺少风险告知签字：{msg}",
            )
            db.add(record)
            db.commit()
            db.refresh(app)
            raise MissingEvidenceException(app_id, msg)
    
    action_map = {
        "review_passed": "确认客户信息通过",
        "synced": "风险告知复核通过",
        "pending_review": "返回重审",
    }
    
    old_status = app.status
    app.status = data.status
    app.version += 1
    app.updated_at = datetime.now().isoformat()
    if data.status != "pending_review":
        app.exception_reason = None
    
    record = ProcessRecord(
        id=f"r{uuid.uuid4().hex[:8]}",
        application_id=app_id,
        operator=user_name,
        operator_role=user_role,
        action=action_map.get(data.status, "状态更新"),
        from_status=old_status,
        to_status=data.status,
        remark=data.remark,
    )
    db.add(record)
    db.commit()
    db.refresh(app)
    return _to_application_schema(app)


def rectify_application(
    db: Session, app_id: str, data: TestDriveApplicationRectify, user_role: str, user_name: str
):
    app = db.query(TestDriveApplication).filter(TestDriveApplication.id == app_id).first()
    if not app:
        raise ApplicationNotFoundException(app_id)
    
    app.rectification_note = data.rectificationNote
    app.exception_reason = None
    app.version += 1
    app.updated_at = datetime.now().isoformat()
    
    if data.evidences:
        for ev in data.evidences:
            e = Evidence(
                id=f"e{uuid.uuid4().hex[:8]}",
                application_id=app_id,
                type=ev.type,
                name=ev.name,
                url=ev.url,
            )
            db.add(e)
    
    record = ProcessRecord(
        id=f"r{uuid.uuid4().hex[:8]}",
        application_id=app_id,
        operator=user_name,
        operator_role=user_role,
        action="补正资料",
        remark=data.rectificationNote,
    )
    db.add(record)
    
    existing_ex = db.query(ExceptionReason).filter(
        ExceptionReason.application_id == app_id,
        ExceptionReason.reason_code == "missing_evidence"
    ).first()
    if existing_ex:
        db.delete(existing_ex)
    
    db.commit()
    db.refresh(app)
    return _to_application_schema(app)


def batch_process(
    db: Session, data: BatchProcessRequest, user_role: str, user_name: str
) -> BatchResult:
    success: List[str] = []
    failed: List[BatchFailure] = []
    
    for item in data.items:
        try:
            app = db.query(TestDriveApplication).filter(TestDriveApplication.id == item.id).first()
            if not app:
                failed.append(BatchFailure(
                    id=item.id,
                    reason=ExceptionReasonCode.STATUS_CONFLICT,
                    message=f"{item.id}: 申请不存在"
                ))
                continue
            
            if app.version != item.currentVersion:
                failed.append(BatchFailure(
                    id=item.id,
                    reason=ExceptionReasonCode.OLD_VERSION,
                    message=f"{item.id}: 数据版本已过期，请刷新后重试"
                ))
                continue
            
            if not check_permission(user_role, app.status):
                failed.append(BatchFailure(
                    id=item.id,
                    reason=ExceptionReasonCode.UNAUTHORIZED,
                    message=f"{item.id}: 无权限执行此操作"
                ))
                continue
            
            if not _validate_status_transition(app.status, data.targetStatus):
                failed.append(BatchFailure(
                    id=item.id,
                    reason=ExceptionReasonCode.STATUS_CONFLICT,
                    message=f"{item.id}: 当前状态 {app.status} 无法流转到 {data.targetStatus}"
                ))
                continue
            
            if data.targetStatus == "review_passed":
                ok, msg = _check_evidence_complete(app)
                if not ok:
                    failed.append(BatchFailure(
                        id=item.id,
                        reason=ExceptionReasonCode.MISSING_EVIDENCE,
                        message=f"{item.id}: {msg}"
                    ))
                    continue
            
            if data.targetStatus == "synced":
                ok, msg = _check_risk_signature(app)
                if not ok:
                    _add_exception_reason(db, item.id, "missing_evidence", msg, user_name)
                    app.exception_reason = f"missing_evidence:{msg}"
                    app.version += 1
                    app.updated_at = datetime.now().isoformat()
                    record = ProcessRecord(
                        id=f"r{uuid.uuid4().hex[:8]}",
                        application_id=item.id,
                        operator=user_name,
                        operator_role=user_role,
                        action="批量风险告知复核驳回",
                        from_status=app.status,
                        to_status=app.status,
                        remark=f"缺少风险告知签字：{msg}",
                    )
                    db.add(record)
                    failed.append(BatchFailure(
                        id=item.id,
                        reason=ExceptionReasonCode.MISSING_EVIDENCE,
                        message=f"{item.id}: {msg}"
                    ))
                    continue
            
            action_map = {
                "review_passed": "批量确认通过",
                "synced": "批量复核通过",
            }
            
            old_status = app.status
            app.status = data.targetStatus
            app.version += 1
            app.updated_at = datetime.now().isoformat()
            app.exception_reason = None
            
            record = ProcessRecord(
                id=f"r{uuid.uuid4().hex[:8]}",
                application_id=item.id,
                operator=user_name,
                operator_role=user_role,
                action=action_map.get(data.targetStatus, "批量状态更新"),
                from_status=old_status,
                to_status=data.targetStatus,
                remark=data.remark,
            )
            db.add(record)
            success.append(item.id)
            
        except Exception as e:
            failed.append(BatchFailure(
                id=item.id,
                reason=ExceptionReasonCode.STATUS_CONFLICT,
                message=f"{item.id}: {str(e)}"
            ))
    
    db.commit()
    return BatchResult(success=success, failed=failed)


def get_process_records(db: Session, app_id: str):
    app = db.query(TestDriveApplication).filter(TestDriveApplication.id == app_id).first()
    if not app:
        raise ApplicationNotFoundException(app_id)
    records = db.query(ProcessRecord).filter(ProcessRecord.application_id == app_id).order_by(ProcessRecord.created_at.asc()).all()
    return [_to_record_schema(r) for r in records]


def add_audit_note(db: Session, app_id: str, data: AuditNoteCreate):
    app = db.query(TestDriveApplication).filter(TestDriveApplication.id == app_id).first()
    if not app:
        raise ApplicationNotFoundException(app_id)
    
    note = AuditNote(
        id=f"n{uuid.uuid4().hex[:8]}",
        application_id=app_id,
        author=data.author,
        content=data.content,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return _to_note_schema(note)


def get_queue_stats(db: Session) -> QueueStats:
    advisor_count = db.query(TestDriveApplication).filter(
        TestDriveApplication.status == "pending_review"
    ).count()
    
    technician_count = db.query(TestDriveApplication).filter(
        TestDriveApplication.status == "pending_review"
    ).count()
    
    manager_count = db.query(TestDriveApplication).filter(
        TestDriveApplication.status.in_(["review_passed"])
    ).count()
    
    return QueueStats(
        advisor=advisor_count,
        technician=technician_count,
        manager=manager_count,
    )


def get_monthly_board(db: Session) -> List[MonthlyBoardItem]:
    apps = db.query(TestDriveApplication).order_by(TestDriveApplication.test_drive_date.asc()).all()
    result: List[MonthlyBoardItem] = []
    
    role_map = {
        "pending_review": "李维修技师",
        "review_passed": "王售后经理",
        "synced": "已完成",
    }
    
    warning_map = {
        "pending_review": WarningLevel.WARNING,
        "review_passed": WarningLevel.DANGER,
        "synced": WarningLevel.NORMAL,
    }
    
    today = datetime.now().date()
    
    for app in apps:
        test_date = datetime.strptime(app.test_drive_date, "%Y-%m-%d").date()
        days_diff = (test_date - today).days
        
        warning = warning_map.get(app.status, WarningLevel.NORMAL)
        if days_diff <= 1 and app.status != "synced":
            warning = WarningLevel.DANGER
        elif days_diff <= 3 and app.status != "synced":
            warning = WarningLevel.WARNING
        
        deadline = (test_date - timedelta(days=1)).strftime("%Y-%m-%d")
        
        result.append(MonthlyBoardItem(
            applicationId=app.id,
            customerName=app.customer_name,
            carModel=app.car_model,
            status=app.status,
            responsiblePerson=role_map.get(app.status, "张服务顾问"),
            deadline=deadline,
            warningLevel=warning,
        ))
    
    return result
