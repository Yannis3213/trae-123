import hashlib
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
from sqlalchemy.orm import Session
from models import User, TestReport, ProcessTrace, Attachment
from schemas import StatusTransitionRequest, FilterParams


VALID_STATUSES = ["待派发", "处理中", "已关闭"]

STAGE_TRANSITIONS = {
    "登记": ["实验检测"],
    "实验检测": ["数据复核"],
    "数据复核": ["报告出具", "实验检测"],
    "报告出具": []
}

ROLE_PERMISSIONS = {
    "sampler": {
        "allowed_actions": ["创建报告单", "补正后重新提交"],
        "allowed_stages": ["登记"],
        "can_create": True,
        "can_edit_own": True,
        "can_edit_others": False
    },
    "supervisor": {
        "allowed_actions": ["派发任务"],
        "allowed_stages": ["登记"],
        "can_assign": True,
        "can_view_all": True
    },
    "tester": {
        "allowed_actions": ["录入检测数据", "补正后重新提交"],
        "allowed_stages": ["实验检测"],
        "can_edit_test_data": True,
        "can_view_all": True
    },
    "checker": {
        "allowed_actions": ["复核通过", "退回补正"],
        "allowed_stages": ["数据复核"],
        "can_edit_review_data": True,
        "can_view_all": True
    },
    "issuer": {
        "allowed_actions": ["出具报告"],
        "allowed_stages": ["报告出具"],
        "can_edit_final_evidence": True,
        "can_view_all": True
    },
    "reviewer": {
        "allowed_actions": ["派发任务", "复核通过", "退回补正", "出具报告"],
        "allowed_stages": ["登记", "实验检测", "数据复核", "报告出具"],
        "can_assign": True,
        "can_override": True,
        "can_view_all": True
    }
}

STATUS_FLOW = {
    "待派发": ["处理中"],
    "处理中": ["处理中", "已关闭"],
    "已关闭": []
}


def check_permission(user: User, action: str, stage: Optional[str] = None) -> Tuple[bool, str]:
    role_config = ROLE_PERMISSIONS.get(user.role)
    if not role_config:
        return False, f"角色 {user.role} 无权限配置"
    
    if action not in role_config.get("allowed_actions", []):
        return False, f"角色 {user.role} 不允许执行操作: {action}"
    
    if stage and stage not in role_config.get("allowed_stages", []):
        return False, f"角色 {user.role} 不允许在阶段 {stage} 执行操作"
    
    return True, ""


def check_status_transition(from_status: str, to_status: str) -> Tuple[bool, str]:
    if from_status not in STATUS_FLOW:
        return False, f"无效的当前状态: {from_status}"
    
    if to_status not in STATUS_FLOW[from_status]:
        return False, f"不允许从 {from_status} 变更为 {to_status}，允许的目标状态: {STATUS_FLOW[from_status]}"
    
    return True, ""


def check_stage_transition(current_stage: Optional[str], next_stage: str, user: User) -> Tuple[bool, str]:
    if not current_stage:
        if next_stage == "实验检测":
            return True, ""
        return False, "首阶段必须为实验检测"
    
    if next_stage not in STAGE_TRANSITIONS.get(current_stage, []):
        if next_stage == current_stage:
            return True, ""
        return False, f"不允许从 {current_stage} 跳转到 {next_stage}"
    
    return True, ""


def check_duplicate_submit(report: TestReport, submit_hash: Optional[str], test_data: Optional[str]) -> Tuple[bool, str]:
    if not submit_hash:
        if test_data:
            submit_hash = hashlib.sha256(test_data.encode('utf-8')).hexdigest()
    
    if submit_hash and report.last_submit_hash == submit_hash:
        return False, "检测到重复提交，请确认数据是否已更新后再提交"
    
    return True, ""


def check_role_conflict(user: User, report: TestReport, action: str) -> Tuple[bool, str]:
    last_trace = report.traces[-1] if report.traces else None
    
    if action == "补正后重新提交" and last_trace:
        if last_trace.operator_id == user.id and last_trace.action != "退回补正":
            return False, "不能对自己提交的内容进行补正操作"
    
    if action == "复核通过" and report.creator_id == user.id:
        return False, "不能复核自己创建的报告单"
    
    return True, ""


