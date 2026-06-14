from datetime import timedelta
from django.utils import timezone
from .models import (
    User, Role, AppStatus, ExtensionApplication,
    ExceptionReason, ExceptionType, DutyQueue, VersionSnapshot,
    OfflineOnlineConflict, ConflictType, LedgerDifference,
)


DEADLINE_DAYS = {
    "submit": 7,
    "correct": 5,
    "review": 3,
    "return_correction": 5,
    "approve": 3,
    "reject": 3,
}

VALID_ACTIONS = {
    "credit_officer": ["submit", "correct"],
    "review_supervisor": ["review", "return_correction"],
    "review_manager": ["approve", "reject", "return_correction"],
}

VALID_BATCH_ACTIONS = {
    "credit_officer": ["submit", "correct"],
    "review_supervisor": ["review", "return_correction"],
    "review_manager": ["approve", "reject", "return_correction"],
}

ACTION_STATUS_MAP = {
    "submit": (AppStatus.PENDING_CORRECTION, AppStatus.UNDER_REVIEW),
    "correct": (AppStatus.PENDING_CORRECTION, AppStatus.PENDING_CORRECTION),
    "review": (AppStatus.UNDER_REVIEW, AppStatus.UNDER_REVIEW),
    "return_correction": (AppStatus.UNDER_REVIEW, AppStatus.PENDING_CORRECTION),
    "approve": (AppStatus.UNDER_REVIEW, AppStatus.COMPLETED),
    "reject": (AppStatus.UNDER_REVIEW, AppStatus.PENDING_CORRECTION),
}

REQUIRED_EVIDENCE_TYPES = {
    "submit": ["loan_contract", "repayment_plan", "borrower_statement"],
}


def _role_label(role_val):
    return dict(Role.choices).get(role_val, role_val)


def _status_label(status_val):
    return dict(AppStatus.choices).get(status_val, status_val)


def calc_deadline(action, base_time=None):
    base = base_time or timezone.now()
    days = DEADLINE_DAYS.get(action, 7)
    return base + timedelta(days=days)


def calc_overdue(app):
    now = timezone.now()
    is_od = False
    od_days = 0
    deadline = None
    if app.status == AppStatus.PENDING_CORRECTION:
        deadline = app.deadline_correction
    elif app.status == AppStatus.UNDER_REVIEW:
        deadline = app.deadline_review or app.deadline_approval
    if deadline:
        delta = (now - deadline).days
        if delta > 0:
            is_od = True
            od_days = delta
    return is_od, od_days


def update_overdue_flags(app):
    is_od, od_days = calc_overdue(app)
    app.is_overdue = is_od
    app.overdue_days = od_days
    return app


def snapshot_application(app):
    return {
        "id": app.id,
        "application_no": app.application_no,
        "borrower_name": app.borrower_name,
        "borrower_id_no": app.borrower_id_no,
        "loan_contract_no": app.loan_contract_no,
        "original_loan_amount": float(app.original_loan_amount),
        "original_maturity_date": str(app.original_maturity_date) if app.original_maturity_date else None,
        "extension_months": app.extension_months,
        "extension_reason": app.extension_reason,
        "repayment_plan": app.repayment_plan,
        "status": app.status,
        "version": app.version,
        "current_handler_id": app.current_handler_id,
        "offline_ledger_ref": app.offline_ledger_ref,
    }


def save_version_snapshot(app, operator=None):
    try:
        VersionSnapshot.objects.create(
            application=app,
            version=app.version,
            snapshot=snapshot_application(app),
            created_by=operator,
        )
    except Exception:
        pass


def calc_diff(old_snapshot, new_snapshot):
    diff = {}
    for k in set(list(old_snapshot.keys()) + list(new_snapshot.keys())):
        ov = old_snapshot.get(k)
        nv = new_snapshot.get(k)
        if ov != nv:
            diff[k] = {"old": ov, "new": nv}
    return diff


