import uuid
from datetime import date, timedelta
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from ninja import Router
from .models import (
    User, Role, AppStatus, ExceptionType,
    ExtensionApplication, ImportBatch, BatchResult, ProcessingRecord,
    OfflineOnlineConflict, ConflictType, LedgerDifference, DutyQueue,
)
from .schemas import (
    BatchProcessIn, BatchResultOut, BatchResultListOut,
    ImportBatchCreateIn, ImportBatchOut, ApplicationOut, ErrorOut,
    BatchCheckIn, BatchCheckOut, BatchCheckItemOut,
)
from .services import (
    run_all_checks, first_error_message, exception_type_for,
    create_exception_reasons, determine_next_handler,
    save_version_snapshot, snapshot_application, calc_diff,
    calc_deadline, update_overdue_flags, assign_duty_queue,
    complete_duty_queue, VALID_BATCH_ACTIONS, ACTION_STATUS_MAP,
    check_handler, check_status, check_version, check_evidence,
    check_time_limit, check_ledger,
)

VALID_BATCH_ACTIONS.update({
    "credit_officer": ["submit", "correct"],
    "review_supervisor": ["review", "return_correction"],
    "review_manager": ["approve", "reject", "return_correction"],
})

ACTION_STATUS_MAP.update({
    "submit": (AppStatus.PENDING_CORRECTION, AppStatus.UNDER_REVIEW),
    "correct": (AppStatus.PENDING_CORRECTION, AppStatus.PENDING_CORRECTION),
    "review": (AppStatus.UNDER_REVIEW, AppStatus.UNDER_REVIEW),
    "return_correction": (AppStatus.UNDER_REVIEW, AppStatus.PENDING_CORRECTION),
    "approve": (AppStatus.UNDER_REVIEW, AppStatus.COMPLETED),
    "reject": (AppStatus.UNDER_REVIEW, AppStatus.PENDING_CORRECTION),
})

api = Router()


def _get_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return None
    try:
        return User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return None


def _precheck_one(user, app, action):
    result = {
        "handler": True, "handler_detail": "",
        "status": True, "status_detail": "",
        "version": True, "version_detail": "",
        "evidence": True, "evidence_detail": "",
        "time_limit": True, "time_limit_detail": "",
        "ledger": True, "ledger_detail": "",
    }
    ok, detail = check_handler(user, app)
    result["handler"] = ok
    result["handler_detail"] = detail
    ok, detail = check_status(app, action)
    result["status"] = ok
    result["status_detail"] = detail
    ok, detail = check_version(app, app.version)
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
    return result


def _classify_errors(result):
    material = []
    permission = []
    time_limit = []
    status = []
    if not result["evidence"]:
        material.append(result["evidence_detail"] or "材料问题")
    if not result["handler"]:
        permission.append(result["handler_detail"] or "权限问题")
    if not result["time_limit"]:
        time_limit.append(result["time_limit_detail"] or "时限问题")
    if not result["status"]:
        status.append(result["status_detail"] or "状态问题")
    if not result["version"]:
        status.append(result["version_detail"] or "版本冲突")
    if not result["ledger"]:
        status.append(result["ledger_detail"] or "台账冲突")
    return material, permission, time_limit, status


def _first_error_class(material, permission, time_limit, status):
    if status:
        return "status", status[0]
    if time_limit:
        return "time_limit", time_limit[0]
    if permission:
        return "permission", permission[0]
    if material:
        return "material", material[0]
    return "", ""


