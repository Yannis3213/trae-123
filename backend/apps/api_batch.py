import uuid
from datetime import date
from decimal import Decimal
from django.db import transaction
from ninja import Router
from .models import (
    User, Role, AppStatus, ExceptionType,
    ExtensionApplication, ImportBatch, BatchResult, ProcessingRecord,
)
from .schemas import (
    BatchProcessIn, BatchResultOut, BatchResultListOut,
    ImportBatchCreateIn, ImportBatchOut, ApplicationOut, ErrorOut,
)

api = Router()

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


def _get_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return None
    try:
        return User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return None


@api.post("process", response={200: BatchResultListOut, 403: ErrorOut})
def batch_process(request, payload: BatchProcessIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    action = payload.action
    if action not in VALID_BATCH_ACTIONS.get(user.role, []):
        return 403, {"detail": f"角色[{user.get_role_display()}]无权批量执行[{action}]", "error_type": "permission"}
    if action not in ACTION_STATUS_MAP:
        return 400, {"detail": f"无效操作: {action}", "error_type": "status"}
    batch_no = f"BATCH-{date.today().strftime('%Y%m%d')}-{uuid.uuid4().hex[:8]}"
    expected_from, to_status = ACTION_STATUS_MAP[action]
    results = []
    for app_id in payload.application_ids:
        try:
            app = ExtensionApplication.objects.get(id=app_id)
        except ExtensionApplication.DoesNotExist:
            results.append(BatchResult.objects.create(
                batch_no=batch_no,
                application_id=app_id,
                application_no="",
                success=False,
                error_type="status",
                error_detail=f"申请ID {app_id} 不存在",
                operator=user,
            ))
            continue
        if app.status != expected_from:
            results.append(BatchResult.objects.create(
                batch_no=batch_no,
                application=app,
                application_no=app.application_no,
                success=False,
                error_type="status",
                error_detail=f"状态冲突: 当前[{app.get_status_display()}]，操作要求[{dict(AppStatus.choices).get(expected_from, expected_from)}]",
                operator=user,
            ))
            continue
        if app.current_handler and app.current_handler != user:
            if user.role == Role.CREDIT_OFFICER and app.current_handler.role != Role.CREDIT_OFFICER:
                results.append(BatchResult.objects.create(
                    batch_no=batch_no,
                    application=app,
                    application_no=app.application_no,
                    success=False,
                    error_type="permission",
                    error_detail=f"当前处理人[{app.current_handler.display_name}]非本人",
                    operator=user,
                ))
                continue
        if action == "submit":
            evidence_count = app.attachments.filter(is_evidence=True).count()
            if evidence_count == 0:
                from .models import ExceptionReason
                ExceptionReason.objects.create(
                    application=app,
                    exception_type=ExceptionType.MATERIAL,
                    detail="批量提交时缺少必填证据材料",
                )
                results.append(BatchResult.objects.create(
                    batch_no=batch_no,
                    application=app,
                    application_no=app.application_no,
                    success=False,
                    error_type="material",
                    error_detail="缺少必填证据材料",
                    operator=user,
                ))
                continue
        from_status = app.status
        app.status = to_status
        if action in ["return_correction", "reject"]:
            app.current_handler = app.created_by
        elif action == "submit":
            app.current_handler = User.objects.filter(role=Role.REVIEW_SUPERVISOR).first()
        elif action == "approve":
            app.current_handler = User.objects.filter(role=Role.REVIEW_MANAGER).first()
        else:
            app.current_handler = user
        app.version += 1
        app.save()
        ProcessingRecord.objects.create(
            application=app,
            action=action,
            from_status=from_status,
            to_status=to_status,
            operator=user,
            operator_role=user.role,
            remark=payload.remark or f"批量{action}",
        )
        results.append(BatchResult.objects.create(
            batch_no=batch_no,
            application=app,
            application_no=app.application_no,
            success=True,
            error_type="",
            error_detail="",
            operator=user,
        ))
    return {
        "items": [
            {
                "id": r.id,
                "batch_no": r.batch_no,
                "application_no": r.application_no,
                "success": r.success,
                "error_type": r.error_type,
                "error_detail": r.error_detail,
                "created_at": r.created_at,
            }
            for r in results
        ],
        "total": len(results),
    }


@api.get("results", response=BatchResultListOut)
def list_batch_results(request, batch_no: str = None, page: int = 1, page_size: int = 50):
    qs = BatchResult.objects.all()
    if batch_no:
        qs = qs.filter(batch_no=batch_no)
    total = qs.count()
    start = (page - 1) * page_size
    items = qs[start:start + page_size]
    return {
        "items": [
            {
                "id": r.id,
                "batch_no": r.batch_no,
                "application_no": r.application_no,
                "success": r.success,
                "error_type": r.error_type,
                "error_detail": r.error_detail,
                "created_at": r.created_at,
            }
            for r in items
        ],
        "total": total,
    }


@api.post("import", response={200: ImportBatchOut, 400: ErrorOut, 403: ErrorOut})
def import_batch(request, payload: ImportBatchCreateIn):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    if user.role not in [Role.CREDIT_OFFICER, Role.REVIEW_SUPERVISOR]:
        return 403, {"detail": "当前角色无权导入批次", "error_type": "permission"}
    if ImportBatch.objects.filter(batch_no=payload.batch_no).exists():
        existing = ImportBatch.objects.get(batch_no=payload.batch_no)
        conflict_refs = [a.offline_ledger_ref for a in payload.applications if a.offline_ledger_ref]
        if conflict_refs:
            conflict_apps = ExtensionApplication.objects.filter(
                import_batch=existing,
                offline_ledger_ref__in=conflict_refs,
            )
            if conflict_apps.exists():
                return 400, {
                    "detail": f"批次号[{payload.batch_no}]已存在，且有{conflict_apps.count()}条记录与离线台账冲突",
                    "error_type": "status",
                }
    batch = ImportBatch.objects.create(
        batch_no=payload.batch_no,
        source=payload.source,
        total_count=len(payload.applications),
        operator=user,
    )
    success_count = 0
    fail_count = 0
    for app_data in payload.applications:
        dup_ref = app_data.offline_ledger_ref
        if dup_ref and ExtensionApplication.objects.filter(offline_ledger_ref=dup_ref).exists():
            fail_count += 1
            BatchResult.objects.create(
                batch_no=payload.batch_no,
                application_no="",
                success=False,
                error_type="status",
                error_detail=f"离线台账引用[{dup_ref}]已存在，重复回填被拒绝",
                operator=user,
            )
            continue
        last_app = ExtensionApplication.objects.order_by("-id").first()
        next_id = (last_app.id + 1) if last_app else 1
        application_no = f"EXT-{date.today().strftime('%Y%m%d')}-{next_id:04d}"
        ExtensionApplication.objects.create(
            application_no=application_no,
            borrower_name=app_data.borrower_name,
            borrower_id_no=app_data.borrower_id_no,
            loan_contract_no=app_data.loan_contract_no,
            original_loan_amount=Decimal(str(app_data.original_loan_amount)),
            original_maturity_date=app_data.original_maturity_date,
            extension_months=app_data.extension_months,
            extension_reason=app_data.extension_reason,
            repayment_plan=app_data.repayment_plan,
            offline_ledger_ref=app_data.offline_ledger_ref,
            import_batch=batch,
            status=AppStatus.PENDING_CORRECTION,
            current_handler=user,
            created_by=user,
        )
        success_count += 1
    batch.success_count = success_count
    batch.fail_count = fail_count
    batch.save()
    return {
        "id": batch.id,
        "batch_no": batch.batch_no,
        "source": batch.source,
        "total_count": batch.total_count,
        "success_count": batch.success_count,
        "fail_count": batch.fail_count,
        "imported_at": batch.imported_at,
        "operator_name": user.display_name,
    }


@api.get("import-batches", response=list[ImportBatchOut])
def list_import_batches(request):
    batches = ImportBatch.objects.all()
    return [
        {
            "id": b.id,
            "batch_no": b.batch_no,
            "source": b.source,
            "total_count": b.total_count,
            "success_count": b.success_count,
            "fail_count": b.fail_count,
            "imported_at": b.imported_at,
            "operator_name": b.operator.display_name if b.operator else "",
        }
        for b in batches
    ]
