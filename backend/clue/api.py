import uuid
from datetime import datetime
from django.shortcuts import get_object_or_404
from ninja import Router
from .models import (
    ClueVerificationForm, User, AuditTrail, Role, FormStatus,
    BatchRecord, BatchItemResult, BatchOperation,
)
from .schemas import (
    UserOut, FormOut, FormIn, BatchImportIn,
    StatusTransitionIn, BatchStatusTransitionIn, AuditTrailOut,
    BatchResultOut, BatchItemOut, ErrorResponse,
)

router = Router()

ROLE_STATUS_MAP = {
    Role.REGISTRAR: [FormStatus.PENDING, FormStatus.CORRECTING, FormStatus.REJECTED],
    Role.SUPERVISOR: [FormStatus.PENDING, FormStatus.APPROVED],
    Role.REVIEWER: [FormStatus.APPROVED, FormStatus.SYNCED],
}

ROLE_ACTION_MAP = {
    Role.REGISTRAR: {"correct", "submit_correction", "resubmit"},
    Role.SUPERVISOR: {"approve", "reject"},
    Role.REVIEWER: {"review", "return_to_pending"},
}

ACTION_STATUS_TRANSITION = {
    "correct": (FormStatus.PENDING, FormStatus.CORRECTING),
    "submit_correction": (FormStatus.CORRECTING, FormStatus.PENDING),
    "approve": (FormStatus.PENDING, FormStatus.APPROVED),
    "reject": (FormStatus.PENDING, FormStatus.REJECTED),
    "resubmit": (FormStatus.REJECTED, FormStatus.PENDING),
    "review": (FormStatus.APPROVED, FormStatus.SYNCED),
    "return_to_pending": (FormStatus.APPROVED, FormStatus.PENDING),
}

ACTION_LABEL = {
    "correct": "补正",
    "submit_correction": "提交补正",
    "approve": "审核通过",
    "reject": "驳回",
    "resubmit": "重新提交",
    "review": "复核归档",
    "return_to_pending": "退回待审核",
}


def _form_to_out(f: ClueVerificationForm) -> dict:
    return {
        "id": str(f.id),
        "form_number": f.form_number,
        "clue_source": f.clue_source,
        "clue_content": f.clue_content,
        "clue_type": f.clue_type,
        "involved_person": f.involved_person,
        "involved_location": f.involved_location,
        "status": f.status,
        "status_display": f.get_status_display(),
        "current_handler_id": str(f.current_handler_id) if f.current_handler_id else None,
        "current_handler_name": f.current_handler.display_name if f.current_handler else None,
        "version": f.version,
        "correction_note": f.correction_note,
        "batch_id": f.batch_id,
        "created_at": f.created_at,
        "updated_at": f.updated_at,
    }


def _audit_to_out(a: AuditTrail) -> dict:
    return {
        "id": str(a.id),
        "form_id": str(a.form_id),
        "form_number": a.form.form_number,
        "operator_id": str(a.operator_id) if a.operator_id else None,
        "operator_name": a.operator.display_name if a.operator else None,
        "action": a.action,
        "from_status": a.from_status,
        "to_status": a.to_status,
        "remark": a.remark,
        "batch_id": a.batch_id,
        "created_at": a.created_at,
    }


def _batch_item_to_out(bi: BatchItemResult) -> dict:
    return {
        "id": str(bi.id),
        "form_number": bi.form_number,
        "form_id": str(bi.form_id) if bi.form_id else None,
        "operator_id": str(bi.operator_id) if bi.operator_id else None,
        "operator_name": bi.operator.display_name if bi.operator else None,
        "success": bi.success,
        "error_reason": bi.error_reason,
        "version": bi.version,
        "audit_remark": bi.audit_remark,
        "from_status": bi.from_status,
        "to_status": bi.to_status,
        "created_at": bi.created_at,
    }


def _batch_to_out(br: BatchRecord) -> dict:
    return {
        "id": str(br.id),
        "batch_id": br.batch_id,
        "operation": br.operation,
        "operation_display": br.get_operation_display(),
        "operator_id": str(br.operator_id) if br.operator_id else None,
        "operator_name": br.operator.display_name if br.operator else None,
        "total_count": br.total_count,
        "success_count": br.success_count,
        "fail_count": br.fail_count,
        "remark": br.remark,
        "items": [_batch_item_to_out(bi) for bi in br.items.all()],
        "created_at": br.created_at,
    }


