from datetime import date, timedelta
from decimal import Decimal
from django.db.models import Q, Count
from django.utils import timezone
from ninja import Router
from .models import (
    User, Role, AppStatus, ExtensionApplication,
    Attachment, ProcessingRecord, AuditNote, ExceptionReason, ExceptionType,
    DutyQueue, VersionSnapshot, OfflineOnlineConflict, LedgerDifference, ConflictType,
)
from .schemas import (
    ApplicationCreateIn, ApplicationUpdateIn, ApplicationOut, ApplicationListOut,
    WorkflowActionIn, AttachmentOut, AttachmentCreateIn,
    ProcessingRecordOut, AuditNoteOut, AuditNoteCreateIn,
    ExceptionReasonOut, ExceptionReasonCreateIn, ErrorOut,
    RepaymentCalcIn, RepaymentCalcOut, CheckResultOut,
    ConflictOut, LedgerDiffOut, WorkflowErrorOut,
)
from .services import (
    run_all_checks, first_error_message, exception_type_for,
    create_exception_reasons, determine_next_handler,
    get_role_available_actions, get_queue_type,
    save_version_snapshot, snapshot_application, calc_diff,
    calc_deadline, update_overdue_flags, assign_duty_queue,
    complete_duty_queue, VALID_ACTIONS, ACTION_STATUS_MAP,
)

api = Router()


def _get_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return None
    try:
        return User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return None


def _available_actions_labels(user, app):
    labels = {
        "submit": ("提交审核", "信贷员将补正后的申请提交给审核主管"),
        "correct": ("保存补正", "信贷员保存已补正的材料/信息"),
        "review": ("审核通过", "审核主管处理后转复核负责人"),
        "return_correction": ("退回补正", "退回信贷员补正材料"),
        "approve": ("复核归档", "复核负责人确认并办结"),
        "reject": ("驳回", "复核负责人不通过"),
    }
    result = []
    for action in get_role_available_actions(user, app):
        result.append({"action": action, "label": labels.get(action, (action, ""))[0], "description": labels.get(action, (action, ""))[1]})
    return result


def _app_to_out(app, user=None):
    update_overdue_flags(app)
    duty_type = get_queue_type(app, user) if user else ""
    return {
        "id": app.id,
        "application_no": app.application_no,
        "borrower_name": app.borrower_name,
        "borrower_id_no": app.borrower_id_no,
        "loan_contract_no": app.loan_contract_no,
        "original_loan_amount": float(app.original_loan_amount),
        "original_maturity_date": app.original_maturity_date,
        "extension_months": app.extension_months,
        "extension_reason": app.extension_reason,
        "repayment_plan": app.repayment_plan,
        "status": app.status,
        "status_display": app.get_status_display(),
        "version": app.version,
        "current_handler_id": app.current_handler_id,
        "current_handler_name": app.current_handler.display_name if app.current_handler else "",
        "created_by_id": app.created_by_id,
        "created_by_name": app.created_by.display_name if app.created_by else "",
        "import_batch_id": app.import_batch_id,
        "import_batch_no": app.import_batch.batch_no if app.import_batch else "",
        "offline_ledger_ref": app.offline_ledger_ref,
        "deadline_correction": app.deadline_correction,
        "deadline_review": app.deadline_review,
        "deadline_approval": app.deadline_approval,
        "is_overdue": app.is_overdue,
        "overdue_days": app.overdue_days,
        "created_at": app.created_at,
        "updated_at": app.updated_at,
        "completed_at": app.completed_at,
        "attachment_count": app.attachments.count(),
        "evidence_count": app.attachments.filter(is_evidence=True).count(),
        "unresolved_exceptions": app.exception_reasons.filter(is_resolved=False).count(),
        "has_conflict": app.conflicts.filter(resolved=False).exists(),
        "duty_queue_type": duty_type,
        "available_actions": _available_actions_labels(user, app),
    }


