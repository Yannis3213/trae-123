from datetime import date, timedelta
from decimal import Decimal
from django.db.models import Q
from ninja import Router
from .models import (
    User, Role, AppStatus, ExtensionApplication,
    Attachment, ProcessingRecord, AuditNote, ExceptionReason, ExceptionType,
)
from .schemas import (
    ApplicationCreateIn, ApplicationUpdateIn, ApplicationOut, ApplicationListOut,
    ApplicationFilterIn, WorkflowActionIn, AttachmentOut, AttachmentCreateIn,
    ProcessingRecordOut, AuditNoteOut, AuditNoteCreateIn,
    ExceptionReasonOut, ExceptionReasonCreateIn, ErrorOut,
    RepaymentCalcIn, RepaymentCalcOut,
)

api = Router()

VALID_ACTIONS = {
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

ROLE_NEXT_HANDLER = {
    "submit": "review_supervisor",
    "correct": "credit_officer",
    "review": "review_supervisor",
    "return_correction": "credit_officer",
    "approve": "review_manager",
    "reject": "credit_officer",
}


def _get_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return None
    try:
        return User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return None


def _app_to_out(app):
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
        "created_at": app.created_at,
        "updated_at": app.updated_at,
        "attachment_count": app.attachments.count(),
        "evidence_count": app.attachments.filter(is_evidence=True).count(),
    }


@api.get("", response=ApplicationListOut)
def list_applications(request, status: str = None, borrower_name: str = None,
                      application_no: str = None, loan_contract_no: str = None,
                      created_by: int = None, current_handler: int = None,
                      page: int = 1, page_size: int = 20):
    user = _get_user(request)
    qs = ExtensionApplication.objects.all()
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
    if user and user.role == Role.CREDIT_OFFICER:
        qs = qs.filter(Q(created_by=user) | Q(current_handler=user))
    total = qs.count()
    start = (page - 1) * page_size
    items = [_app_to_out(a) for a in qs[start:start + page_size]]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@api.get("{application_id}", response={200: ApplicationOut, 404: ErrorOut})
def get_application(request, application_id: int):
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    return _app_to_out(app)


@api.post("", response={201: ApplicationOut, 400: ErrorOut, 403: ErrorOut})
def create_application(request, payload: ApplicationCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    if user.role not in [Role.CREDIT_OFFICER, Role.REVIEW_SUPERVISOR]:
        return 403, {"detail": "当前角色无权创建申请", "error_type": "permission"}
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
        import_batch_id=payload.import_batch_id,
        status=AppStatus.PENDING_CORRECTION,
        current_handler=user,
        created_by=user,
    )
    ProcessingRecord.objects.create(
        application=app,
        action="create",
        from_status="",
        to_status=AppStatus.PENDING_CORRECTION,
        operator=user,
        operator_role=user.role,
        remark="创建展期申请",
    )
    return 201, _app_to_out(app)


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
    if app.status not in [AppStatus.PENDING_CORRECTION, AppStatus.UNDER_REVIEW]:
        return 400, {"detail": "当前状态不允许修改", "error_type": "status"}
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
    ProcessingRecord.objects.create(
        application=app,
        action="update",
        from_status=app.status,
        to_status=app.status,
        operator=user,
        operator_role=user.role,
        remark="修改申请信息",
    )
    return _app_to_out(app)