def check_data_completeness(report: TestReport, action: str, stage: Optional[str], merged_data: Optional[Dict[str, Any]] = None) -> Tuple[bool, str]:
    test_data = (merged_data and merged_data.get("test_data")) or report.test_data
    review_data = (merged_data and merged_data.get("review_data")) or report.review_data
    final_evidence = (merged_data and merged_data.get("final_evidence")) or report.final_evidence

    if action == "录入检测数据" and not test_data:
        return False, "请先录入检测数据"

    if action == "复核通过" and not test_data:
        return False, "缺少检测数据，无法复核"

    if action == "出具报告" and not review_data:
        return False, "缺少复核数据，请先完成数据复核"

    if action == "出具报告" and not final_evidence:
        return False, "请补充最终证据材料后再出具报告"

    if action == "补正后重新提交" and not test_data:
        return False, "请补充检测数据后再提交"

    return True, ""


def merge_transition_data(report: TestReport, request: StatusTransitionRequest) -> Dict[str, Any]:
    merged = {
        "test_data": report.test_data,
        "review_data": report.review_data,
        "final_evidence": report.final_evidence
    }

    if request.test_data:
        merged["test_data"] = request.test_data

    if request.review_data:
        merged["review_data"] = request.review_data

    if request.final_evidence:
        merged["final_evidence"] = request.final_evidence

    return merged


def validate_transition(
    db: Session,
    report: TestReport,
    user: User,
    request: StatusTransitionRequest
) -> Tuple[bool, str, Dict[str, Any]]:
    from_status = report.status
    current_stage = get_current_stage(report)

    permission_ok, permission_msg = check_permission(user, request.action, request.stage)
    if not permission_ok:
        return False, f"【权限不足】{permission_msg}", {"error_code": "PERMISSION_DENIED"}

    status_ok, status_msg = check_status_transition(from_status, request.to_status)
    if not status_ok:
        return False, f"【状态流转错误】{status_msg}", {"error_code": "INVALID_STATUS_TRANSITION"}

    if request.stage:
        stage_ok, stage_msg = check_stage_transition(current_stage, request.stage, user)
        if not stage_ok:
            return False, f"【阶段流转错误】{stage_msg}", {"error_code": "INVALID_STAGE_TRANSITION"}

    merged_data = merge_transition_data(report, request)

    duplicate_ok, duplicate_msg = check_duplicate_submit(report, request.submit_hash, request.test_data)
    if not duplicate_ok:
        return False, f"【重复提交】{duplicate_msg}", {"error_code": "DUPLICATE_SUBMIT"}

    role_ok, role_msg = check_role_conflict(user, report, request.action)
    if not role_ok:
        return False, f"【角色冲突】{role_msg}", {"error_code": "ROLE_CONFLICT"}

    data_ok, data_msg = check_data_completeness(report, request.action, request.stage, merged_data)
    if not data_ok:
        return False, f"【数据不完整】{data_msg}", {"error_code": "INCOMPLETE_DATA"}

    return True, "", {"from_status": from_status, "current_stage": current_stage, "merged_data": merged_data}


def get_current_stage(report: TestReport) -> Optional[str]:
    for trace in reversed(report.traces):
        if trace.stage:
            return trace.stage
    return None