def _queue_summary_for(user):
    if not user:
        return {"my_todo": 0, "my_done": 0, "role_todo": 0, "overdue": 0}
    my_todo = ExtensionApplication.objects.filter(
        Q(current_handler=user)
        | Q(created_by=user, status=AppStatus.PENDING_CORRECTION)
    ).exclude(status=AppStatus.COMPLETED).count()
    my_done = ProcessingRecord.objects.filter(
        operator=user,
        to_status=AppStatus.COMPLETED,
    ).count() + ExtensionApplication.objects.filter(
        Q(created_by=user) | Q(current_handler=user),
        status=AppStatus.COMPLETED,
    ).count()
    role_todo = ExtensionApplication.objects.filter(
        current_handler__role=user.role,
    ).exclude(status=AppStatus.COMPLETED).count()
    overdue = ExtensionApplication.objects.filter(
        is_overdue=True,
    ).exclude(status=AppStatus.COMPLETED).count()
    return {"my_todo": my_todo, "my_done": my_done, "role_todo": role_todo, "overdue": overdue}


@api.get("queues/summary")
def queues_summary(request):
    user = _get_user(request)
    return _queue_summary_for(user)


@api.get("", response=ApplicationListOut)
def list_applications(request, status: str = None, borrower_name: str = None,
                      application_no: str = None, loan_contract_no: str = None,
                      created_by: int = None, current_handler: int = None,
                      queue: str = None, page: int = 1, page_size: int = 20):
    user = _get_user(request)
    qs = ExtensionApplication.objects.select_related("current_handler", "created_by", "import_batch").all()

    if queue == "my_todo" and user:
        qs = qs.filter(
            Q(current_handler=user)
            | Q(created_by=user, status=AppStatus.PENDING_CORRECTION)
        ).exclude(status=AppStatus.COMPLETED)
    elif queue == "my_done" and user:
        qs = qs.filter(
            Q(created_by=user) | Q(current_handler=user),
            status=AppStatus.COMPLETED,
        )
    elif queue == "role_todo" and user:
        qs = qs.filter(
            current_handler__role=user.role,
        ).exclude(status=AppStatus.COMPLETED)
    elif queue == "overdue":
        qs = qs.filter(is_overdue=True).exclude(status=AppStatus.COMPLETED)

    if status:
        qs = qs.filter(status=status)
    if borrower_name:
        qs = qs.filter(borrower_name__icontains=borrower_name)
    if application_no:
        qs = qs.filter(application_no__icontains=application_no)
    if loan_contract_no:
        qs = qs.filter(loan_contract_no__icontains=loan_contract_no)
    if created_by:
        qs = qs.filter(created_by_id=created_by)
    if current_handler:
        qs = qs.filter(current_handler_id=current_handler)

    if user and user.role == Role.CREDIT_OFFICER and queue not in ("role_todo", "overdue"):
        qs = qs.filter(Q(created_by=user) | Q(current_handler=user) | Q(status=AppStatus.COMPLETED))

    total = qs.count()
    start = (page - 1) * page_size
    page_items = list(qs[start:start + page_size])
    items = [_app_to_out(a, user) for a in page_items]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "queue_summary": _queue_summary_for(user),
    }


@api.get("{application_id}", response={200: ApplicationOut, 404: ErrorOut})
def get_application(request, application_id: int):
    user = _get_user(request)
    try:
        app = ExtensionApplication.objects.select_related("current_handler", "created_by", "import_batch").get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    return _app_to_out(app, user)


