import uuid
from datetime import datetime
from django.shortcuts import get_object_or_404
from ninja import Router
from .models import ClueVerificationForm, User, AuditTrail, Role, FormStatus
from .schemas import (
    UserOut, FormOut, FormIn, BatchImportIn, BatchImportItem,
    StatusTransitionIn, BatchStatusTransitionIn, AuditTrailOut,
    BatchResultOut, ErrorResponse,
)

router = Router()

ROLE_STATUS_MAP = {
    Role.REGISTRAR: [FormStatus.PENDING, FormStatus.CORRECTING, FormStatus.REJECTED],
    Role.SUPERVISOR: [FormStatus.PENDING, FormStatus.APPROVED],
    Role.REVIEWER: [FormStatus.APPROVED, FormStatus.SYNCED],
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


@router.get("/users", response=list[UserOut])
def list_users(request):
    return list(User.objects.all())


@router.get("/users/{user_id}", response=UserOut)
def get_user(request, user_id: str):
    user = get_object_or_404(User, pk=user_id)
    return user


@router.get("/forms", response=list[FormOut])
def list_forms(request, role: str = "", status: str = "", batch_id: str = ""):
    qs = ClueVerificationForm.objects.select_related("current_handler").all()
    if role:
        allowed = ROLE_STATUS_MAP.get(role, [])
        if allowed:
            qs = qs.filter(status__in=[s[0] if isinstance(s, tuple) else s for s in allowed])
    if status:
        qs = qs.filter(status=status)
    if batch_id:
        qs = qs.filter(batch_id=batch_id)
    return [_form_to_out(f) for f in qs]


@router.get("/forms/{form_id}", response=FormOut)
def get_form(request, form_id: str):
    f = get_object_or_404(ClueVerificationForm, pk=form_id)
    return _form_to_out(f)


@router.post("/forms", response=FormOut)
def create_form(request, payload: FormIn):
    f = ClueVerificationForm.objects.create(**payload.dict())
    return _form_to_out(f)


@router.post("/forms/batch-import", response=BatchResultOut)
def batch_import(request, payload: BatchImportIn):
    operator = get_object_or_404(User, pk=payload.operator_id)
    batch_id = datetime.now().strftime("BATCH%Y%m%d%H%M%S")
    successes = []
    failures = []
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
            successes.append(str(f.id))
        except Exception as e:
            failures.append({"form_number": item.form_number, "reason": str(e)})
    return {
        "batch_id": batch_id,
        "total": len(payload.items),
        "success_count": len(successes),
        "fail_count": len(failures),
        "failures": failures,
    }


@router.post("/forms/transition", response=FormOut)
def status_transition(request, payload: StatusTransitionIn):
    f = get_object_or_404(ClueVerificationForm, pk=payload.form_id)
    operator = get_object_or_404(User, pk=payload.operator_id)
    transition = ACTION_STATUS_TRANSITION.get(payload.action)
    if not transition:
        return {"detail": f"不支持的动作: {payload.action}"}
    expected_from, expected_to = transition
    if f.status != expected_from:
        return {"detail": f"当前状态 {f.get_status_display()} 不允许执行 {payload.action}"}
    old_status = f.status
    f.status = expected_to
    f.current_handler = operator
    f.version += 1
    if payload.action == "correct":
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
    transition = ACTION_STATUS_TRANSITION.get(payload.action)
    if not transition:
        return {"batch_id": "", "total": len(payload.form_ids), "success_count": 0, "fail_count": len(payload.form_ids), "failures": [{"form_number": "", "reason": f"不支持的动作: {payload.action}"}]}
    expected_from, expected_to = transition
    batch_id = datetime.now().strftime("BATCH%Y%m%d%H%M%S")
    successes = []
    failures = []
    for fid in payload.form_ids:
        try:
            f = ClueVerificationForm.objects.get(pk=fid)
            if f.status != expected_from:
                raise ValueError(f"状态 {f.get_status_display()} 不允许执行 {payload.action}")
            old_status = f.status
            f.status = expected_to
            f.current_handler = operator
            f.version += 1
            if payload.action == "correct":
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
            successes.append(str(f.id))
        except ClueVerificationForm.DoesNotExist:
            failures.append({"form_number": fid, "reason": "核查单不存在"})
        except Exception as e:
            failures.append({"form_number": fid, "reason": str(e)})
    return {
        "batch_id": batch_id,
        "total": len(payload.form_ids),
        "success_count": len(successes),
        "fail_count": len(failures),
        "failures": failures,
    }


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
    qs = AuditTrail.objects.filter(action__startswith="batch").values("batch_id").distinct()
    results = []
    for entry in qs:
        bid = entry["batch_id"]
        trails = AuditTrail.objects.filter(batch_id=bid)
        total = trails.count()
        success_count = trails.exclude(action__contains="fail").count()
        fail_trails = trails.filter(remark__icontains="失败")
        failures = [{"form_number": t.form.form_number, "reason": t.remark} for t in fail_trails]
        results.append({
            "batch_id": bid,
            "total": total,
            "success_count": success_count,
            "fail_count": len(failures),
            "failures": failures,
        })
    if batch_id:
        results = [r for r in results if r["batch_id"] == batch_id]
    return results