def check_attachment_permission(
    user: User,
    report: TestReport,
    action: str = "upload"
) -> Tuple[bool, str]:
    role_config = ROLE_PERMISSIONS.get(user.role)
    if not role_config:
        return False, f"角色 {user.role} 无权限配置"

    if not report:
        return False, "报告单不存在"

    if report.status == "已关闭":
        if action in ("upload", "delete"):
            return False, "报告单已关闭，只允许查看附件，不能上传或删除"
        return True, ""

    if action == "view":
        return True, ""

    if action == "delete":
        if user.role in ["supervisor", "reviewer"]:
            return True, ""
        return False, "只有主管和负责人可以删除附件"

    if action == "upload":
        if user.role in ["supervisor", "reviewer"]:
            return True, ""

        if report.status == "待派发":
            if user.role == "sampler" and report.creator_id == user.id:
                return True, ""
            if user.role == "sampler":
                return False, "待派发报告仅创建人（采样员本人）可上传附件"
            return False, f"待派发报告仅创建人可上传附件，当前角色 {user.role} 无权操作"

        if report.status == "处理中":
            if report.current_handler_id and report.current_handler_id != user.id:
                return False, "处理中报告仅当前处理人可上传附件，您不是当前处理人"
            if not report.current_handler_id:
                return False, "报告单未分配处理人，无法上传附件"

            current_stage = get_current_stage(report)
            if user.role == "tester":
                if current_stage == "实验检测" or report.evidence_missing:
                    return True, ""
                return False, "实验检测员只能在实验检测阶段或补正状态上传附件"
            if user.role == "checker":
                if current_stage == "数据复核":
                    return True, ""
                return False, "数据复核员只能在数据复核阶段上传附件"
            if user.role == "issuer":
                if current_stage == "报告出具":
                    return True, ""
                return False, "报告出具员只能在报告出具阶段上传附件"
            if user.role == "sampler":
                return False, "采样员不能在处理中的报告单上传附件"

        return False, "当前状态不允许上传附件"

    return False, f"未知的附件操作: {action}"


def get_next_handler(db: Session, action: str, stage: Optional[str], current_user: User) -> Optional[User]:
    if action == "派发任务":
        testers = db.query(User).filter(User.role == "tester").first()
        return testers
    
    if action == "录入检测数据":
        checkers = db.query(User).filter(User.role == "checker").first()
        return checkers
    
    if action == "复核通过":
        issuers = db.query(User).filter(User.role == "issuer").first()
        return issuers
    
    if action == "退回补正":
        testers = db.query(User).filter(User.role == "tester").first()
        return testers
    
    if action == "补正后重新提交":
        checkers = db.query(User).filter(User.role == "checker").first()
        return checkers
    
    return None


def update_overdue_status(db: Session, report: TestReport) -> None:
    now = datetime.utcnow()
    if report.deadline:
        report.is_overdue = now > report.deadline
        report.is_near_deadline = (report.deadline - now) <= timedelta(days=1) and not report.is_overdue
    db.flush()


def apply_transition(
    db: Session,
    report: TestReport,
    user: User,
    request: StatusTransitionRequest,
    from_status: str,
    merged_data: Dict[str, Any]
) -> TestReport:
    if merged_data and merged_data.get("test_data"):
        report.test_data = merged_data["test_data"]
        report.last_submit_hash = hashlib.sha256(merged_data["test_data"].encode('utf-8')).hexdigest()

    if merged_data and merged_data.get("review_data"):
        report.review_data = merged_data["review_data"]

    if merged_data and merged_data.get("final_evidence"):
        report.final_evidence = merged_data["final_evidence"]

    if request.action == "退回补正":
        report.has_correction = True
        report.correction_count += 1
        report.fail_reason = request.fail_reason
        report.evidence_missing = True

    if request.action == "补正后重新提交":
        report.evidence_missing = False

    next_handler = get_next_handler(db, request.action, request.stage, user)
    if next_handler:
        report.current_handler_id = next_handler.id
    elif request.action == "出具报告":
        report.current_handler_id = None

    to_status = request.to_status
    report.status = to_status
    update_overdue_status(db, report)

    trace = ProcessTrace(
        report_id=report.id,
        operator_id=user.id,
        action=request.action,
        from_status=from_status,
        to_status=to_status,
        stage=request.stage,
        remarks=request.remarks,
        fail_reason=request.fail_reason,
        correction_content=request.correction_content
    )
    db.add(trace)
    db.flush()

    return report


