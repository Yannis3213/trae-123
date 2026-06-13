from datetime import datetime, timedelta
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from app.models import User, MedicalRecord, Attachment, ProcessLog, AuditLog, ExceptionRecord
from app.schemas import (
    MedicalRecordCreate,
    MedicalRecordUpdate,
    QCReviewRequest,
    RectificationNoticeRequest,
    RectificationSubmitRequest,
    ReviewRequest,
    BatchOperationResult,
    StatisticsResponse,
)
from app.core.config import RECORD_STATUS, WARN_LEVELS, ROLES


def get_warn_level(record: MedicalRecord) -> str:
    now = datetime.utcnow()
    deadline = None

    if record.status in ["PENDING_QC", "QC_REJECTED"] and record.qc_deadline:
        deadline = record.qc_deadline
    elif record.status in ["PENDING_RECTIFICATION", "RECTIFICATION_REJECTED", "RECTIFICATION_SUBMITTED"] and record.rectification_deadline:
        deadline = record.rectification_deadline

    if not deadline:
        return WARN_LEVELS["NORMAL"]

    days_left = (deadline - now).days
    if now > deadline:
        return WARN_LEVELS["OVERDUE"]
    elif days_left <= 3:
        return WARN_LEVELS["WARNING"]
    return WARN_LEVELS["NORMAL"]


def add_audit_log(
    db: Session,
    record_id: int,
    operation: str,
    operator: str,
    operator_role: str,
    before_status: Optional[str] = None,
    after_status: Optional[str] = None,
    before_version: Optional[int] = None,
    after_version: Optional[int] = None,
    fail_reason: Optional[str] = None,
    ip_address: Optional[str] = None,
):
    log = AuditLog(
        record_id=record_id,
        operation=operation,
        operator=operator,
        operator_role=operator_role,
        before_status=before_status,
        after_status=after_status,
        before_version=before_version,
        after_version=after_version,
        fail_reason=fail_reason,
        ip_address=ip_address,
    )
    db.add(log)
    db.flush()


def add_process_log(
    db: Session,
    record_id: int,
    action: str,
    operator: str,
    operator_role: str,
    from_status: Optional[str] = None,
    to_status: Optional[str] = None,
    remark: Optional[str] = None,
):
    log = ProcessLog(
        record_id=record_id,
        action=action,
        operator=operator,
        operator_role=operator_role,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
    )
    db.add(log)
    db.flush()


def add_exception(
    db: Session,
    record_id: int,
    exception_type: str,
    description: str,
    responsible_person: Optional[str] = None,
):
    exc = ExceptionRecord(
        record_id=record_id,
        exception_type=exception_type,
        description=description,
        responsible_person=responsible_person,
    )
    db.add(exc)
    db.flush()


def get_user_by_username(db: Session, username: str) -> Optional[User]:
    return db.query(User).filter(User.username == username).first()


def list_users(db: Session) -> List[User]:
    return db.query(User).all()
