from datetime import datetime
from typing import List
from sqlalchemy.orm import Session
from app.models import MedicalRecord, User
from app.schemas import (
    QCReviewRequest,
    RectificationNoticeRequest,
    RectificationSubmitRequest,
    ReviewRequest,
    BatchOperationResult,
)
from app.services.auth_service import (
    get_warn_level,
    add_audit_log,
    add_process_log,
    add_exception,
)
from app.services.record_service import can_access_record
from app.core.config import RECORD_STATUS


def submit_for_qc(db: Session, record_id: int, user: User, version: int) -> MedicalRecord:
    if user.role != "DEPT_SECRETARY":
        raise PermissionError("只有科室秘书可以提交质控")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if not can_access_record(user, record):
        raise PermissionError("无权操作该病历整改单")

    if record.version != version:
        raise ValueError(f"版本冲突：当前版本为 {record.version}，您提交的版本为 {version}，请刷新后重试")

    if record.status not in ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"]:
        raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持提交质控")

    required_fields = ["patient_name", "department", "admitting_diagnosis"]
    missing = [f for f in required_fields if not getattr(record, f)]
    if missing:
        raise ValueError(f"缺少必填信息：{', '.join(missing)}，请补充后再提交")

    attachments_count = len(record.attachments)
    if attachments_count == 0 and record.status in ["RECTIFICATION_REJECTED"]:
        raise ValueError("整改退回后重新提交需上传整改证明材料")

    old_status = record.status
    record.status = "PENDING_QC"
    record.current_handler = None
    record.version += 1
    record.updated_at = datetime.utcnow()
    db.flush()

    action = "提交质控" if old_status == "DRAFT" else "重新提交质控"
    add_process_log(db, record.id, action, user.name, user.role, old_status, "PENDING_QC", "提交至质控医生审核")
    add_audit_log(db, record.id, "提交质控", user.name, user.role, old_status, "PENDING_QC", version, record.version)

    return record


def qc_review(db: Session, data: QCReviewRequest, user: User) -> MedicalRecord:
    if user.role != "QC_DOCTOR":
        raise PermissionError("只有质控医生可以进行质控审核")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == data.record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if record.version != data.version:
        raise ValueError(f"版本冲突：当前版本为 {record.version}，您提交的版本为 {data.version}，请刷新后重试")

    if record.status != "PENDING_QC":
        raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持质控审核")

    old_status = record.status
    old_version = record.version

    if data.passed:
        if not data.opinion or len(data.opinion.strip()) < 5:
            raise ValueError("质控通过意见不能为空且至少5个字符")

        record.status = "QC_PASSED"
        record.qc_opinion = data.opinion
        record.qc_doctor = user.name
        record.qc_time = datetime.utcnow()
        record.current_handler = None
        record.version += 1

        add_process_log(db, record.id, "质控通过", user.name, user.role, old_status, "QC_PASSED", data.opinion)
        add_audit_log(db, record.id, "质控审核", user.name, user.role, old_status, "QC_PASSED", old_version, record.version)
    else:
        if not data.opinion or len(data.opinion.strip()) < 5:
            raise ValueError("质控退回原因不能为空且至少5个字符")

        record.status = "QC_REJECTED"
        record.qc_opinion = data.opinion
        record.qc_doctor = user.name
        record.qc_time = datetime.utcnow()
        record.last_reject_reason = data.opinion
        record.reject_count += 1
        record.current_handler = None
        record.version += 1

        add_exception(db, record.id, "质控退回", data.opinion, record.created_by)
        add_process_log(db, record.id, "质控退回", user.name, user.role, old_status, "QC_REJECTED", data.opinion)
        add_audit_log(db, record.id, "质控审核", user.name, user.role, old_status, "QC_REJECTED", old_version, record.version)

    record.updated_at = datetime.utcnow()
    db.flush()

    return record


def issue_rectification_notice(db: Session, data: RectificationNoticeRequest, user: User) -> MedicalRecord:
    if user.role != "QC_DOCTOR":
        raise PermissionError("只有质控医生可以下发整改通知")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == data.record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if record.version != data.version:
        raise ValueError(f"版本冲突：当前版本为 {record.version}，您提交的版本为 {data.version}，请刷新后重试")

    if record.status != "QC_PASSED":
        raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持下发整改通知")

    if not data.notice or len(data.notice.strip()) < 10:
        raise ValueError("整改通知内容不能为空且至少10个字符")

    if not data.deadline:
        raise ValueError("整改期限不能为空")

    if data.deadline <= datetime.utcnow():
        raise ValueError("整改期限必须大于当前时间")

    old_status = record.status
    old_version = record.version

    record.status = "PENDING_RECTIFICATION"
    record.rectification_notice = data.notice
    record.notice_time = datetime.utcnow()
    record.rectification_deadline = data.deadline
    record.current_handler = None
    record.version += 1
    record.updated_at = datetime.utcnow()
    db.flush()

    add_process_log(db, record.id, "下发整改通知", user.name, user.role, old_status, "PENDING_RECTIFICATION", data.notice)
    add_audit_log(db, record.id, "下发整改通知", user.name, user.role, old_status, "PENDING_RECTIFICATION", old_version, record.version)

    return record