def get_filtered_reports(
    db: Session,
    user: User,
    filters: FilterParams
) -> Tuple[List[TestReport], List[TestReport], List[TestReport]]:
    query = db.query(TestReport)
    
    if not ROLE_PERMISSIONS.get(user.role, {}).get("can_view_all", False):
        query = query.filter(
            (TestReport.creator_id == user.id) | 
            (TestReport.current_handler_id == user.id)
        )
    
    if filters.status:
        query = query.filter(TestReport.status == filters.status)
    
    if filters.test_type:
        query = query.filter(TestReport.test_type == filters.test_type)
    
    if filters.priority:
        query = query.filter(TestReport.priority == filters.priority)
    
    if filters.is_overdue is not None:
        query = query.filter(TestReport.is_overdue == filters.is_overdue)
    
    if filters.evidence_missing is not None:
        query = query.filter(TestReport.evidence_missing == filters.evidence_missing)
    
    if filters.has_correction is not None:
        query = query.filter(TestReport.has_correction == filters.has_correction)
    
    if filters.creator_id:
        query = query.filter(TestReport.creator_id == filters.creator_id)
    
    if filters.current_handler_id:
        query = query.filter(TestReport.current_handler_id == filters.current_handler_id)
    
    if filters.keyword:
        keyword = f"%{filters.keyword}%"
        query = query.filter(
            (TestReport.report_no.like(keyword)) |
            (TestReport.project_name.like(keyword)) |
            (TestReport.sample_no.like(keyword))
        )
    
    reports = query.order_by(TestReport.updated_at.desc()).all()
    
    for report in reports:
        update_overdue_status(db, report)
    db.commit()
    
    pending = [r for r in reports if r.status == "待派发"]
    processing = [r for r in reports if r.status == "处理中"]
    closed = [r for r in reports if r.status == "已关闭"]
    
    return pending, processing, closed


def calculate_statistics(
    pending: List[TestReport],
    processing: List[TestReport],
    closed: List[TestReport]
) -> Dict[str, Any]:
    all_reports = pending + processing + closed
    
    overdue_pending = sum(1 for r in pending if r.is_overdue)
    overdue_processing = sum(1 for r in processing if r.is_overdue)
    near_deadline = sum(1 for r in all_reports if r.is_near_deadline and not r.is_overdue)
    evidence_missing = sum(1 for r in all_reports if r.evidence_missing)
    has_correction = sum(1 for r in all_reports if r.has_correction)
    
    high_priority = sum(1 for r in all_reports if r.priority == "high")
    
    by_type = {}
    for r in all_reports:
        by_type[r.test_type] = by_type.get(r.test_type, 0) + 1
    
    current_stages = {}
    for r in processing:
        stage = get_current_stage(r) or "未知"
        current_stages[stage] = current_stages.get(stage, 0) + 1
    
    return {
        "total": len(all_reports),
        "pending_count": len(pending),
        "processing_count": len(processing),
        "closed_count": len(closed),
        "overdue": {
            "pending": overdue_pending,
            "processing": overdue_processing,
            "total": overdue_pending + overdue_processing
        },
        "near_deadline": near_deadline,
        "evidence_missing": evidence_missing,
        "has_correction": has_correction,
        "high_priority": high_priority,
        "by_type": by_type,
        "current_stages": current_stages
    }


