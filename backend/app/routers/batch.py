from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime, timedelta
import uuid
import json

from .. import database
from ..auth import (
    get_current_user,
    require_role,
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_REVIEWER,
)
from ..schemas import (
    BatchImportRequest,
    BatchImportResponse,
    ActivityFormResponse,
    BatchFailureItem,
)

router = APIRouter()

ERROR_TYPES = {
    "missing_evidence": "缺少证据",
    "unauthorized": "越权操作",
    "old_version": "版本过旧",
    "status_conflict": "状态冲突",
    "validation_error": "校验错误",
    "duplicate": "重复数据",
}


def _validate_import_item(item: dict, index: int) -> tuple:
    errors = []

    if not item.get("reader_name"):
        errors.append(("validation_error", "读者姓名不能为空"))
    if not item.get("reader_card_no"):
        errors.append(("validation_error", "读者证号不能为空"))

    card_no = item.get("reader_card_no", "")
    if card_no and not card_no.startswith("RD"):
        errors.append(("missing_evidence", "读者证号格式不正确，缺少有效凭证"))

    return errors


def _check_for_conflicts(item: dict) -> list:
    conflicts = []

    if item.get("form_no"):
        existing = database.query_one(
            "SELECT * FROM reader_activity_forms WHERE form_no = ?",
            (item["form_no"],),
        )
        if existing:
            conflicts.append(("duplicate", f"表单编号 {item['form_no']} 已存在"))

    if item.get("reader_card_no") and item.get("activity_title"):
        existing = database.query_one(
            """SELECT * FROM reader_activity_forms
               WHERE reader_card_no = ? AND activity_title = ?
               AND form_status NOT IN ('cancelled', 'rejected')
               LIMIT 1""",
            (item["reader_card_no"], item["activity_title"]),
        )
        if existing:
            conflicts.append(("status_conflict", "该读者此活动已有有效活动单"))

    return conflicts