@api.post("{application_id}/check", response={200: CheckResultOut, 404: ErrorOut})
def pre_check(request, application_id: int, action: str, version: int, status: str = ""):
    user = _get_user(request)
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    submitted_version = version
    submitted_status = status
    actual_version = app.version
    actual_status = app.status
    if action not in VALID_ACTIONS.get(user.role if user else "", []):
        return {
            "handler": False, "handler_detail": f"角色无权执行[{action}]",
            "status": True, "status_detail": "",
            "version": True, "version_detail": "",
            "evidence": True, "evidence_detail": "",
            "time_limit": True, "time_limit_detail": "",
            "ledger": True, "ledger_detail": "",
            "submitted_version": submitted_version,
            "submitted_status": submitted_status,
            "actual_version": actual_version,
            "actual_status": actual_status,
        }
    all_pass, check_result, passed, failed = run_all_checks(user, app, action, version)
    result = {
        "handler": check_result["handler"], "handler_detail": check_result["handler_detail"],
        "status": check_result["status"], "status_detail": check_result["status_detail"],
        "version": check_result["version"], "version_detail": check_result["version_detail"],
        "evidence": check_result["evidence"], "evidence_detail": check_result["evidence_detail"],
        "time_limit": check_result["time_limit"], "time_limit_detail": check_result["time_limit_detail"],
        "ledger": check_result["ledger"], "ledger_detail": check_result["ledger_detail"],
        "submitted_version": submitted_version,
        "submitted_status": submitted_status,
        "actual_version": actual_version,
        "actual_status": actual_status,
    }
    if submitted_status and submitted_status != actual_status:
        result["status"] = False
        extra = f"（页面状态[{submitted_status}]与后端[{actual_status}]不一致，请刷新后重试）"
        result["status_detail"] = (result["status_detail"] + extra) if result["status_detail"] else extra
    if submitted_version and submitted_version != actual_version:
        result["version"] = False
        extra = f"（页面版本v{submitted_version}与后端v{actual_version}不一致，请刷新后重试）"
        result["version_detail"] = (result["version_detail"] + extra) if result["version_detail"] else extra
    return result