def enrich_report_response(report: TestReport, db: Session) -> Dict[str, Any]:
    creator = db.query(User).filter(User.id == report.creator_id).first()
    handler = None
    if report.current_handler_id:
        handler = db.query(User).filter(User.id == report.current_handler_id).first()
    
    attachments = db.query(Attachment).filter(Attachment.report_id == report.id).all()
    traces = db.query(ProcessTrace).filter(ProcessTrace.report_id == report.id).order_by(ProcessTrace.created_at.asc()).all()
    
    traces_response = []
    for trace in traces:
        operator = db.query(User).filter(User.id == trace.operator_id).first()
        traces_response.append({
            "id": trace.id,
            "report_id": trace.report_id,
            "operator_id": trace.operator_id,
            "operator_name": operator.real_name if operator else "未知",
            "action": trace.action,
            "from_status": trace.from_status,
            "to_status": trace.to_status,
            "stage": trace.stage,
            "remarks": trace.remarks,
            "fail_reason": trace.fail_reason,
            "correction_content": trace.correction_content,
            "created_at": trace.created_at
        })
    
    return {
        "id": report.id,
        "report_no": report.report_no,
        "project_name": report.project_name,
        "sample_no": report.sample_no,
        "test_type": report.test_type,
        "test_items": report.test_items,
        "status": report.status,
        "priority": report.priority,
        "deadline": report.deadline,
        "is_overdue": report.is_overdue,
        "is_near_deadline": report.is_near_deadline,
        "evidence_missing": report.evidence_missing,
        "has_correction": report.has_correction,
        "correction_count": report.correction_count,
        "fail_reason": report.fail_reason,
        "test_data": report.test_data,
        "review_data": report.review_data,
        "final_evidence": report.final_evidence,
        "remarks": report.remarks,
        "creator_id": report.creator_id,
        "creator_name": creator.real_name if creator else "未知",
        "current_handler_id": report.current_handler_id,
        "current_handler_name": handler.real_name if handler else None,
        "current_stage": get_current_stage(report),
        "created_at": report.created_at,
        "updated_at": report.updated_at,
        "attachments": attachments,
        "traces": traces_response
    }


def enrich_report_list_item(report: TestReport, db: Session) -> Dict[str, Any]:
    creator = db.query(User).filter(User.id == report.creator_id).first()
    handler = None
    if report.current_handler_id:
        handler = db.query(User).filter(User.id == report.current_handler_id).first()
    
    return {
        "id": report.id,
        "report_no": report.report_no,
        "project_name": report.project_name,
        "sample_no": report.sample_no,
        "test_type": report.test_type,
        "status": report.status,
        "priority": report.priority,
        "is_overdue": report.is_overdue,
        "is_near_deadline": report.is_near_deadline,
        "evidence_missing": report.evidence_missing,
        "has_correction": report.has_correction,
        "correction_count": report.correction_count,
        "deadline": report.deadline,
        "creator_name": creator.real_name if creator else "未知",
        "current_handler_name": handler.real_name if handler else None,
        "current_stage": get_current_stage(report),
        "created_at": report.created_at,
        "updated_at": report.updated_at
    }


def get_permission_explanation() -> Dict[str, Any]:
    return {
        "workflow": [
            {
                "stage": "登记",
                "role": "采样员",
                "action": "创建检测报告单",
                "description": "采样完成后，采样员登记检测项目信息，提交申请"
            },
            {
                "stage": "派发",
                "role": "检测主管/项目负责人",
                "action": "派发检测任务",
                "description": "检测主管审核申请，派发给实验检测员进行检测"
            },
            {
                "stage": "实验检测",
                "role": "实验检测员",
                "action": "录入检测数据",
                "description": "实验检测员负责入口数据，录入原始检测数据"
            },
            {
                "stage": "数据复核",
                "role": "数据复核员",
                "action": "过程核对",
                "description": "数据复核员负责过程核对，检查数据完整性和准确性"
            },
            {
                "stage": "报告出具",
                "role": "报告出具员",
                "action": "出具正式报告",
                "description": "报告出具员负责最终证据，出具正式检测报告并归档"
            }
        ],
        "why_permission_check": [
            "环境检测数据具有法律效力，必须严格管控数据修改权限",
            "不同岗位人员只能操作职责范围内的环节，确保责任可追溯",
            "防止跨角色操作导致的数据篡改或责任不清",
            "退回补正和重新提交需要拦截，防止重复提交和状态冲突",
            "月底集中处理时，通过权限校验确保处理顺序正确，避免混乱"
        ],
        "permission_matrix": ROLE_PERMISSIONS,
        "status_enum": VALID_STATUSES,
        "stage_enum": list(STAGE_TRANSITIONS.keys()),
        "interception_rules": [
            "退回重新提交时拦截重复提交（基于内容哈希校验）",
            "禁止跨角色操作（如实验员不能直接出具报告）",
            "禁止不符合顺序的状态变更（如跳过复核直接出具报告）",
            "禁止自己复核自己创建的报告单",
            "数据不完整时禁止进入下一阶段"
        ]
    }
