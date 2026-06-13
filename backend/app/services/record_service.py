from datetime import datetime, timedelta
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.models import MedicalRecord, User
from app.schemas import (
    MedicalRecordCreate,
    MedicalRecordUpdate,
    StatisticsResponse,
)
from app.services.auth_service import (
    get_warn_level,
    add_audit_log,
    add_process_log,
    add_exception,
)
from app.core.config import RECORD_STATUS, WARN_LEVELS, ROLES


def can_access_record(user: User, record: MedicalRecord) -> bool:
    if user.role == "MEDICAL_DIRECTOR":
        return True
    if user.role == "QC_DOCTOR":
        return True
    if user.role == "DEPT_SECRETARY":
        return record.department == user.department
    return False


def create_record(db: Session, data: MedicalRecordCreate, user: User) -> MedicalRecord:
    if user.role != "DEPT_SECRETARY":
        raise PermissionError("只有科室秘书可以创建病历整改单")

    existing = db.query(MedicalRecord).filter(MedicalRecord.record_no == data.record_no).first()
    if existing:
        raise ValueError(f"病历号 {data.record_no} 已存在")

    record = MedicalRecord(
        **data.model_dump(),
        status="DRAFT",
        current_handler=user.name,
        version=1,
        created_by=user.name,
    )
    db.add(record)
    db.flush()

    add_process_log(db, record.id, "创建", user.name, user.role, None, "DRAFT", "科室秘书创建病历整改单")
    add_audit_log(db, record.id, "创建", user.name, user.role, None, "DRAFT", None, 1)

    return record


def update_record(db: Session, record_id: int, data: MedicalRecordUpdate, user: User) -> MedicalRecord:
    if user.role != "DEPT_SECRETARY":
        raise PermissionError("只有科室秘书可以编辑病历整改单")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if not can_access_record(user, record):
        raise PermissionError("无权操作该病历整改单")

    if record.status != "DRAFT" and record.status != "QC_REJECTED" and record.status != "RECTIFICATION_REJECTED":
        raise ValueError("只有草稿或退回状态的病历可以编辑")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(record, key, value)

    record.updated_at = datetime.utcnow()
    db.flush()

    add_process_log(db, record.id, "编辑", user.name, user.role, record.status, record.status, "编辑病历信息")
    add_audit_log(db, record.id, "编辑", user.name, user.role, record.status, record.status, record.version, record.version)

    return record


def get_record(db: Session, record_id: int, user: User) -> MedicalRecord:
    record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if not can_access_record(user, record):
        raise PermissionError("无权查看该病历整改单")

    return record


def list_records(
    db: Session,
    user: User,
    status: Optional[str] = None,
    department: Optional[str] = None,
    warn_level: Optional[str] = None,
    keyword: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    group_by: Optional[str] = None,
) -> Tuple[List[MedicalRecord], int, dict]:
    query = db.query(MedicalRecord)

    if user.role == "DEPT_SECRETARY":
        query = query.filter(MedicalRecord.department == user.department)

    if status:
        query = query.filter(MedicalRecord.status == status)

    if department:
        query = query.filter(MedicalRecord.department == department)

    if keyword:
        query = query.filter(
            or_(
                MedicalRecord.record_no.like(f"%{keyword}%"),
                MedicalRecord.patient_name.like(f"%{keyword}%"),
            )
        )

    total = query.count()

    records = query.order_by(MedicalRecord.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()

    groups = {}
    if group_by == "submit_status":
        pending_submit = db.query(MedicalRecord).filter(MedicalRecord.status.in_(["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"]))
        if user.role == "DEPT_SECRETARY":
            pending_submit = pending_submit.filter(MedicalRecord.department == user.department)
        groups["pending_submit"] = pending_submit.count()

        rejected = db.query(MedicalRecord).filter(MedicalRecord.status.in_(["QC_REJECTED", "RECTIFICATION_REJECTED"]))
        if user.role == "DEPT_SECRETARY":
            rejected = rejected.filter(MedicalRecord.department == user.department)
        groups["rejected"] = rejected.count()

        resubmitted = db.query(MedicalRecord).filter(MedicalRecord.reject_count > 0)
        if user.role == "DEPT_SECRETARY":
            resubmitted = resubmitted.filter(MedicalRecord.department == user.department)
        groups["resubmitted"] = resubmitted.count()

    return records, total, groups


def get_statistics(db: Session, user: User) -> StatisticsResponse:
    query = db.query(MedicalRecord)
    if user.role == "DEPT_SECRETARY":
        query = query.filter(MedicalRecord.department == user.department)

    all_records = query.all()

    total = len(all_records)

    pending_submit = sum(1 for r in all_records if r.status in ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"])
    rejected = sum(1 for r in all_records if r.status in ["QC_REJECTED", "RECTIFICATION_REJECTED"])
    resubmitted = sum(1 for r in all_records if r.reject_count > 0)

    pending_qc = sum(1 for r in all_records if r.status == "PENDING_QC")
    pending_rectification = sum(1 for r in all_records if r.status == "PENDING_RECTIFICATION")
    pending_review = sum(1 for r in all_records if r.status == "RECTIFICATION_SUBMITTED")
    filed = sum(1 for r in all_records if r.status == "FILED")

    overdue = sum(1 for r in all_records if get_warn_level(r) == WARN_LEVELS["OVERDUE"])
    warning = sum(1 for r in all_records if get_warn_level(r) == WARN_LEVELS["WARNING"])
    normal = sum(1 for r in all_records if get_warn_level(r) == WARN_LEVELS["NORMAL"])

    return StatisticsResponse(
        total=total,
        pending_submit=pending_submit,
        rejected=rejected,
        resubmitted=resubmitted,
        pending_qc=pending_qc,
        pending_rectification=pending_rectification,
        pending_review=pending_review,
        filed=filed,
        overdue=overdue,
        warning=warning,
        normal=normal,
    )