@api.post("precheck", response=BatchCheckOut)
def batch_precheck(request, payload: BatchCheckIn):
    user = _get_user(request)
    if not user:
        return {"items": [], "total": 0, "can_process_count": 0, "cannot_process_count": 0}
    items = []
    can_count = 0
    cannot_count = 0
    for app_id in payload.application_ids:
        try:
            app = ExtensionApplication.objects.select_related("current_handler").get(id=app_id)
        except ExtensionApplication.DoesNotExist:
            items.append({
                "application_id": app_id,
                "application_no": "",
                "borrower_name": "",
                "can_process": False,
                "handler": False, "status": False, "version": False,
                "evidence": False, "time_limit": False, "ledger": False,
                "material_errors": [],
                "permission_errors": [f"申请ID {app_id} 不存在"],
                "time_limit_errors": [],
                "status_errors": [],
            })
            cannot_count += 1
            continue
        check = _precheck_one(user, app, payload.action)
        mat, perm, tl, st = _classify_errors(check)
        can = check["handler"] and check["status"] and check["version"] and check["evidence"] and check["time_limit"] and check["ledger"]
        if can:
            can_count += 1
        else:
            cannot_count += 1
        items.append({
            "application_id": app.id,
            "application_no": app.application_no,
            "borrower_name": app.borrower_name,
            "can_process": can,
            "handler": check["handler"],
            "status": check["status"],
            "version": check["version"],
            "evidence": check["evidence"],
            "time_limit": check["time_limit"],
            "ledger": check["ledger"],
            "material_errors": mat,
            "permission_errors": perm,
            "time_limit_errors": tl,
            "status_errors": st,
        })
    return {
        "items": items,
        "total": len(items),
        "can_process_count": can_count,
        "cannot_process_count": cannot_count,
    }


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
            mat, perm, tl, st = [], [f"申请ID {app_id} 不存在"], [], []
            results.append(BatchResult.objects.create(
                batch_no=batch_no,
                application_id=app_id,
                application_no="",
                success=False,
                error_type="status",
                error_detail=f"申请ID {app_id} 不存在",
                material_errors=mat,
                permission_errors=perm,
                time_limit_errors=tl,
                status_errors=st,
                version_before=0,
                version_after=0,
                operator=user,
            ))
            continue

        check = _precheck_one(user, app, action)
        mat, perm, tl, st = _classify_errors(check)
        all_pass = check["handler"] and check["status"] and check["version"] and check["evidence"] and check["time_limit"] and check["ledger"]

        if not all_pass:
            error_cls, error_msg = _first_error_class(mat, perm, tl, st)
            failed_map = {}
            if not check["handler"]:
                failed_map["handler"] = check["handler_detail"]
            if not check["status"]:
                failed_map["status"] = check["status_detail"]
            if not check["version"]:
                failed_map["version"] = check["version_detail"]
            if not check["evidence"]:
                failed_map["evidence"] = check["evidence_detail"]
            if not check["time_limit"]:
                failed_map["time_limit"] = check["time_limit_detail"]
            if not check["ledger"]:
                failed_map["ledger"] = check["ledger_detail"]
            create_exception_reasons(app, failed_map, user)
            ProcessingRecord.objects.create(
                application=app,
                action=f"batch_fail_{action}",
                from_status=app.status,
                to_status=app.status,
                operator=user,
                operator_role=user.role,
                previous_handler_id=app.current_handler_id,
                next_handler_id=app.current_handler_id,
                version_before=app.version,
                version_after=app.version,
                remark=payload.remark or f"批量{action}校验未通过",
                check_items_passed={
                    kk: check.get(f"{kk}_detail") or "通过"
                    for kk in ["handler", "status", "version", "evidence", "time_limit", "ledger"]
                    if check.get(kk)
                },
                check_items_failed=failed_map,
            )
            results.append(BatchResult.objects.create(
                batch_no=batch_no,
                application=app,
                application_no=app.application_no,
                success=False,
                error_type=error_cls,
                error_detail=error_msg,
                material_errors=mat,
                permission_errors=perm,
                time_limit_errors=tl,
                status_errors=st,
                version_before=app.version,
                version_after=app.version,
                operator=user,
            ))
            continue

        old_snapshot = snapshot_application(app)
        from_status = app.status
        version_before = app.version
        prev_handler_id = app.current_handler_id
        app.status = to_status
        next_handler = determine_next_handler(action, app, user)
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

        passed_map = {}
        for kk in ["handler","status","version","evidence","time_limit","ledger"]:
            passed_map[kk] = check[kk+"_detail"] or "通过"
        ProcessingRecord.objects.create(
            application=app,
            action=f"batch_{action}",
            from_status=from_status,
            to_status=to_status,
            operator=user,
            operator_role=user.role,
            previous_handler_id=prev_handler_id,
            next_handler_id=next_handler.id if next_handler else None,
            version_before=version_before,
            version_after=app.version,
            remark=payload.remark or f"批量{action}",
            diff_snapshot=calc_diff(old_snapshot, snapshot_application(app)),
            check_items_passed=passed_map,
            check_items_failed={},
        )

        if prev_handler_id:
            try:
                prev_user = User.objects.get(id=prev_handler_id)
                complete_duty_queue(prev_user, app)
            except User.DoesNotExist:
                pass
        if next_handler and next_handler.id != user.id:
            assign_duty_queue(next_handler, app, "my_todo")

        results.append(BatchResult.objects.create(
            batch_no=batch_no,
            application=app,
            application_no=app.application_no,
            success=True,
            error_type="",
            error_detail="",
            material_errors=[],
            permission_errors=[],
            time_limit_errors=[],
            status_errors=[],
            version_before=version_before,
            version_after=app.version,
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
                "material_errors": r.material_errors or [],
                "permission_errors": r.permission_errors or [],
                "time_limit_errors": r.time_limit_errors or [],
                "status_errors": r.status_errors or [],
                "version_before": r.version_before,
                "version_after": r.version_after,
                "created_at": r.created_at,
                "retry_of_id": r.retry_of_id,
            }
            for r in results
        ],
        "total": len(results),
    }