def submit_rectification(db: Session, data: RectificationSubmitRequest, user: User) -> MedicalRecord:
    if user.role != "DEPT_SECRETARY":
        raise PermissionError("只有科室秘书可以提交整改")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == data.record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if not can_access_record(user, record):
        raise PermissionError("无权操作该病历整改单")

    if record.version != data.version:
        raise ValueError(f"版本冲突：当前版本为 {record.version}，您提交的版本为 {data.version}，请刷新后重试")

    if record.status not in ["PENDING_RECTIFICATION", "RECTIFICATION_REJECTED"]:
        raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持提交整改")

    if not data.content or len(data.content.strip()) < 10:
        raise ValueError("整改内容不能为空且至少10个字符")

    has_attachments = any(a.category == "整改材料" for a in record.attachments)
    if not has_attachments and record.status == "RECTIFICATION_REJECTED":
        raise ValueError("整改退回后重新提交需上传整改证明材料")

    old_status = record.status
    old_version = record.version

    warn_level = get_warn_level(record)
    is_overdue = warn_level == "逾期"

    record.status = "RECTIFICATION_SUBMITTED"
    record.rectification_content = data.content
    record.rectification_submit_time = datetime.utcnow()
    record.rectification_department = user.department
    record.current_handler = None
    record.version += 1
    record.updated_at = datetime.utcnow()
    db.flush()

    remark = "提交整改待复核"
    if is_overdue:
        remark += "（逾期提交）"
        add_exception(db, record.id, "逾期提交", f"整改于 {record.rectification_deadline} 到期，于 {datetime.utcnow()} 提交", record.created_by)

    add_process_log(db, record.id, "提交整改", user.name, user.role, old_status, "RECTIFICATION_SUBMITTED", remark)
    add_audit_log(db, record.id, "提交整改", user.name, user.role, old_status, "RECTIFICATION_SUBMITTED", old_version, record.version)

    return record


def review_rectification(db: Session, data: ReviewRequest, user: User) -> MedicalRecord:
    if user.role != "MEDICAL_DIRECTOR":
        raise PermissionError("只有医务部主任可以复核归档")

    record = db.query(MedicalRecord).filter(MedicalRecord.id == data.record_id).first()
    if not record:
        raise ValueError("病历整改单不存在")

    if record.version != data.version:
        raise ValueError(f"版本冲突：当前版本为 {record.version}，您提交的版本为 {data.version}，请刷新后重试")

    if record.status != "RECTIFICATION_SUBMITTED":
        raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持复核")

    old_status = record.status
    old_version = record.version

    if data.passed:
        if not data.opinion or len(data.opinion.strip()) < 5:
            raise ValueError("复核通过意见不能为空且至少5个字符")

        record.status = "FILED"
        record.review_opinion = data.opinion
        record.reviewer = user.name
        record.review_time = datetime.utcnow()
        record.is_filed = True
        record.filed_time = datetime.utcnow()
        record.current_handler = None
        record.version += 1

        add_process_log(db, record.id, "复核通过", user.name, user.role, old_status, "FILED", data.opinion)
        add_audit_log(db, record.id, "复核归档", user.name, user.role, old_status, "FILED", old_version, record.version)
    else:
        if not data.opinion or len(data.opinion.strip()) < 5:
            raise ValueError("复核退回原因不能为空且至少5个字符")

        record.status = "RECTIFICATION_REJECTED"
        record.review_opinion = data.opinion
        record.reviewer = user.name
        record.review_time = datetime.utcnow()
        record.last_reject_reason = data.opinion
        record.reject_count += 1
        record.current_handler = None
        record.version += 1

        add_exception(db, record.id, "复核退回", data.opinion, record.created_by)
        add_process_log(db, record.id, "复核退回", user.name, user.role, old_status, "RECTIFICATION_REJECTED", data.opinion)
        add_audit_log(db, record.id, "复核归档", user.name, user.role, old_status, "RECTIFICATION_REJECTED", old_version, record.version)

    record.updated_at = datetime.utcnow()
    db.flush()

    return record