def _gen_batch_id(prefix: str = "BATCH") -> str:
    return f"{prefix}{datetime.now().strftime('%Y%m%d%H%M%S')}{uuid.uuid4().hex[:4].upper()}"


def _validate_action_role(action: str, operator: User) -> str:
    allowed = ROLE_ACTION_MAP.get(operator.role, set())
    if action not in allowed:
        return f"角色【{operator.get_role_display()}】不允许执行【{ACTION_LABEL.get(action, action)}】"
    return ""


@router.get("/users", response=list[UserOut])
def list_users(request):
    return list(User.objects.all())


@router.get("/users/{user_id}", response=UserOut)
def get_user(request, user_id: str):
    return get_object_or_404(User, pk=user_id)


@router.get("/forms", response=list[FormOut])
def list_forms(request, role: str = "", status: str = "", batch_id: str = ""):
    qs = ClueVerificationForm.objects.select_related("current_handler").all()
    if role:
        allowed = ROLE_STATUS_MAP.get(role, [])
        if allowed:
            qs = qs.filter(status__in=allowed)
    if status:
        qs = qs.filter(status=status)
    if batch_id:
        qs = qs.filter(batch_id=batch_id)
    return [_form_to_out(f) for f in qs]


@router.post("/forms", response=FormOut)
def create_form(request, payload: FormIn):
    f = ClueVerificationForm.objects.create(**payload.dict())
    return _form_to_out(f)


@router.post("/forms/batch-import", response=BatchResultOut)
def batch_import(request, payload: BatchImportIn):
    operator = get_object_or_404(User, pk=payload.operator_id)
    batch_id = _gen_batch_id("IMPORT")
    br = BatchRecord.objects.create(
        batch_id=batch_id,
        operation=BatchOperation.IMPORT,
        operator=operator,
        total_count=len(payload.items),
    )
    success_count = 0
    fail_count = 0
    for item in payload.items:
        try:
            if ClueVerificationForm.objects.filter(form_number=item.form_number).exists():
                raise ValueError(f"编号 {item.form_number} 已存在")
            f = ClueVerificationForm.objects.create(
                **item.dict(),
                batch_id=batch_id,
                current_handler=operator,
            )
            AuditTrail.objects.create(
                form=f,
                operator=operator,
                action="batch_import",
                from_status="",
                to_status=FormStatus.PENDING,
                remark="批量导入",
                batch_id=batch_id,
            )
            BatchItemResult.objects.create(
                batch=br,
                form_number=f.form_number,
                form=f,
                operator=operator,
                success=True,
                version=f.version,
                audit_remark="批量导入成功",
                from_status="",
                to_status=FormStatus.PENDING,
            )
            success_count += 1
        except Exception as e:
            BatchItemResult.objects.create(
                batch=br,
                form_number=item.form_number,
                operator=operator,
                success=False,
                error_reason=str(e),
                audit_remark=str(e),
            )
            fail_count += 1
    br.success_count = success_count
    br.fail_count = fail_count
    br.save()
    return _batch_to_out(br)


@router.post("/forms/transition", response=FormOut)
def status_transition(request, payload: StatusTransitionIn):
    from ninja.errors import HttpError
    f = get_object_or_404(ClueVerificationForm, pk=payload.form_id)
    operator = get_object_or_404(User, pk=payload.operator_id)
    if payload.action not in ACTION_STATUS_TRANSITION:
        raise HttpError(400, f"不支持的动作: {payload.action}")
    err = _validate_action_role(payload.action, operator)
    if err:
        raise HttpError(400, err)
    expected_from, expected_to = ACTION_STATUS_TRANSITION[payload.action]
    if f.status != expected_from:
        raise HttpError(400, f"当前状态{f.get_status_display()}不允许执行{ACTION_LABEL.get(payload.action, payload.action)}")
    old_status = f.status
    f.status = expected_to
    f.current_handler = operator
    f.version += 1
    if payload.action in ("correct", "reject"):
        f.correction_note = payload.remark
    f.save()
    AuditTrail.objects.create(
        form=f,
        operator=operator,
        action=payload.action,
        from_status=old_status,
        to_status=expected_to,
        remark=payload.remark,
    )
    return _form_to_out(f)