def check_handler(user, app, action=None):
    if not user:
        return False, "未登录用户"
    if not app.current_handler:
        return True, ""
    if app.current_handler_id == user.id:
        return True, ""
    if action == "approve":
        return False, f"复核归档必须由当前处理人[{app.current_handler.display_name or app.current_handler.username}]操作，不允许交叉办理"
    if user.role == Role.REVIEW_SUPERVISOR and app.current_handler.role == Role.REVIEW_SUPERVISOR:
        return True, "同岗位审核主管可交叉处理"
    if user.role == Role.REVIEW_MANAGER and app.current_handler.role == Role.REVIEW_MANAGER:
        return True, "同岗位复核负责人可交叉处理"
    return False, f"当前处理人为[{app.current_handler.display_name or app.current_handler.username}]，非当前操作人"


def check_status(app, action):
    expected = ACTION_STATUS_MAP.get(action, (None, None))[0]
    if expected is None:
        return False, f"无效操作: {action}"
    if app.status == expected:
        return True, ""
    return False, f"状态冲突: 当前[{_status_label(app.status)}]，操作要求[{_status_label(expected)}]"


def check_version(app, submitted_version):
    if app.version == submitted_version:
        return True, ""
    return False, f"版本冲突: 当前版本v{app.version}，提交版本v{submitted_version}"


def check_evidence(app, action):
    if action in ("submit", "correct", "approve"):
        evidence_count = app.attachments.filter(is_evidence=True).count()
        if evidence_count == 0:
            return False, "缺少必填证据材料，至少需1份证据附件"
    if action == "submit":
        evidence_types = list(set(app.attachments.filter(is_evidence=True).values_list("evidence_type", flat=True)))
        required = REQUIRED_EVIDENCE_TYPES.get("submit", [])
        missing = []
        for req in required:
            if not any(req in (et or "") for et in evidence_types):
                missing.append(req)
        if missing:
            return False, f"证据类型不完整，缺少: {', '.join(missing)}"
    return True, ""


def check_time_limit(app, action):
    is_od, od_days = calc_overdue(app)
    if is_od:
        return False, f"已超时{od_days}天，请先处理时限问题后再操作"
    if action in ("submit", "approve"):
        if not app.original_maturity_date:
            return True, ""
        today = timezone.localdate()
        maturity = app.original_maturity_date
        extended = maturity + timedelta(days=app.extension_months * 30)
        if extended < today:
            return False, f"展期后到期日{extended.isoformat()}早于今日{today.isoformat()}，已超出展期时限范围"
    return True, ""


def check_ledger(app):
    if not app.offline_ledger_ref:
        return True, ""
    blocking_conflicts = OfflineOnlineConflict.objects.filter(
        offline_ledger_ref=app.offline_ledger_ref,
        resolved=False,
    ).exclude(conflict_type=ConflictType.OFFLINE_ONLINE)
    if blocking_conflicts.exists():
        c = blocking_conflicts.first()
        return False, (f"离线台账引用[{app.offline_ledger_ref}]存在未解决阻断冲突: "
                       f"类型{dict(ConflictType.choices).get(c.conflict_type, c.conflict_type)}，"
                       f"差异字段{', '.join(c.diff_fields)}")
    dups = ExtensionApplication.objects.filter(
        offline_ledger_ref=app.offline_ledger_ref,
    ).exclude(id=app.id)
    if dups.exists():
        dup = dups.first()
        return False, f"离线台账引用[{app.offline_ledger_ref}]已被申请{dup.application_no}占用，存在重复回填风险"
    return True, ""