@api.post("{batch_result_id}/retry", response={200: BatchResultOut, 404: ErrorOut})
def retry_batch_result(request, batch_result_id: int):
    user = _get_user(request)
    if not user:
        return 403, {"detail": "未登录", "error_type": "permission"}
    try:
        old_result = BatchResult.objects.get(id=batch_result_id)
    except BatchResult.DoesNotExist:
        return 404, {"detail": "批量记录不存在", "error_type": "status"}
    if old_result.success:
        return 400, {"detail": "已成功的批量操作不可重试", "error_type": "status"}
    if not old_result.application_id:
        return 400, {"detail": "该条记录无关联申请，无法重试", "error_type": "status"}
    action = old_result.error_type or "correct"
    action_to_use = action
    if action not in VALID_BATCH_ACTIONS.get(user.role, []):
        for fallback in VALID_BATCH_ACTIONS.get(user.role, []):
            action_to_use = fallback
            break
    mini_payload = type("P", (), {"application_ids": [old_result.application_id], "action": action_to_use, "remark": f"重试批次结果{batch_result_id}"})
    p = mini_payload()
    inner = batch_process.__wrapped__ if hasattr(batch_process, "__wrapped__") else batch_process
    try:
        result_wrapper = batch_process(request, BatchProcessIn(application_ids=[old_result.application_id], action=action_to_use, remark=f"重试#{batch_result_id}"))
        if isinstance(result_wrapper, tuple):
            result = result_wrapper
        else:
            result = result_wrapper
        if isinstance(result, tuple) and len(result) > 1 and hasattr(result[1], "items"):
            result_data = result[1]
        else:
            result_data = result if hasattr(result, "items") else {}
        items = (result_data or {}).get("items", [])
        if items:
            r = items[0]
            try:
                latest = BatchResult.objects.filter(application_id=old_result.application_id).order_by("-id").first()
                if latest and latest.id != old_result.id:
                    latest.retry_of = old_result
                    latest.save()
            except Exception:
                pass
            return 200, r
    except Exception as e:
        pass
    return 500, {"detail": f"重试失败: {e}", "error_type": "status"}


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
                "material_errors": r.material_errors or [],
                "permission_errors": r.permission_errors or [],
                "time_limit_errors": r.time_limit_errors or [],
                "status_errors": r.status_errors or [],
                "version_before": r.version_before,
                "version_after": r.version_after,
                "created_at": r.created_at,
                "retry_of_id": r.retry_of_id,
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
                diff_fields_list = []
                for ca in conflict_apps:
                    for pa in payload.applications:
                        if pa.offline_ledger_ref == ca.offline_ledger_ref:
                            online = snapshot_application(ca)
                            offline = {
                                "borrower_name": pa.borrower_name,
                                "borrower_id_no": pa.borrower_id_no,
                                "loan_contract_no": pa.loan_contract_no,
                                "original_loan_amount": pa.original_loan_amount,
                                "original_maturity_date": str(pa.original_maturity_date) if pa.original_maturity_date else None,
                                "extension_months": pa.extension_months,
                                "offline_ledger_ref": pa.offline_ledger_ref,
                            }
                            diff = calc_diff(online, offline)
                            diff_fields_list.extend(list(diff.keys()))
                            OfflineOnlineConflict.objects.create(
                                application=ca,
                                conflict_type=ConflictType.OVERWRITE,
                                offline_ledger_ref=pa.offline_ledger_ref,
                                import_batch_no=payload.batch_no,
                                offline_snapshot=offline,
                                online_snapshot=online,
                                diff_fields=list(diff.keys()),
                            )
                            for f, vals in diff.items():
                                LedgerDifference.objects.create(
                                    application=ca,
                                    offline_ledger_ref=pa.offline_ledger_ref,
                                    field_name=f,
                                    offline_value=str(vals.get("old", "")),
                                    online_value=str(vals.get("new", "")),
                                    severity="error" if f in ("original_loan_amount", "original_maturity_date", "extension_months") else "warning",
                                )
                return 400, {
                    "detail": (
                        f"批次号[{payload.batch_no}]已存在，且有{conflict_apps.count()}条记录与离线台账冲突；"
                        f"差异字段: {', '.join(sorted(set(diff_fields_list)))}；覆盖请求已被拒绝"
                    ),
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
            mat, perm, tl, st = [], [], [], [f"离线台账引用[{dup_ref}]已存在，重复回填被拒绝"]
            BatchResult.objects.create(
                batch_no=payload.batch_no,
                application_no="",
                success=False,
                error_type="status",
                error_detail=f"离线台账引用[{dup_ref}]已存在，重复回填被拒绝",
                material_errors=mat,
                permission_errors=perm,
                time_limit_errors=tl,
                status_errors=st,
                version_before=0,
                version_after=0,
                operator=user,
            )
            OfflineOnlineConflict.objects.create(
                application=None,
                conflict_type=ConflictType.DUPLICATE_LEDGER,
                offline_ledger_ref=dup_ref,
                import_batch_no=payload.batch_no,
                offline_snapshot={
                    "borrower_name": app_data.borrower_name,
                    "loan_contract_no": app_data.loan_contract_no,
                    "offline_ledger_ref": dup_ref,
                },
                online_snapshot={},
                diff_fields=["offline_ledger_ref"],
            )
            continue
        if app_data.offline_ledger_snapshot:
            snapshot_dict = dict(app_data.offline_ledger_snapshot)
            online_dict = {
                "borrower_name": app_data.borrower_name,
                "borrower_id_no": app_data.borrower_id_no,
                "loan_contract_no": app_data.loan_contract_no,
                "original_loan_amount": app_data.original_loan_amount,
                "original_maturity_date": str(app_data.original_maturity_date) if app_data.original_maturity_date else None,
                "extension_months": app_data.extension_months,
            }
            diff = calc_diff(snapshot_dict, online_dict)
            if diff:
                for f, vals in diff.items():
                    LedgerDifference.objects.create(
                        application=None,
                        offline_ledger_ref=app_data.offline_ledger_ref,
                        field_name=f,
                        offline_value=str(vals.get("old", "")),
                        online_value=str(vals.get("new", "")),
                        severity="warning",
                    )

        last_app = ExtensionApplication.objects.order_by("-id").first()
        next_id = (last_app.id + 1) if last_app else 1
        application_no = f"EXT-{date.today().strftime('%Y%m%d')}-{next_id:04d}"
        new_app = ExtensionApplication.objects.create(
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
            offline_ledger_snapshot=dict(app_data.offline_ledger_snapshot or {}),
            import_batch=batch,
            status=AppStatus.PENDING_CORRECTION,
            current_handler=user,
            created_by=user,
            deadline_correction=calc_deadline("submit"),
        )
        save_version_snapshot(new_app, user)
        ProcessingRecord.objects.create(
            application=new_app,
            action="batch_import",
            from_status="",
            to_status=AppStatus.PENDING_CORRECTION,
            operator=user,
            operator_role=user.role,
            previous_handler_id=None,
            next_handler_id=user.id,
            version_before=1,
            version_after=1,
            remark=f"批次{payload.batch_no}导入",
            check_items_passed={"source": payload.source, "batch_no": payload.batch_no},
            check_items_failed={},
        )
        assign_duty_queue(user, new_app, "my_todo")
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