@router.post("/forms/batch-transition", response=BatchResultOut)
def batch_status_transition(request, payload: BatchStatusTransitionIn):
    operator = get_object_or_404(User, pk=payload.operator_id)
    role_err = _validate_action_role(payload.action, operator)
    batch_id = _gen_batch_id("FLOW")
    br = BatchRecord.objects.create(
        batch_id=batch_id,
        operation=BatchOperation.TRANSITION,
        operator=operator,
        total_count=len(payload.form_ids),
        remark=payload.remark,
    )
    if role_err or payload.action not in ACTION_STATUS_TRANSITION:
        msg = role_err or f"不支持的动作: {payload.action}"
        for fid in payload.form_ids:
            BatchItemResult.objects.create(
                batch=br,
                form_number=fid,
                operator=operator,
                success=False,
                error_reason=msg,
                audit_remark=msg,
            )
        br.fail_count = len(payload.form_ids)
        br.save()
        return _batch_to_out(br)
    expected_from, expected_to = ACTION_STATUS_TRANSITION[payload.action]
    success_count = 0
    fail_count = 0
    for fid in payload.form_ids:
        try:
            f = ClueVerificationForm.objects.get(pk=fid)
            if f.status != expected_from:
                raise ValueError(f"状态{f.get_status_display()}不允许执行{ACTION_LABEL.get(payload.action, payload.action)}")
            old_status = f.status
            f.status = expected_to
            f.current_handler = operator
            f.version += 1
            if payload.action in ("correct", "reject"):
                f.correction_note = payload.remark
            f.save()
            AuditTrail.objects.create(
                form=f,
                operator=operator,
                action=payload.action,
                from_status=old_status,
                to_status=expected_to,
                remark=payload.remark,
                batch_id=batch_id,
            )
            BatchItemResult.objects.create(
                batch=br,
                form_number=f.form_number,
                form=f,
                operator=operator,
                success=True,
                version=f.version,
                audit_remark=payload.remark,
                from_status=old_status,
                to_status=expected_to,
            )
            success_count += 1
        except ClueVerificationForm.DoesNotExist:
            BatchItemResult.objects.create(
                batch=br,
                form_number=fid,
                operator=operator,
                success=False,
                error_reason="核查单不存在",
                audit_remark="核查单不存在",
            )
            fail_count += 1
        except Exception as e:
            try:
                f_ref = ClueVerificationForm.objects.filter(pk=fid).first()
                form_num = f_ref.form_number if f_ref else fid
            except Exception:
                form_num = fid
            BatchItemResult.objects.create(
                batch=br,
                form_number=form_num,
                operator=operator,
                success=False,
                error_reason=str(e),
                audit_remark=str(e),
            )
            fail_count += 1
    br.success_count = success_count
    br.fail_count = fail_count
    br.save()
    return _batch_to_out(br)


@router.get("/forms/{form_id}", response=FormOut)
def get_form(request, form_id: str):
    f = get_object_or_404(ClueVerificationForm, pk=form_id)
    return _form_to_out(f)


@router.get("/forms/{form_id}/audit-trail", response=list[AuditTrailOut])
def form_audit_trail(request, form_id: str):
    trails = AuditTrail.objects.filter(form_id=form_id).select_related("operator", "form")
    return [_audit_to_out(a) for a in trails]


@router.get("/audit-trail", response=list[AuditTrailOut])
def global_audit_trail(request, batch_id: str = "", form_number: str = ""):
    qs = AuditTrail.objects.select_related("operator", "form").all()
    if batch_id:
        qs = qs.filter(batch_id=batch_id)
    if form_number:
        qs = qs.filter(form__form_number__icontains=form_number)
    return [_audit_to_out(a) for a in qs]


@router.get("/batch-results", response=list[BatchResultOut])
def batch_results(request, batch_id: str = ""):
    qs = BatchRecord.objects.prefetch_related("items", "items__operator", "items__form", "operator").all()
    if batch_id:
        qs = qs.filter(batch_id=batch_id)
    return [_batch_to_out(br) for br in qs]


@router.get("/batch-results/{batch_id}", response=BatchResultOut)
def get_batch_result(request, batch_id: str):
    br = get_object_or_404(
        BatchRecord.objects.prefetch_related("items", "items__operator", "items__form", "operator"),
        batch_id=batch_id,
    )
    return _batch_to_out(br)