def run_all_checks(user, app, action, submitted_version):
    result = {
        "handler": True, "handler_detail": "",
        "status": True, "status_detail": "",
        "version": True, "version_detail": "",
        "evidence": True, "evidence_detail": "",
        "time_limit": True, "time_limit_detail": "",
        "ledger": True, "ledger_detail": "",
    }
    ok, detail = check_handler(user, app, action)
    result["handler"] = ok
    result["handler_detail"] = detail
    ok, detail = check_status(app, action)
    result["status"] = ok
    result["status_detail"] = detail
    ok, detail = check_version(app, submitted_version)
    result["version"] = ok
    result["version_detail"] = detail
    ok, detail = check_evidence(app, action)
    result["evidence"] = ok
    result["evidence_detail"] = detail
    ok, detail = check_time_limit(app, action)
    result["time_limit"] = ok
    result["time_limit_detail"] = detail
    ok, detail = check_ledger(app)
    result["ledger"] = ok
    result["ledger_detail"] = detail
    all_pass = all(result[k] for k in ["handler", "status", "version", "evidence", "time_limit", "ledger"])
    failed = {}
    for key in ("handler", "status", "version", "evidence", "time_limit", "ledger"):
        if not result[key]:
            failed[key] = result[f"{key}_detail"]
    passed = {}
    for key in ("handler", "status", "version", "evidence", "time_limit", "ledger"):
        if result[key]:
            passed[key] = result[f"{key}_detail"] or "通过"
    return all_pass, result, passed, failed


def first_error_message(failed):
    priority = ["status", "version", "handler", "time_limit", "ledger", "evidence"]
    for key in priority:
        if key in failed:
            return failed[key]
    return list(failed.values())[0] if failed else ""


def exception_type_for(key):
    return {
        "handler": ExceptionType.PERMISSION,
        "status": ExceptionType.STATUS,
        "version": ExceptionType.STATUS,
        "evidence": ExceptionType.MATERIAL,
        "time_limit": ExceptionType.TIME_LIMIT,
        "ledger": ExceptionType.STATUS,
    }.get(key, ExceptionType.STATUS)


def create_exception_reasons(app, failed_items, operator=None):
    exceptions = []
    for key, detail in failed_items.items():
        exceptions.append(ExceptionReason.objects.create(
            application=app,
            exception_type=exception_type_for(key),
            detail=detail,
            field_name=key,
            check_value={"check_point": key, "detail": detail},
        ))
    return exceptions


def determine_next_handler(action, app, current_user):
    if action in ("return_correction", "reject"):
        return app.created_by
    if action == "submit":
        return User.objects.filter(role=Role.REVIEW_SUPERVISOR).first()
    if action == "review":
        return User.objects.filter(role=Role.REVIEW_MANAGER).first()
    if action == "correct":
        return current_user
    if action == "approve":
        return None
    return current_user


def get_role_available_actions(user, app):
    if not user:
        return []
    actions = []
    role_actions = VALID_ACTIONS.get(user.role, [])
    for action in role_actions:
        expected_from = ACTION_STATUS_MAP.get(action, (None, None))[0]
        if expected_from and app.status == expected_from:
            actions.append(action)
    return actions


def get_queue_type(app, user):
    if not user:
        return ""
    if app.status == AppStatus.COMPLETED:
        if app.created_by_id == user.id:
            return "my_done"
        if app.current_handler_id == user.id:
            return "my_done"
        return ""
    if app.current_handler_id == user.id:
        return "my_todo"
    if app.current_handler and app.current_handler.role == user.role:
        return "role_todo"
    if app.created_by_id == user.id and app.status == AppStatus.PENDING_CORRECTION:
        return "my_todo"
    return ""


def assign_duty_queue(user, app, queue_type):
    try:
        DutyQueue.objects.create(
            user=user,
            application=app,
            queue_type=queue_type,
            status_at_queue=app.status,
            role_at_queue=user.role if user else "",
        )
    except Exception:
        pass


def complete_duty_queue(user, app):
    try:
        entries = DutyQueue.objects.filter(
            application=app,
            user=user,
            completed_at__isnull=True,
        )
        for entry in entries:
            entry.completed_at = timezone.now()
            entry.save()
    except Exception:
        pass