@router.post("/import", response_model=BatchImportResponse)
async def batch_import(
    request: BatchImportRequest,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    batch_id = request.batch_id or f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}"

    total_count = len(request.items)
    success_count = 0
    failed_count = 0
    successes = []
    failures = []

    database.execute(
        """INSERT INTO import_batches (batch_id, total_count, success_count, failed_count, status, imported_by)
           VALUES (?, ?, 0, 0, 'processing', ?)""",
        (batch_id, total_count, current_user["id"]),
    )

    for idx, item in enumerate(request.items):
        item_dict = item.model_dump()

        validation_errors = _validate_import_item(item_dict, idx)
        if validation_errors:
            for err_type, err_msg in validation_errors:
                failures.append(
                    BatchFailureItem(
                        row_index=idx,
                        error_type=err_type,
                        error_message=err_msg,
                        row_data=item_dict,
                    )
                )
                database.execute(
                    """INSERT INTO import_failures (batch_id, row_index, row_data, error_type, error_message)
                       VALUES (?, ?, ?, ?, ?)""",
                    (batch_id, idx, json.dumps(item_dict, ensure_ascii=False), err_type, err_msg),
                )
            failed_count += 1
            continue

        conflicts = _check_for_conflicts(item_dict)
        if conflicts:
            for err_type, err_msg in conflicts:
                failures.append(
                    BatchFailureItem(
                        row_index=idx,
                        error_type=err_type,
                        error_message=err_msg,
                        row_data=item_dict,
                    )
                )
                database.execute(
                    """INSERT INTO import_failures (batch_id, row_index, row_data, error_type, error_message)
                       VALUES (?, ?, ?, ?, ?)""",
                    (batch_id, idx, json.dumps(item_dict, ensure_ascii=False), err_type, err_msg),
                )
            failed_count += 1
            continue

        try:
            form_no = item.form_no or f"RAF{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:4].upper()}"

            registration_id = None
            event_id = None
            import_data = {}
            online_data = {}
            has_discrepancy = 0
            discrepancy_fields = []
            discrepancy_details = []

            if item.reader_card_no:
                reg = database.query_one(
                    """SELECT r.*, e.title as event_title, e.event_date as event_date_real
                       FROM registrations r
                       LEFT JOIN events e ON r.event_id = e.id
                       WHERE r.reader_card_no = ?
                       ORDER BY r.created_at DESC LIMIT 1""",
                    (item.reader_card_no,),
                )
                if reg:
                    registration_id = reg["id"]
                    event_id = reg["event_id"]

                    online_data = {
                        "reader_name": reg["reader_name"],
                        "reader_card_no": reg["reader_card_no"],
                        "reader_phone": reg.get("reader_phone"),
                        "activity_title": reg.get("event_title"),
                        "activity_date": reg.get("event_date_real"),
                    }

                    import_data = {
                        "reader_name": item.reader_name,
                        "reader_card_no": item.reader_card_no,
                        "reader_phone": item.reader_phone,
                        "activity_title": item.activity_title,
                        "activity_date": item.activity_date,
                    }

                    field_labels = {
                        "reader_name": "读者姓名",
                        "reader_card_no": "读者证号",
                        "reader_phone": "联系电话",
                        "activity_title": "活动名称",
                        "activity_date": "活动日期",
                    }

                    field_sources = {
                        "reader_name": "registrations",
                        "reader_card_no": "registrations",
                        "reader_phone": "registrations",
                        "activity_title": "events",
                        "activity_date": "events",
                    }

                    for field in ["reader_name", "reader_card_no", "reader_phone", "activity_title", "activity_date"]:
                        import_val = import_data.get(field)
                        online_val = online_data.get(field)
                        if import_val and online_val and import_val != online_val:
                            has_discrepancy = 1
                            discrepancy_fields.append(field)
                            discrepancy_details.append({
                                "field_name": field,
                                "field_label": field_labels[field],
                                "online_value": online_val,
                                "import_value": import_val,
                                "data_source": field_sources[field],
                            })

            deadline = (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S")

            form_status = "draft"
            if has_discrepancy:
                form_status = "correction_needed"

            business_priority = 0
            if has_discrepancy:
                business_priority = 100

            form_id = database.execute(
                """INSERT INTO reader_activity_forms
                   (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
                    activity_title, activity_date, form_status, source, import_batch_id,
                    has_discrepancy, discrepancy_fields, import_data, online_data,
                    business_priority, deadline, created_by, current_handler)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'import', ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    form_no,
                    registration_id,
                    event_id,
                    item.reader_name,
                    item.reader_card_no,
                    item.reader_phone,
                    item.activity_title,
                    item.activity_date,
                    form_status,
                    batch_id,
                    has_discrepancy,
                    json.dumps(discrepancy_details, ensure_ascii=False) if discrepancy_details else None,
                    json.dumps(import_data, ensure_ascii=False) if import_data else None,
                    json.dumps(online_data, ensure_ascii=False) if online_data else None,
                    business_priority,
                    deadline,
                    current_user["id"],
                    current_user["id"],
                ),
            )

            database.execute(
                """INSERT INTO processing_records (form_id, action, to_status, operator_id, operator_name, remark)
                   VALUES (?, 'import', ?, ?, ?, '批量导入创建')""",
                (form_id, form_status, current_user["id"], current_user["real_name"]),
            )

            if has_discrepancy:
                discrepancy_desc = "; ".join([
                    f"{d['field_label']}: 导入值='{d['import_value']}', 线上值='{d['online_value']}' (来源: {d['data_source']})"
                    for d in discrepancy_details
                ])
                database.execute(
                    """INSERT INTO exception_reasons (form_id, reason_type, description, detail)
                       VALUES (?, 'status_conflict', '导入数据与线上记录存在差异', ?)""",
                    (form_id, discrepancy_desc),
                )
                database.execute(
                    """INSERT INTO audit_notes (form_id, note_type, content, operator_id, operator_name)
                       VALUES (?, 'correction', ?, ?, ?)""",
                    (form_id, f"系统检测到{len(discrepancy_details)}处数据差异，请核实补正: {discrepancy_desc}",
                     current_user["id"], current_user["real_name"]),
                )

            new_form = database.query_one(
                "SELECT * FROM reader_activity_forms WHERE id = ?",
                (form_id,),
            )
            new_form["has_discrepancy"] = bool(new_form.get("has_discrepancy", 0))
            successes.append(ActivityFormResponse(**new_form))
            success_count += 1

        except Exception as e:
            failures.append(
                BatchFailureItem(
                    row_index=idx,
                    error_type="old_version",
                    error_message=f"导入失败: {str(e)}",
                    row_data=item_dict,
                )
            )
            database.execute(
                """INSERT INTO import_failures (batch_id, row_index, row_data, error_type, error_message)
                   VALUES (?, ?, ?, ?, ?)""",
                (batch_id, idx, json.dumps(item_dict, ensure_ascii=False), "old_version", str(e)),
            )
            failed_count += 1

    database.execute(
        """UPDATE import_batches
           SET success_count = ?, failed_count = ?, status = 'completed'
           WHERE batch_id = ?""",
        (success_count, failed_count, batch_id),
    )

    return BatchImportResponse(
        batch_id=batch_id,
        total_count=total_count,
        success_count=success_count,
        failed_count=failed_count,
        successes=successes,
        failures=failures,
    )


@router.get("/batches")
async def list_batches(
    current_user=Depends(get_current_user),
):
    batches = database.query_all(
        """SELECT b.*, u.real_name as imported_by_name
           FROM import_batches b
           LEFT JOIN users u ON b.imported_by = u.id
           ORDER BY b.created_at DESC"""
    )
    return batches


@router.get("/batches/{batch_id}")
async def get_batch_detail(
    batch_id: str,
    current_user=Depends(get_current_user),
):
    batch = database.query_one(
        """SELECT b.*, u.real_name as imported_by_name
           FROM import_batches b
           LEFT JOIN users u ON b.imported_by = u.id
           WHERE b.batch_id = ?""",
        (batch_id,),
    )
    if not batch:
        raise HTTPException(status_code=404, detail="批次不存在")

    failures = database.query_all(
        "SELECT * FROM import_failures WHERE batch_id = ? ORDER BY row_index",
        (batch_id,),
    )

    forms = database.query_all(
        "SELECT * FROM reader_activity_forms WHERE import_batch_id = ? ORDER BY created_at",
        (batch_id,),
    )
    forms = [{**f, "has_discrepancy": bool(f.get("has_discrepancy", 0))} for f in forms]

    return {
        "batch": batch,
        "forms": forms,
        "failures": failures,
    }


@router.get("/failures/{batch_id}")
async def get_batch_failures(
    batch_id: str,
    current_user=Depends(get_current_user),
):
    failures = database.query_all(
        "SELECT * FROM import_failures WHERE batch_id = ? ORDER BY row_index",
        (batch_id,),
    )
    return failures
