from datetime import datetime, timedelta
from typing import Optional, List
from litestar import Router, get, post, put
from litestar.controller import Controller
from litestar.di import Provide
from litestar.params import Parameter
from litestar.connection import Request
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.database import get_db
from app.models import ClaimCase, ProcessRecord, AuditNote, ExceptionReason, Attachment, User, BatchOperation
from app.schemas.schemas import (
    ClaimCaseCreate, ClaimCaseSchema, ClaimCaseSupplement,
    ClaimCaseAudit, ClaimCaseReview, BatchProcessRequest,
    AuditNoteCreate, ProcessRecordSchema, ExceptionReasonSchema,
    AuditNoteSchema, ClaimStats, BatchResultItem, AttachmentInput
)
from app.utils.helpers import (
    success_response, error_response, ErrorCode,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    STATUS_PENDING_SUPPLEMENT, STATUS_UNDER_REVIEW,
    STATUS_COMPLETED, STATUS_RETURNED,
    get_role_queue_statuses, EVIDENCE_REPORT, EVIDENCE_SUPPLEMENT, EVIDENCE_PAYOUT
)
from app.middleware.auth import get_current_user


def generate_case_no() -> str:
    now = datetime.now()
    return f"CL{now.strftime('%Y%m%d%H%M%S')}"


def generate_batch_no(action: str) -> str:
    now = datetime.now()
    action_short = {
        "approve": "APV", "return": "RTR",
        "archive": "ARC", "overdue": "OVR"
    }.get(action, "BTH")
    return f"BAT-{action_short}-{now.strftime('%Y%m%d%H%M%S')}"


def add_process_record(db: Session, case_id: int, operator: str, operator_role: str,
                       action: str, from_status: Optional[str], to_status: Optional[str],
                       remark: Optional[str], version: int, batch_id: Optional[int] = None):
    record = ProcessRecord(
        case_id=case_id,
        batch_id=batch_id,
        operator=operator,
        operator_role=operator_role,
        action=action,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
        version=version
    )
    db.add(record)
    return record


def add_exception_reason(db: Session, case_id: int, exc_type: str, reason: str, operator: str):
    exc = ExceptionReason(
        case_id=case_id,
        type=exc_type,
        reason=reason,
        operator=operator
    )
    db.add(exc)
    return exc


def add_audit_note(db: Session, case_id: int, operator: str, note: str):
    audit = AuditNote(
        case_id=case_id,
        operator=operator,
        note=note
    )
    db.add(audit)
    return audit


def save_attachments(db: Session, case_id: int, attachments: Optional[List[AttachmentInput]],
                     evidence_type: str, operator: str, batch_id: Optional[int] = None):
    if not attachments:
        return []
    saved = []
    for att in attachments:
        attachment = Attachment(
            case_id=case_id,
            batch_id=batch_id,
            file_name=att.file_name,
            file_type=att.file_type,
            file_size=att.file_size,
            uploaded_by=operator,
            evidence_type=evidence_type
        )
        db.add(attachment)
        saved.append(attachment)
    return saved


def has_evidence_type(db: Session, case_id: int, evidence_type: str) -> bool:
    count = db.query(Attachment).filter(
        Attachment.case_id == case_id,
        Attachment.evidence_type == evidence_type
    ).count()
    return count > 0