def batch_submit_for_qc(db: Session, record_ids: List[int], user: User) -> List[BatchOperationResult]:
    from app.core.config import ROLES
    role_ok = user.role == "DEPT_SECRETARY"
    role_fail_msg = f"当前角色为{ROLES.get(user.role, user.role)}，只有科室秘书可以批量提交质控"

    results = []
    for record_id in record_ids:
        try:
            nested = db.begin_nested()
            if not role_ok:
                if nested.is_active:
                    nested.rollback()
                record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
                record_no = record.record_no if record else "未知"
                add_audit_log(db, record_id, "批量提交质控", user.name, user.role, fail_reason=role_fail_msg)
                add_exception(db, record_id, "批量操作失败", role_fail_msg, record.created_by if record else None)
                results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=role_fail_msg))
                continue
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            if not record:
                if nested.is_active:
                    nested.rollback()
                fail_msg = "病历整改单不存在"
                add_audit_log(db, record_id, "批量提交质控", user.name, user.role, fail_reason=fail_msg)
                add_exception(db, record_id, "批量操作失败", fail_msg, None)
                results.append(BatchOperationResult(record_id=record_id, record_no="未知", success=False, message=fail_msg))
                continue

            record_no = record.record_no
            if not can_access_record(user, record):
                if nested.is_active:
                    nested.rollback()
                fail_msg = "无权操作该病历整改单"
                add_audit_log(db, record_id, "批量提交质控", user.name, user.role, fail_reason=fail_msg)
                add_exception(db, record_id, "批量操作失败", fail_msg, record.created_by)
                results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=fail_msg))
                continue

            submit_for_qc(db, record_id, user, record.version)
            results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=True, message="提交成功"))
        except Exception as e:
            if nested.is_active:
                nested.rollback()
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            record_no = record.record_no if record else "未知"
            add_audit_log(db, record_id, "批量提交质控", user.name, user.role, fail_reason=str(e))
            if isinstance(e, ValueError) or isinstance(e, PermissionError):
                exc_type = "批量操作失败"
                add_exception(db, record_id, exc_type, str(e), record.created_by if record else None)
            results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=str(e)))

    db.commit()
    return results


def batch_qc_review(db: Session, record_ids: List[int], passed: bool, opinion: str, user: User) -> List[BatchOperationResult]:
    from app.core.config import ROLES
    role_ok = user.role == "QC_DOCTOR"
    role_fail_msg = f"当前角色为{ROLES.get(user.role, user.role)}，只有质控医生可以批量质控审核"

    results = []
    for record_id in record_ids:
        try:
            nested = db.begin_nested()
            if not role_ok:
                if nested.is_active:
                    nested.rollback()
                record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
                record_no = record.record_no if record else "未知"
                add_audit_log(db, record_id, "批量质控审核", user.name, user.role, fail_reason=role_fail_msg)
                add_exception(db, record_id, "批量操作失败", role_fail_msg, record.created_by if record else None)
                results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=role_fail_msg))
                continue
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            if not record:
                if nested.is_active:
                    nested.rollback()
                fail_msg = "病历整改单不存在"
                add_audit_log(db, record_id, "批量质控审核", user.name, user.role, fail_reason=fail_msg)
                add_exception(db, record_id, "批量操作失败", fail_msg, None)
                results.append(BatchOperationResult(record_id=record_id, record_no="未知", success=False, message=fail_msg))
                continue

            qc_review(db, QCReviewRequest(record_id=record_id, passed=passed, opinion=opinion, version=record.version), user)
            results.append(BatchOperationResult(record_id=record_id, record_no=record.record_no, success=True, message="质控通过" if passed else "质控退回"))
        except Exception as e:
            if nested.is_active:
                nested.rollback()
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            record_no = record.record_no if record else "未知"
            add_audit_log(db, record_id, "批量质控审核", user.name, user.role, fail_reason=str(e))
            if isinstance(e, ValueError) or isinstance(e, PermissionError):
                exc_type = "批量操作失败"
                add_exception(db, record_id, exc_type, str(e), record.created_by if record else None)
            results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=str(e)))

    db.commit()
    return results


def batch_review_rectification(db: Session, record_ids: List[int], passed: bool, opinion: str, user: User) -> List[BatchOperationResult]:
    from app.core.config import ROLES
    role_ok = user.role == "MEDICAL_DIRECTOR"
    role_fail_msg = f"当前角色为{ROLES.get(user.role, user.role)}，只有医务部主任可以批量复核归档"

    results = []
    for record_id in record_ids:
        try:
            nested = db.begin_nested()
            if not role_ok:
                if nested.is_active:
                    nested.rollback()
                record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
                record_no = record.record_no if record else "未知"
                add_audit_log(db, record_id, "批量复核归档", user.name, user.role, fail_reason=role_fail_msg)
                add_exception(db, record_id, "批量操作失败", role_fail_msg, record.created_by if record else None)
                results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=role_fail_msg))
                continue
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            if not record:
                if nested.is_active:
                    nested.rollback()
                fail_msg = "病历整改单不存在"
                add_audit_log(db, record_id, "批量复核归档", user.name, user.role, fail_reason=fail_msg)
                add_exception(db, record_id, "批量操作失败", fail_msg, None)
                results.append(BatchOperationResult(record_id=record_id, record_no="未知", success=False, message=fail_msg))
                continue

            review_rectification(db, ReviewRequest(record_id=record_id, passed=passed, opinion=opinion, version=record.version), user)
            results.append(BatchOperationResult(record_id=record_id, record_no=record.record_no, success=True, message="复核通过" if passed else "复核退回"))
        except Exception as e:
            if nested.is_active:
                nested.rollback()
            record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
            record_no = record.record_no if record else "未知"
            add_audit_log(db, record_id, "批量复核归档", user.name, user.role, fail_reason=str(e))
            if isinstance(e, ValueError) or isinstance(e, PermissionError):
                exc_type = "批量操作失败"
                add_exception(db, record_id, exc_type, str(e), record.created_by if record else None)
            results.append(BatchOperationResult(record_id=record_id, record_no=record_no, success=False, message=str(e)))

    db.commit()
    return results