@api.post("{application_id}/workflow", response={200: ApplicationOut, 400: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: ErrorOut})
def workflow_action(request, application_id: int, payload: WorkflowActionIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        app = ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    if app.version != payload.version:
        return 409, {"detail": f"版本冲突: 当前版本{app.version}，提交版本{payload.version}", "error_type": "status"}
    action = payload.action
    if action not in VALID_ACTIONS.get(user.role, []):
        return 403, {"detail": f"角色[{user.get_role_display()}]无权执行[{action}]操作", "error_type": "permission"}
    if action not in ACTION_STATUS_MAP:
        return 400, {"detail": f"无效操作: {action}", "error_type": "status"}
    expected_from_status, to_status = ACTION_STATUS_MAP[action]
    if app.status != expected_from_status:
        return 400, {"detail": f"状态冲突: 当前[{app.get_status_display()}]，操作要求[{dict(AppStatus.choices).get(expected_from_status, expected_from_status)}]", "error_type": "status"}
    if action == "submit":
        evidence_count = app.attachments.filter(is_evidence=True).count()
        if evidence_count == 0:
            ExceptionReason.objects.create(
                application=app,
                exception_type=ExceptionType.MATERIAL,
                detail="提交时缺少必填证据材料",
            )
            return 400, {"detail": "缺少必填证据材料，无法提交", "error_type": "material"}
    from_status = app.status
    app.status = to_status
    if action in ["return_correction", "reject"]:
        next_handler = app.created_by
    elif action == "submit":
        next_handler = User.objects.filter(role=Role.REVIEW_SUPERVISOR).first()
    elif action == "approve":
        next_handler = User.objects.filter(role=Role.REVIEW_MANAGER).first()
    else:
        next_handler = user
    app.current_handler = next_handler
    app.version += 1
    app.save()
    ProcessingRecord.objects.create(
        application=app,
        action=action,
        from_status=from_status,
        to_status=to_status,
        operator=user,
        operator_role=user.role,
        remark=payload.remark or f"{user.get_role_display()}执行{action}",
    )
    return _app_to_out(app)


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
            "description": a.description,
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
    a = Attachment.objects.create(
        application=app,
        file_name=payload.file_name,
        file_type=payload.file_type,
        file_size=payload.file_size,
        uploaded_by=user,
        is_evidence=payload.is_evidence,
        description=payload.description,
    )
    return 201, {
        "id": a.id,
        "file_name": a.file_name,
        "file_type": a.file_type,
        "file_size": a.file_size,
        "uploaded_by_name": user.display_name,
        "uploaded_at": a.uploaded_at,
        "is_evidence": a.is_evidence,
        "description": a.description,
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
    a.delete()
    return {"detail": "删除成功"}


@api.get("{application_id}/records", response=list[ProcessingRecordOut])
def list_processing_records(request, application_id: int):
    records = ProcessingRecord.objects.filter(application_id=application_id)
    return [
        {
            "id": r.id,
            "action": r.action,
            "from_status": r.from_status,
            "to_status": r.to_status,
            "operator_name": r.operator.display_name if r.operator else "",
            "operator_role": r.operator_role,
            "remark": r.remark,
            "created_at": r.created_at,
        }
        for r in records
    ]


@api.get("{application_id}/audit-notes", response=list[AuditNoteOut])
def list_audit_notes(request, application_id: int):
    notes = AuditNote.objects.filter(application_id=application_id)
    return [
        {
            "id": n.id,
            "note_type": n.note_type,
            "content": n.content,
            "author_name": n.author.display_name if n.author else "",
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
        ExtensionApplication.objects.get(id=application_id)
    except ExtensionApplication.DoesNotExist:
        return 404, {"detail": "申请不存在", "error_type": "status"}
    n = AuditNote.objects.create(
        application_id=application_id,
        note_type=payload.note_type,
        content=payload.content,
        author=user,
    )
    return 201, {
        "id": n.id,
        "note_type": n.note_type,
        "content": n.content,
        "author_name": user.display_name,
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
    )
    return 201, {
        "id": e.id,
        "exception_type": e.exception_type,
        "exception_type_display": e.get_exception_type_display(),
        "detail": e.detail,
        "is_resolved": e.is_resolved,
        "resolved_by_name": "",
        "resolved_at": None,
        "created_at": e.created_at,
    }


@api.post("{application_id}/exceptions/{exception_id}/resolve", response={200: ExceptionReasonOut, 403: ErrorOut, 404: ErrorOut})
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
    from django.utils import timezone
    e.resolved_at = timezone.now()
    e.save()
    return {
        "id": e.id,
        "exception_type": e.exception_type,
        "exception_type_display": e.get_exception_type_display(),
        "detail": e.detail,
        "is_resolved": e.is_resolved,
        "resolved_by_name": user.display_name,
        "resolved_at": e.resolved_at,
        "created_at": e.created_at,
    }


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