class ClaimController(Controller):
    path = "/api/claims"
    dependencies = {"db": Provide(get_db)}

    @get("/")
    async def get_claims(
        self,
        request: Request,
        db: Session,
        status: Optional[str] = Parameter(default=None),
        priority: Optional[str] = Parameter(default=None),
        handler: Optional[str] = Parameter(default=None),
        deadline_from: Optional[str] = Parameter(default=None),
        deadline_to: Optional[str] = Parameter(default=None),
        page: int = Parameter(default=1),
        page_size: int = Parameter(default=50)
    ) -> dict:
        query = db.query(ClaimCase)

        if status:
            query = query.filter(ClaimCase.status == status)
        if priority:
            query = query.filter(ClaimCase.priority == priority)
        if handler:
            query = query.filter(or_(
                ClaimCase.current_handler == handler,
                ClaimCase.registrar == handler,
                ClaimCase.auditor == handler,
                ClaimCase.reviewer == handler
            ))
        if deadline_from:
            query = query.filter(ClaimCase.deadline >= datetime.fromisoformat(deadline_from))
        if deadline_to:
            query = query.filter(ClaimCase.deadline <= datetime.fromisoformat(deadline_to))

        total = query.count()
        cases = query.order_by(ClaimCase.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()

        case_list = []
        for case in cases:
            case_data = ClaimCaseSchema.model_validate(case).model_dump()
            case_list.append(case_data)

        return success_response({
            "list": case_list,
            "total": total,
            "page": page,
            "page_size": page_size
        })

    @get("/queue")
    async def get_queue(self, request: Request, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        statuses = get_role_queue_statuses(role)
        if not statuses:
            return success_response([])

        query = db.query(ClaimCase).filter(ClaimCase.status.in_(statuses))

        if role == ROLE_REGISTRAR:
            query = query.filter(ClaimCase.registrar == username)
        elif role == ROLE_AUDITOR:
            query = query.filter(or_(ClaimCase.auditor == username, ClaimCase.auditor.is_(None)))
        elif role == ROLE_REVIEWER:
            query = query.filter(ClaimCase.status == STATUS_UNDER_REVIEW)

        cases = query.order_by(ClaimCase.priority.desc(), ClaimCase.created_at.asc()).all()
        case_list = [ClaimCaseSchema.model_validate(c).model_dump() for c in cases]
        return success_response(case_list)

    @get("/stats")
    async def get_stats(self, db: Session) -> dict:
        total = db.query(ClaimCase).count()
        pending_supplement = db.query(ClaimCase).filter(ClaimCase.status == STATUS_PENDING_SUPPLEMENT).count()
        under_review = db.query(ClaimCase).filter(ClaimCase.status == STATUS_UNDER_REVIEW).count()
        completed = db.query(ClaimCase).filter(ClaimCase.status == STATUS_COMPLETED).count()
        returned = db.query(ClaimCase).filter(ClaimCase.status == STATUS_RETURNED).count()
        high_priority = db.query(ClaimCase).filter(ClaimCase.priority == "high").count()

        stats = ClaimStats(
            total=total,
            pending_supplement=pending_supplement,
            under_review=under_review,
            completed=completed,
            returned=returned,
            high_priority=high_priority
        )
        return success_response(stats.model_dump())

    @get("/{case_id:int}")
    async def get_case_detail(self, case_id: int, db: Session) -> dict:
        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        case_data = ClaimCaseSchema.model_validate(case).model_dump()
        return success_response(case_data)

    @post("/")
    async def create_claim(self, request: Request, data: ClaimCaseCreate, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role != ROLE_REGISTRAR:
            return error_response(ErrorCode.FORBIDDEN, "只有理赔登记员可以创建案件")

        if not data.report_content or not data.report_content.strip():
            return error_response(ErrorCode.EVIDENCE_MISSING, "报案内容不能为空")

        has_report_att = (data.report_attachments and len(data.report_attachments) > 0)
        if not has_report_att:
            return error_response(ErrorCode.EVIDENCE_MISSING, "请至少上传一份报案材料附件")

        case_no = generate_case_no()
        now = datetime.utcnow()
        new_case = ClaimCase(
            case_no=case_no,
            title=data.title,
            customer_name=data.customer_name,
            insurance_type=data.insurance_type,
            claim_amount=data.claim_amount,
            priority=data.priority,
            deadline=data.deadline,
            status=STATUS_PENDING_SUPPLEMENT,
            registrar=username,
            current_handler=username,
            version=1,
            report_time=now,
            report_content=data.report_content
        )
        db.add(new_case)
        db.flush()

        save_attachments(db, new_case.id, data.report_attachments, EVIDENCE_REPORT, username)

        add_process_record(
            db, new_case.id, username, role,
            "创建案件", None, STATUS_PENDING_SUPPLEMENT,
            f"创建理赔案件：{data.title}，已提交报案材料", 1
        )
        db.commit()
        db.refresh(new_case)

        case_data = ClaimCaseSchema.model_validate(new_case).model_dump()
        return success_response(case_data)

    @put("/{case_id:int}/supplement")
    async def supplement_claim(self, request: Request, case_id: int, data: ClaimCaseSupplement, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role != ROLE_REGISTRAR:
            return error_response(ErrorCode.FORBIDDEN, "只有理赔登记员可以补正材料")

        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        if case.status not in [STATUS_PENDING_SUPPLEMENT, STATUS_RETURNED]:
            return error_response(ErrorCode.STATUS_CONFLICT, f"当前状态[{case.status}]不允许补正")

        if case.version != data.version:
            return error_response(ErrorCode.VERSION_CONFLICT, "版本冲突，请刷新后重试")

        if case.registrar != username:
            return error_response(ErrorCode.FORBIDDEN, "只有案件登记员可以补正该案件")

        if not data.supplement_notes or not data.supplement_notes.strip():
            return error_response(ErrorCode.EVIDENCE_MISSING, "补正说明不能为空")

        has_supp_att = (data.supplement_attachments and len(data.supplement_attachments) > 0)
        if not has_supp_att:
            return error_response(ErrorCode.EVIDENCE_MISSING, "请至少上传一份补正材料附件")

        old_status = case.status
        case.status = STATUS_UNDER_REVIEW
        case.supplement_notes = data.supplement_notes
        case.current_handler = None
        case.version += 1

        save_attachments(db, case_id, data.supplement_attachments, EVIDENCE_SUPPLEMENT, username)

        add_process_record(
            db, case_id, username, role,
            "提交补正", old_status, STATUS_UNDER_REVIEW,
            data.supplement_notes or "提交补正材料", case.version
        )

        db.commit()
        db.refresh(case)

        case_data = ClaimCaseSchema.model_validate(case).model_dump()
        return success_response(case_data)

    @put("/{case_id:int}/audit")
    async def audit_claim(self, request: Request, case_id: int, data: ClaimCaseAudit, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role != ROLE_AUDITOR:
            return error_response(ErrorCode.FORBIDDEN, "只有核保专员可以审核案件")

        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        if case.status != STATUS_UNDER_REVIEW:
            return error_response(ErrorCode.STATUS_CONFLICT, f"当前状态[{case.status}]不允许审核")

        if case.version != data.version:
            return error_response(ErrorCode.VERSION_CONFLICT, "版本冲突，请刷新后重试")

        if case.auditor and case.auditor != username:
            return error_response(ErrorCode.FORBIDDEN, "该案件已由其他核保专员处理")

        if not has_evidence_type(db, case_id, EVIDENCE_REPORT):
            return error_response(ErrorCode.EVIDENCE_MISSING, "缺少报案材料，无法审核")
        if not has_evidence_type(db, case_id, EVIDENCE_SUPPLEMENT):
            return error_response(ErrorCode.EVIDENCE_MISSING, "缺少补正材料，无法审核")

        old_status = case.status
        case.auditor = username
        case.version += 1

        if data.action == "return":
            if not data.remark or not data.remark.strip():
                return error_response(ErrorCode.EVIDENCE_MISSING, "退回必须填写原因说明")
            case.status = STATUS_RETURNED
            case.current_handler = case.registrar
            add_process_record(
                db, case_id, username, role,
                "退回补正", old_status, STATUS_RETURNED,
                data.remark or "审核不通过，退回补正", case.version
            )
            add_exception_reason(db, case_id, "missing_evidence", data.remark or "材料不齐全，需补正", username)
        elif data.action == "approve":
            if not data.payout_amount or data.payout_amount <= 0:
                return error_response(ErrorCode.EVIDENCE_MISSING, "请填写正确的赔付金额")
            has_payout_att = (data.payout_attachments and len(data.payout_attachments) > 0)
            if not has_payout_att:
                return error_response(ErrorCode.EVIDENCE_MISSING, "请至少上传一份赔付材料附件（赔付计算书、转账凭证等）")
            case.payout_amount = data.payout_amount
            case.current_handler = None
            save_attachments(db, case_id, data.payout_attachments, EVIDENCE_PAYOUT, username)
            add_process_record(
                db, case_id, username, role,
                "审核通过", old_status, STATUS_UNDER_REVIEW,
                data.remark or f"核保审核通过，赔付金额{data.payout_amount}", case.version
            )
        else:
            return error_response(ErrorCode.PARAM_ERROR, "无效的审核操作")

        db.commit()
        db.refresh(case)

        case_data = ClaimCaseSchema.model_validate(case).model_dump()
        return success_response(case_data)

    @put("/{case_id:int}/review")
    async def review_claim(self, request: Request, case_id: int, data: ClaimCaseReview, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role != ROLE_REVIEWER:
            return error_response(ErrorCode.FORBIDDEN, "只有业务负责人可以复核案件")

        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        if case.status != STATUS_UNDER_REVIEW:
            return error_response(ErrorCode.STATUS_CONFLICT, f"当前状态[{case.status}]不允许复核")

        if case.version != data.version:
            return error_response(ErrorCode.VERSION_CONFLICT, "版本冲突，请刷新后重试")

        if not case.auditor:
            return error_response(ErrorCode.CONFLICT, "案件尚未经过核保专员审核，不能复核")

        if not has_evidence_type(db, case_id, EVIDENCE_REPORT):
            return error_response(ErrorCode.EVIDENCE_MISSING, "缺少报案材料，无法复核")
        if not has_evidence_type(db, case_id, EVIDENCE_SUPPLEMENT):
            return error_response(ErrorCode.EVIDENCE_MISSING, "缺少补正材料，无法复核")
        if not has_evidence_type(db, case_id, EVIDENCE_PAYOUT):
            return error_response(ErrorCode.EVIDENCE_MISSING, "缺少赔付材料，无法复核")

        old_status = case.status
        case.reviewer = username
        case.version += 1

        if data.action == "archive":
            case.status = STATUS_COMPLETED
            case.payout_amount = data.payout_amount or case.payout_amount
            case.payout_time = datetime.utcnow()
            case.current_handler = None
            add_process_record(
                db, case_id, username, role,
                "复核归档", old_status, STATUS_COMPLETED,
                data.remark or "复核通过，案件办结归档", case.version
            )
        elif data.action == "return":
            if not data.remark or not data.remark.strip():
                return error_response(ErrorCode.EVIDENCE_MISSING, "退回必须填写原因说明")
            case.status = STATUS_RETURNED
            case.current_handler = case.registrar
            add_process_record(
                db, case_id, username, role,
                "复核退回", old_status, STATUS_RETURNED,
                data.remark or "复核不通过，退回补正", case.version
            )
            add_exception_reason(db, case_id, "state_conflict", data.remark or "复核不通过", username)
        else:
            return error_response(ErrorCode.PARAM_ERROR, "无效的复核操作")

        db.commit()
        db.refresh(case)

        case_data = ClaimCaseSchema.model_validate(case).model_dump()
        return success_response(case_data)

    @post("/batch-process")
    async def batch_process(self, request: Request, data: BatchProcessRequest, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role not in [ROLE_AUDITOR, ROLE_REVIEWER]:
            return error_response(ErrorCode.FORBIDDEN, "无批量处理权限")

        batch_no = generate_batch_no(data.action)
        file_summary = ""
        if data.payout_attachments and len(data.payout_attachments) > 0:
            file_names = [a.file_name for a in data.payout_attachments]
            file_summary = f"本次批量上传 {len(file_names)} 份赔付材料：{', '.join(file_names)}"

        batch = BatchOperation(
            batch_no=batch_no,
            action=data.action,
            operator=username,
            operator_role=role,
            total_count=len(data.case_ids),
            success_count=0,
            failed_count=0,
            remark=data.remark or "",
            file_summary=file_summary
        )
        db.add(batch)
        db.flush()

        results: List[dict] = []
        success_count = 0
        failed_count = 0

        for case_id in data.case_ids:
            try:
                case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
                if not case:
                    results.append({
                        "id": case_id,
                        "case_no": "未知",
                        "success": False,
                        "message": "案件不存在"
                    })
                    failed_count += 1
                    continue

                if case.status != STATUS_UNDER_REVIEW:
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": False,
                        "message": f"状态[{case.status}]不支持批量处理，仅复核中案件可处理"
                    })
                    add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 状态不支持批量处理", username)
                    failed_count += 1
                    continue

                if role == ROLE_AUDITOR and data.action == "approve":
                    if case.auditor and case.auditor != username:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "已由其他核保专员处理"
                        })
                        add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 批量审核被拒：已由其他核保专员处理", username)
                        failed_count += 1
                        continue
                    if not has_evidence_type(db, case_id, EVIDENCE_REPORT):
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少报案材料"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量审核被拒：缺少报案材料", username)
                        failed_count += 1
                        continue
                    if not has_evidence_type(db, case_id, EVIDENCE_SUPPLEMENT):
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少补正材料"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量审核被拒：缺少补正材料", username)
                        failed_count += 1
                        continue

                    payout_amount_value = data.payout_amount or case.payout_amount or case.claim_amount
                    if not payout_amount_value or payout_amount_value <= 0:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "赔付金额无效"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量审核被拒：赔付金额无效", username)
                        failed_count += 1
                        continue

                    has_payout = has_evidence_type(db, case_id, EVIDENCE_PAYOUT)
                    input_payout = data.payout_attachments and len(data.payout_attachments) > 0

                    if not has_payout and not input_payout:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少赔付材料，请先上传赔付材料再批量审核"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量审核被拒：缺少赔付材料", username)
                        failed_count += 1
                        continue

                    case.auditor = username
                    case.payout_amount = payout_amount_value
                    case.version += 1

                    if input_payout:
                        save_attachments(db, case_id, data.payout_attachments, EVIDENCE_PAYOUT, username, batch.id)

                    add_process_record(
                        db, case_id, username, role,
                        "批量审核通过", STATUS_UNDER_REVIEW, STATUS_UNDER_REVIEW,
                        f"[{batch_no}] " + (data.remark or f"批量审核通过，赔付金额{payout_amount_value}"),
                        case.version, batch.id
                    )
                    add_audit_note(db, case_id, username,
                        f"[{batch_no}] 批量审核通过，赔付金额 {int(payout_amount_value) if payout_amount_value == int(payout_amount_value) else payout_amount_value} 元。{file_summary if file_summary else ''}")
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": True,
                        "message": f"审核通过，赔付金额{int(payout_amount_value) if payout_amount_value == int(payout_amount_value) else payout_amount_value}元"
                    })
                    success_count += 1

                elif role == ROLE_AUDITOR and data.action == "return":
                    if case.auditor and case.auditor != username:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "已由其他核保专员处理"
                        })
                        add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 批量退回被拒：已由其他核保专员处理", username)
                        failed_count += 1
                        continue
                    if not data.remark:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "批量退回必须填写原因"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量退回被拒：缺少退回原因", username)
                        failed_count += 1
                        continue

                    case.auditor = username
                    case.status = STATUS_RETURNED
                    case.current_handler = case.registrar
                    case.version += 1
                    add_process_record(
                        db, case_id, username, role,
                        "批量退回", STATUS_UNDER_REVIEW, STATUS_RETURNED,
                        f"[{batch_no}] {data.remark}", case.version, batch.id
                    )
                    add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] {data.remark}", username)
                    add_audit_note(db, case_id, username, f"[{batch_no}] 批量退回，原因：{data.remark}")
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": True,
                        "message": f"已退回登记员补正，原因：{data.remark}"
                    })
                    success_count += 1

                elif role == ROLE_REVIEWER and data.action == "archive":
                    if not case.auditor:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "尚未经过核保审核"
                        })
                        add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 批量归档被拒：尚未经过核保审核", username)
                        failed_count += 1
                        continue
                    if not has_evidence_type(db, case_id, EVIDENCE_REPORT):
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少报案材料"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量归档被拒：缺少报案材料", username)
                        failed_count += 1
                        continue
                    if not has_evidence_type(db, case_id, EVIDENCE_SUPPLEMENT):
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少补正材料"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量归档被拒：缺少补正材料", username)
                        failed_count += 1
                        continue
                    if not has_evidence_type(db, case_id, EVIDENCE_PAYOUT):
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "缺少赔付材料"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量归档被拒：缺少赔付材料", username)
                        failed_count += 1
                        continue

                    final_payout = data.payout_amount or case.payout_amount or case.claim_amount
                    case.reviewer = username
                    case.status = STATUS_COMPLETED
                    case.payout_amount = final_payout
                    case.payout_time = datetime.utcnow()
                    case.current_handler = None
                    case.version += 1
                    add_process_record(
                        db, case_id, username, role,
                        "批量复核归档", STATUS_UNDER_REVIEW, STATUS_COMPLETED,
                        f"[{batch_no}] " + (data.remark or f"批量复核归档，最终赔付{final_payout}"),
                        case.version, batch.id
                    )
                    add_audit_note(db, case_id, username,
                        f"[{batch_no}] 批量复核归档，最终赔付 {int(final_payout) if final_payout == int(final_payout) else final_payout} 元")
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": True,
                        "message": f"归档成功，最终赔付{int(final_payout) if final_payout == int(final_payout) else final_payout}元"
                    })
                    success_count += 1

                elif role == ROLE_REVIEWER and data.action == "return":
                    if not case.auditor:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "尚未经过核保审核"
                        })
                        add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 批量复核退回被拒：尚未经过核保审核", username)
                        failed_count += 1
                        continue
                    if not data.remark:
                        results.append({
                            "id": case_id,
                            "case_no": case.case_no,
                            "success": False,
                            "message": "批量退回必须填写原因"
                        })
                        add_exception_reason(db, case_id, "missing_evidence", f"[{batch_no}] 批量复核退回被拒：缺少退回原因", username)
                        failed_count += 1
                        continue

                    case.reviewer = username
                    case.status = STATUS_RETURNED
                    case.current_handler = case.registrar
                    case.version += 1
                    add_process_record(
                        db, case_id, username, role,
                        "批量复核退回", STATUS_UNDER_REVIEW, STATUS_RETURNED,
                        f"[{batch_no}] {data.remark}", case.version, batch.id
                    )
                    add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] {data.remark}", username)
                    add_audit_note(db, case_id, username, f"[{batch_no}] 批量复核退回，原因：{data.remark}")
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": True,
                        "message": f"已退回补正，原因：{data.remark}"
                    })
                    success_count += 1

                else:
                    results.append({
                        "id": case_id,
                        "case_no": case.case_no,
                        "success": False,
                        "message": f"不支持的批量操作: {data.action}"
                    })
                    add_exception_reason(db, case_id, "state_conflict", f"[{batch_no}] 不支持的批量操作: {data.action}", username)
                    failed_count += 1

            except Exception as e:
                case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
                case_no = case.case_no if case else "未知"
                results.append({
                    "id": case_id,
                    "case_no": case_no,
                    "success": False,
                    "message": f"处理失败：{str(e)}"
                })
                add_exception_reason(db, case_id, "system_error", f"[{batch_no}] 批量处理异常：{str(e)}", username)
                failed_count += 1

        batch.success_count = success_count
        batch.failed_count = failed_count

        db.commit()
        db.refresh(batch)

        return success_response({
            "batch_no": batch_no,
            "success_count": success_count,
            "failed_count": failed_count,
            "results": results
        })

    @get("/{case_id:int}/records")
    async def get_process_records(self, case_id: int, db: Session) -> dict:
        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        records = db.query(ProcessRecord).filter(ProcessRecord.case_id == case_id).order_by(ProcessRecord.created_at.desc()).all()
        record_list = [ProcessRecordSchema.model_validate(r).model_dump() for r in records]
        return success_response(record_list)

    @get("/{case_id:int}/exceptions")
    async def get_exceptions(self, case_id: int, db: Session) -> dict:
        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        exceptions = db.query(ExceptionReason).filter(ExceptionReason.case_id == case_id).order_by(ExceptionReason.created_at.desc()).all()
        exc_list = [ExceptionReasonSchema.model_validate(e).model_dump() for e in exceptions]
        return success_response(exc_list)

    @post("/{case_id:int}/notes")
    async def add_audit_note(self, request: Request, case_id: int, data: AuditNoteCreate, db: Session) -> dict:
        user = get_current_user(request)
        username = user.get("username")

        case = db.query(ClaimCase).filter(ClaimCase.id == case_id).first()
        if not case:
            return error_response(ErrorCode.NOT_FOUND, "案件不存在")

        note = AuditNote(
            case_id=case_id,
            operator=username,
            note=data.note
        )
        db.add(note)
        db.commit()
        db.refresh(note)

        note_data = AuditNoteSchema.model_validate(note).model_dump()
        return success_response(note_data)

    @get("/warning-queue")
    async def get_warning_queue(self, db: Session) -> dict:
        now = datetime.utcnow()
        three_days_later = now + timedelta(days=3)

        all_cases = db.query(ClaimCase).filter(
            ClaimCase.status != STATUS_COMPLETED
        ).all()

        normal = []
        approaching = []
        overdue = []

        for case in all_cases:
            case_data = ClaimCaseSchema.model_validate(case).model_dump()
            if case.deadline and case.deadline < now:
                overdue.append(case_data)
            elif case.deadline and case.deadline <= three_days_later:
                approaching.append(case_data)
            else:
                normal.append(case_data)

        return success_response({
            "normal": normal,
            "approaching": approaching,
            "overdue": overdue
        })

    @post("/batch-advance-overdue")
    async def batch_advance_overdue(self, request: Request, db: Session) -> dict:
        user = get_current_user(request)
        role = user.get("role")
        username = user.get("username")

        if role != ROLE_REVIEWER:
            return error_response(ErrorCode.FORBIDDEN, "只有业务负责人可以执行逾期批量推进")

        now = datetime.utcnow()
        overdue_cases = db.query(ClaimCase).filter(
            ClaimCase.deadline < now
        ).all()

        results: List[dict] = []

        for case in overdue_cases:
            if case.status == STATUS_COMPLETED:
                results.append({
                    "id": case.id,
                    "case_no": case.case_no,
                    "success": False,
                    "message": "案件已办结，无需处理"
                })
                continue

            if case.status in [STATUS_PENDING_SUPPLEMENT, STATUS_RETURNED]:
                add_exception_reason(db, case.id, "timeout", "案件已逾期但仍待补正", username)
                results.append({
                    "id": case.id,
                    "case_no": case.case_no,
                    "success": False,
                    "message": "案件处于待补正/退回状态，无法自动推进，请先补正材料"
                })
                continue

            if case.status == STATUS_UNDER_REVIEW:
                if not case.auditor:
                    add_exception_reason(db, case.id, "timeout", "逾期但未经过核保审核，无法自动推进", username)
                    results.append({
                        "id": case.id,
                        "case_no": case.case_no,
                        "success": False,
                        "message": "案件尚未经过核保专员审核，无法自动推进"
                    })
                    continue

                if not has_evidence_type(db, case.id, EVIDENCE_PAYOUT):
                    add_exception_reason(db, case.id, "timeout", "逾期但缺少赔付材料，无法自动推进", username)
                    results.append({
                        "id": case.id,
                        "case_no": case.case_no,
                        "success": False,
                        "message": "缺少赔付材料，无法自动推进归档"
                    })
                    continue

                old_status = case.status
                case.reviewer = username
                case.status = STATUS_COMPLETED
                case.payout_amount = case.payout_amount or case.claim_amount
                case.payout_time = now
                case.current_handler = None
                case.version += 1

                add_process_record(
                    db, case.id, username, role,
                    "逾期自动归档", old_status, STATUS_COMPLETED,
                    "案件逾期，系统自动复核归档", case.version
                )
                add_exception_reason(db, case.id, "timeout", "案件逾期，自动推进归档", username)

                results.append({
                    "id": case.id,
                    "case_no": case.case_no,
                    "success": True,
                    "message": "案件已自动复核归档"
                })

        db.commit()

        success_count = sum(1 for r in results if r["success"])
        failed_count = sum(1 for r in results if not r["success"])

        return success_response({
            "success_count": success_count,
            "failed_count": failed_count,
            "results": results
        })


claim_router = Router(path="/api/claims", route_handlers=[ClaimController])