@api.post("", response={201: ApplicationOut, 400: ErrorOut, 403: ErrorOut})
def create_application(request, payload: ApplicationCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    if user.role not in [Role.CREDIT_OFFICER, Role.REVIEW_SUPERVISOR]:
        return 403, {"detail": "当前角色无权创建申请", "error_type": "permission"}

    if payload.offline_ledger_ref:
        dups = ExtensionApplication.objects.filter(offline_ledger_ref=payload.offline_ledger_ref)
        if dups.exists():
            dup = dups.first()
            OfflineOnlineConflict.objects.create(
                application=dup,
                conflict_type=ConflictType.DUPLICATE_LEDGER,
                offline_ledger_ref=payload.offline_ledger_ref,
                import_batch_no=dup.import_batch.batch_no if dup.import_batch else "",
                offline_snapshot=payload.offline_ledger_snapshot or {"ref": payload.offline_ledger_ref},
                online_snapshot=snapshot_application(dup),
                diff_fields=["offline_ledger_ref"],
            )
            return 400, {
                "detail": f"离线台账引用[{payload.offline_ledger_ref}]已被申请[{dup.application_no}]占用，存在重复回填风险",
                "error_type": "status",
            }

    last_app = ExtensionApplication.objects.order_by("-id").first()
    next_id = (last_app.id + 1) if last_app else 1
    application_no = f"EXT-{date.today().strftime('%Y%m%d')}-{next_id:04d}"
    app = ExtensionApplication.objects.create(
        application_no=application_no,
        borrower_name=payload.borrower_name,
        borrower_id_no=payload.borrower_id_no,
        loan_contract_no=payload.loan_contract_no,
        original_loan_amount=Decimal(str(payload.original_loan_amount)),
        original_maturity_date=payload.original_maturity_date,
        extension_months=payload.extension_months,
        extension_reason=payload.extension_reason,
        repayment_plan=payload.repayment_plan,
        offline_ledger_ref=payload.offline_ledger_ref,
        offline_ledger_snapshot=payload.offline_ledger_snapshot or {},
        import_batch_id=payload.import_batch_id,
        status=AppStatus.PENDING_CORRECTION,
        current_handler=user,
        created_by=user,
        deadline_correction=calc_deadline("submit"),
    )
    save_version_snapshot(app, user)
    ProcessingRecord.objects.create(
        application=app,
        action="create",
        from_status="",
        to_status=AppStatus.PENDING_CORRECTION,
        operator=user,
        operator_role=user.role,
        previous_handler_id=None,
        next_handler_id=user.id,
        version_before=1,
        version_after=1,
        remark="创建展期申请",
        diff_snapshot={},
        check_items_passed={"status": "新建"},
        check_items_failed={},
    )
    assign_duty_queue(user, app, "my_todo")
    return 201, _app_to_out(app, user)


@api.put("{application_id}", response={200: ApplicationOut, 400: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: ErrorOut})
def update_application(request, application_id: int, payload: ApplicationUpdateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    if app.version != payload.version:
        return 409, {"detail": f"版本冲突: 当前版本{app.version}，提交版本{payload.version}", "error_type": "status"}
    if user.role not in [Role.CREDIT_OFFICER, Role.REVIEW_SUPERVISOR]:
        return 403, {"detail": "当前角色无权修改申请", "error_type": "permission"}
    if app.status == AppStatus.COMPLETED:
        return 400, {"detail": "已办结申请禁止修改", "error_type": "status"}

    old_snapshot = snapshot_application(app)
    update_fields = {}
    for field in ["borrower_name", "borrower_id_no", "loan_contract_no",
                   "original_loan_amount", "original_maturity_date",
                   "extension_months", "extension_reason", "repayment_plan",
                   "offline_ledger_ref"]:
        val = getattr(payload, field, None)
        if val is not None:
            if field == "original_loan_amount":
                update_fields[field] = Decimal(str(val))
            else:
                update_fields[field] = val
    for k, v in update_fields.items():
        setattr(app, k, v)
    app.version += 1
    app.save()
    save_version_snapshot(app, user)
    diff = calc_diff(old_snapshot, snapshot_application(app))
    ProcessingRecord.objects.create(
        application=app,
        action="update",
        from_status=app.status,
        to_status=app.status,
        operator=user,
        operator_role=user.role,
        previous_handler_id=app.current_handler_id,
        next_handler_id=app.current_handler_id,
        version_before=app.version - 1,
        version_after=app.version,
        remark="修改申请信息",
        diff_snapshot=diff,
        check_items_passed={"version": f"v{app.version - 1} -> v{app.version}"},
        check_items_failed={},
    )
    return _app_to_out(app, user)


@api.post("{application_id}/workflow", response={200: ApplicationOut, 400: WorkflowErrorOut, 403: WorkflowErrorOut, 404: ErrorOut, 409: WorkflowErrorOut})
def workflow_action(request, application_id: int, payload: WorkflowActionIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}

    submitted_version = payload.version
    submitted_status = payload.status or ""
    actual_version = app.version
    actual_status = app.status

    action = payload.action
    if action not in VALID_ACTIONS.get(user.role, []):
        return 403, {"detail": f"角色[{user.get_role_display()}]无权执行[{action}]操作", "error_type": "permission"}
    if action not in ACTION_STATUS_MAP:
        return 400, {"detail": f"无效操作: {action}", "error_type": "status"}

    all_pass, check_result, passed, failed = run_all_checks(user, app, action, submitted_version)
    if submitted_status and submitted_status != actual_status:
        all_pass = False
        extra = f"页面状态[{submitted_status}]与后端实际[{actual_status}]不一致，请刷新后重试"
        failed["status"] = extra + ("; " + failed["status"] if failed.get("status") else "")
        check_result["status"] = False
        check_result["status_detail"] = (check_result["status_detail"] + "; " if check_result.get("status_detail") else "") + extra
    if submitted_version and submitted_version != actual_version:
        all_pass = False
        extra = f"页面版本v{submitted_version}与后端实际v{actual_version}不一致，请刷新后重试"
        failed["version"] = extra + ("; " + failed["version"] if failed.get("version") else "")
        check_result["version"] = False
        check_result["version_detail"] = (check_result["version_detail"] + "; " if check_result.get("version_detail") else "") + extra

    check_result_out = dict(check_result)
    check_result_out["submitted_version"] = submitted_version
    check_result_out["submitted_status"] = submitted_status
    check_result_out["actual_version"] = actual_version
    check_result_out["actual_status"] = actual_status

    if not all_pass:
        create_exception_reasons(app, failed, user)
        err_msg = first_error_message(failed)
        err_type = "permission" if "handler" in failed else (
            "status" if "status" in failed or "version" in failed or "ledger" in failed else (
                "time_limit" if "time_limit" in failed else "material"
            )
        )
        ProcessingRecord.objects.create(
            application=app,
            action=f"reject_{action}",
            from_status=app.status,
            to_status=app.status,
            operator=user,
            operator_role=user.role,
            previous_handler_id=app.current_handler_id,
            next_handler_id=app.current_handler_id,
            version_before=app.version,
            version_after=app.version,
            submitted_version=submitted_version,
            submitted_status=submitted_status,
            actual_version=actual_version,
            actual_status=actual_status,
            conflict_reason={
                "failed": failed,
                "submitted_version": submitted_version,
                "submitted_status": submitted_status,
                "actual_version": actual_version,
                "actual_status": actual_status,
            },
            remark=payload.remark or f"操作[{action}]校验未通过",
            diff_snapshot={},
            check_items_passed=passed,
            check_items_failed=failed,
        )
        mat_errs = []
        perm_errs = []
        tl_errs = []
        st_errs = []
        for k, v in failed.items():
            et = exception_type_for(k)
            item = {"check_key": k, "detail": v, "field": ""}
            if et == "material":
                mat_errs.append(item)
            elif et == "permission":
                perm_errs.append(item)
            elif et == "time_limit":
                tl_errs.append(item)
            else:
                st_errs.append(item)
        code = 409 if "version" in failed else (403 if "handler" in failed else 400)
        return code, {
            "detail": err_msg,
            "error_type": err_type,
            "check": check_result_out,
            "material_errors": mat_errs,
            "permission_errors": perm_errs,
            "time_limit_errors": tl_errs,
            "status_errors": st_errs,
        }

    expected_from, to_status = ACTION_STATUS_MAP[action]
    old_snapshot = snapshot_application(app)
    from_status = app.status
    version_before = app.version

    app.status = to_status
    prev_handler_id = app.current_handler_id
    next_handler = determine_next_handler(action, app, user)
    if action == "approve":
        pass
    else:
        app.current_handler = next_handler

    if action == "submit":
        app.deadline_review = calc_deadline("review")
    elif action == "correct":
        app.deadline_correction = calc_deadline("correct")
    elif action == "review":
        app.deadline_approval = calc_deadline("approve")
    elif action == "return_correction":
        app.deadline_correction = calc_deadline("correct")
    elif action == "approve":
        app.completed_at = timezone.now()
        app.last_approved_by = user
    elif action == "reject":
        app.deadline_correction = calc_deadline("correct")

    app.version += 1
    update_overdue_flags(app)
    app.save()
    save_version_snapshot(app, user)

    ProcessingRecord.objects.create(
        application=app,
        action=action,
        from_status=from_status,
        to_status=to_status,
        operator=user,
        operator_role=user.role,
        previous_handler_id=prev_handler_id,
        next_handler_id=next_handler.id if next_handler else None,
        version_before=version_before,
        version_after=app.version,
        submitted_version=submitted_version,
        submitted_status=submitted_status,
        actual_version=actual_version,
        actual_status=actual_status,
        conflict_reason={
            "failed": {},
            "submitted_version": submitted_version,
            "submitted_status": submitted_status,
            "actual_version": actual_version,
            "actual_status": actual_status,
        },
        remark=payload.remark or f"{user.get_role_display()}执行{action}",
        diff_snapshot=calc_diff(old_snapshot, snapshot_application(app)),
        check_items_passed=passed,
        check_items_failed={},
    )

    if prev_handler_id:
        try:
            prev_user = User.objects.get(id=prev_handler_id)
            complete_duty_queue(prev_user, app)
        except User.DoesNotExist:
            pass
    if action == "approve":
        for du in User.objects.all():
            complete_duty_queue(du, app)
    elif next_handler and next_handler.id != user.id:
        assign_duty_queue(next_handler, app, "my_todo")

    return _app_to_out(app, user)


@api.get("{application_id}/attachments", response=list[AttachmentOut])
def list_attachments(request, application_id: int):
    attachments = Attachment.objects.filter(application_id=application_id)
    return [
        {
            "id": a.id,
            "file_name": a.file_name,
            "file_type": a.file_type,
            "file_size": a.file_size,
            "uploaded_by_name": a.uploaded_by.display_name if a.uploaded_by else "",
            "uploaded_at": a.uploaded_at,
            "is_evidence": a.is_evidence,
            "evidence_type": a.evidence_type,
            "description": a.description,
            "content_hash": a.content_hash,
        }
        for a in attachments
    ]


@api.post("{application_id}/attachments", response={201: AttachmentOut, 403: ErrorOut, 404: ErrorOut})
def create_attachment(request, application_id: int, payload: AttachmentCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    if app.status == AppStatus.COMPLETED:
        return 400, {"detail": "已办结申请禁止新增附件", "error_type": "status"}
    a = Attachment.objects.create(
        application=app,
        file_name=payload.file_name,
        file_type=payload.file_type,
        file_size=payload.file_size,
        uploaded_by=user,
        is_evidence=payload.is_evidence,
        evidence_type=payload.evidence_type,
        description=payload.description,
        content_hash=payload.content_hash,
    )
    ProcessingRecord.objects.create(
        application=app,
        action="attach_add",
        from_status=app.status,
        to_status=app.status,
        operator=user,
        operator_role=user.role,
        previous_handler_id=app.current_handler_id,
        next_handler_id=app.current_handler_id,
        version_before=app.version,
        version_after=app.version,
        remark=f"新增附件: {payload.file_name} (证据: {'是' if payload.is_evidence else '否'})",
        check_items_passed={"evidence_type": payload.evidence_type or "一般附件"},
        check_items_failed={},
    )
    return 201, {
        "id": a.id,
        "file_name": a.file_name,
        "file_type": a.file_type,
        "file_size": a.file_size,
        "uploaded_by_name": user.display_name,
        "uploaded_at": a.uploaded_at,
        "is_evidence": a.is_evidence,
        "evidence_type": a.evidence_type,
        "description": a.description,
        "content_hash": a.content_hash,
    }


@api.delete("{application_id}/attachments/{attachment_id}", response={200: dict, 403: ErrorOut, 404: ErrorOut})
def delete_attachment(request, application_id: int, attachment_id: int):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        a = Attachment.objects.get(id=attachment_id, application_id=application_id)
    except Attachment.DoesNotExist:
        return 404, {"detail": "附件不存在", "error_type": "status"}
    if user.role not in [Role.CREDIT_OFFICER, Role.REVIEW_SUPERVISOR]:
        return 403, {"detail": "当前角色无权删除附件", "error_type": "permission"}
    if a.application.status == AppStatus.COMPLETED:
        return 400, {"detail": "已办结申请禁止删除附件", "error_type": "status"}
    a.delete()
    return {"detail": "删除成功"}


@api.get("{application_id}/records", response=list[ProcessingRecordOut])
def list_processing_records(request, application_id: int):
    records = ProcessingRecord.objects.filter(application_id=application_id).select_related("operator")
    out = []
    user_cache = {}
    for r in records:
        prev_name = ""
        if r.previous_handler_id:
            if r.previous_handler_id not in user_cache:
                try:
                    user_cache[r.previous_handler_id] = User.objects.get(id=r.previous_handler_id).display_name
                except User.DoesNotExist:
                    user_cache[r.previous_handler_id] = ""
            prev_name = user_cache[r.previous_handler_id]
        next_name = ""
        if r.next_handler_id:
            if r.next_handler_id not in user_cache:
                try:
                    user_cache[r.next_handler_id] = User.objects.get(id=r.next_handler_id).display_name
                except User.DoesNotExist:
                    user_cache[r.next_handler_id] = ""
            next_name = user_cache[r.next_handler_id]
        out.append({
            "id": r.id,
            "action": r.action,
            "from_status": r.from_status,
            "to_status": r.to_status,
            "operator_name": r.operator.display_name if r.operator else "",
            "operator_role": r.operator_role,
            "previous_handler_name": prev_name,
            "next_handler_name": next_name,
            "version_before": r.version_before,
            "version_after": r.version_after,
            "submitted_version": r.submitted_version or 0,
            "submitted_status": r.submitted_status or "",
            "actual_version": r.actual_version or 0,
            "actual_status": r.actual_status or "",
            "conflict_reason": r.conflict_reason or {},
            "retry_of_id": r.retry_of_id,
            "remark": r.remark,
            "diff_snapshot": r.diff_snapshot or {},
            "check_items_passed": r.check_items_passed or {},
            "check_items_failed": r.check_items_failed or {},
            "created_at": r.created_at,
        })
    return out


@api.get("{application_id}/audit-notes", response=list[AuditNoteOut])
def list_audit_notes(request, application_id: int):
    notes = AuditNote.objects.filter(application_id=application_id)
    return [
        {
            "id": n.id,
            "note_type": n.note_type,
            "action": n.action or "",
            "content": n.content,
            "author_name": n.author.display_name if n.author else "",
            "version_tag": n.version_tag,
            "submitted_version": n.submitted_version or 0,
            "submitted_status": n.submitted_status or "",
            "actual_version": n.actual_version or 0,
            "actual_status": n.actual_status or "",
            "conflict_reason": n.conflict_reason or {},
            "retry_of_id": n.retry_of_id,
            "created_at": n.created_at,
        }
        for n in notes
    ]


@api.post("{application_id}/audit-notes", response={201: AuditNoteOut, 403: ErrorOut, 404: ErrorOut})
def create_audit_note(request, application_id: int, payload: AuditNoteCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    n = AuditNote.objects.create(
        application_id=application_id,
        note_type=payload.note_type,
        content=payload.content,
        author=user,
        version_tag=app.version,
    )
    return 201, {
        "id": n.id,
        "note_type": n.note_type,
        "action": n.action or "",
        "content": n.content,
        "author_name": user.display_name,
        "version_tag": n.version_tag,
        "submitted_version": n.submitted_version or 0,
        "submitted_status": n.submitted_status or "",
        "actual_version": n.actual_version or 0,
        "actual_status": n.actual_status or "",
        "conflict_reason": n.conflict_reason or {},
        "retry_of_id": n.retry_of_id,
        "created_at": n.created_at,
    }


@api.get("{application_id}/exceptions", response=list[ExceptionReasonOut])
def list_exceptions(request, application_id: int):
    exceptions = ExceptionReason.objects.filter(application_id=application_id)
    return [
        {
            "id": e.id,
            "exception_type": e.exception_type,
            "exception_type_display": e.get_exception_type_display(),
            "detail": e.detail,
            "field_name": e.field_name,
            "check_value": e.check_value or {},
            "is_resolved": e.is_resolved,
            "resolved_by_name": e.resolved_by.display_name if e.resolved_by else "",
            "resolved_at": e.resolved_at,
            "created_at": e.created_at,
        }
        for e in exceptions
    ]


@api.post("{application_id}/exceptions", response={201: ExceptionReasonOut, 403: ErrorOut, 404: ErrorOut})
def create_exception(request, application_id: int, payload: ExceptionReasonCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    e = ExceptionReason.objects.create(
        application_id=application_id,
        exception_type=payload.exception_type,
        detail=payload.detail,
        field_name=payload.field_name,
    )
    return 201, {
        "id": e.id,
        "exception_type": e.exception_type,
        "exception_type_display": e.get_exception_type_display(),
        "detail": e.detail,
        "field_name": e.field_name,
        "check_value": e.check_value or {},
        "is_resolved": e.is_resolved,
        "resolved_by_name": "",
        "resolved_at": None,
        "created_at": e.created_at,
    }


@api.post("{application_id}/exceptions/{exception_id}/resolve", response={200: ExceptionReasonOut, 403: ErrorOut, 404: ErrorOut, 400: ErrorOut})
def resolve_exception(request, application_id: int, exception_id: int):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        e = ExceptionReason.objects.get(id=exception_id, application_id=application_id)
    except ExceptionReason.DoesNotExist:
        return 404, {"detail": "异常记录不存在", "error_type": "status"}
    if e.is_resolved:
        return 400, {"detail": "异常已解决，请勿重复操作", "error_type": "status"}
    e.is_resolved = True
    e.resolved_by = user
    e.resolved_at = timezone.now()
    e.save()
    return {
        "id": e.id,
        "exception_type": e.exception_type,
        "exception_type_display": e.get_exception_type_display(),
        "detail": e.detail,
        "field_name": e.field_name,
        "check_value": e.check_value or {},
        "is_resolved": e.is_resolved,
        "resolved_by_name": user.display_name,
        "resolved_at": e.resolved_at,
        "created_at": e.created_at,
    }


@api.get("{application_id}/conflicts", response=list[ConflictOut])
def list_conflicts(request, application_id: int):
    conflicts = OfflineOnlineConflict.objects.filter(application_id=application_id)
    return [
        {
            "id": c.id,
            "application_id": c.application_id,
            "application_no": c.application.application_no if c.application else "",
            "conflict_type": c.conflict_type,
            "conflict_type_display": c.get_conflict_type_display(),
            "offline_ledger_ref": c.offline_ledger_ref,
            "import_batch_no": c.import_batch_no,
            "diff_fields": c.diff_fields or [],
            "resolved": c.resolved,
            "created_at": c.created_at,
        }
        for c in conflicts
    ]


@api.get("{application_id}/ledger-diffs", response=list[LedgerDiffOut])
def list_ledger_diffs(request, application_id: int):
    diffs = LedgerDifference.objects.filter(application_id=application_id)
    return [
        {
            "id": d.id,
            "application_id": d.application_id,
            "application_no": d.application.application_no if d.application else "",
            "offline_ledger_ref": d.offline_ledger_ref,
            "field_name": d.field_name,
            "offline_value": d.offline_value,
            "online_value": d.online_value,
            "severity": d.severity,
            "resolved": d.resolved,
            "created_at": d.created_at,
        }
        for d in diffs
    ]


@api.post("repayment-calc", response=RepaymentCalcOut)
def calc_repayment(request, payload: RepaymentCalcIn):
    extended_date = payload.original_maturity_date + timedelta(days=payload.extension_months * 30)
    months_diff = (extended_date.year - payload.original_maturity_date.year) * 12 + (extended_date.month - payload.original_maturity_date.month)
    estimated_interest = payload.original_loan_amount * (payload.annual_rate / 100) * (months_diff / 12)
    total = payload.original_loan_amount + estimated_interest
    return {
        "original_principal": payload.original_loan_amount,
        "extended_maturity_date": extended_date,
        "extension_months": payload.extension_months,
        "estimated_interest": round(estimated_interest, 2),
        "total_repayment": round(total, 2),
    }
