from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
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
    ROLE_NAMES,
)
from ..schemas import (
    ActivityFormCreate,
    ActivityFormUpdate,
    ActivityFormResponse,
    FormDetailResponse,
    FormStatusUpdate,
    DiscrepancyDetail,
    AttachmentResponse,
    ProcessingRecordResponse,
    AuditNoteResponse,
    ExceptionReasonResponse,
)

router = APIRouter()

STATUS_FLOW = {
    "draft": ["pending_review", "cancelled"],
    "pending_review": ["reviewing", "correction_needed", "cancelled"],
    "reviewing": ["archived", "correction_needed", "rejected"],
    "correction_needed": ["pending_review", "draft"],
    "archived": [],
    "cancelled": [],
    "rejected": [],
}

STATUS_LABELS = {
    "draft": "草稿",
    "pending_review": "待审核",
    "reviewing": "复核中",
    "correction_needed": "待补正",
    "archived": "已归档",
    "cancelled": "已取消",
    "rejected": "已驳回",
}


def _form_to_response(form: dict) -> dict:
    form_copy = dict(form)
    form_copy["has_discrepancy"] = bool(form_copy.get("has_discrepancy", 0))
    return form_copy


def _can_transition(from_status: str, to_status: str, role: str) -> bool:
    if to_status not in STATUS_FLOW.get(from_status, []):
        return False

    role_transitions = {
        ROLE_REGISTRAR: [
            ("draft", "pending_review"),
            ("correction_needed", "pending_review"),
        ],
        ROLE_SUPERVISOR: [
            ("pending_review", "reviewing"),
            ("pending_review", "correction_needed"),
        ],
        ROLE_REVIEWER: [
            ("reviewing", "archived"),
            ("reviewing", "correction_needed"),
            ("reviewing", "rejected"),
        ],
    }

    return (from_status, to_status) in role_transitions.get(role, [])


@router.get("", response_model=List[ActivityFormResponse])
async def list_forms(
    status: Optional[str] = None,
    source: Optional[str] = None,
    reader_card_no: Optional[str] = None,
    has_discrepancy: Optional[bool] = None,
    current_user=Depends(get_current_user),
):
    sql = "SELECT * FROM reader_activity_forms WHERE 1=1"
    params = []

    if current_user["role"] == ROLE_REGISTRAR:
        sql += " AND (created_by = ? OR form_status IN ('draft', 'correction_needed'))"
        params.append(current_user["id"])
    elif current_user["role"] == ROLE_SUPERVISOR:
        sql += " AND form_status IN ('pending_review', 'reviewing', 'correction_needed')"
    elif current_user["role"] == ROLE_REVIEWER:
        sql += " AND form_status IN ('reviewing', 'archived', 'rejected')"

    if status:
        sql += " AND form_status = ?"
        params.append(status)
    if source:
        sql += " AND source = ?"
        params.append(source)
    if reader_card_no:
        sql += " AND reader_card_no LIKE ?"
        params.append(f"%{reader_card_no}%")
    if has_discrepancy is not None:
        sql += " AND has_discrepancy = ?"
        params.append(1 if has_discrepancy else 0)

    sql += " ORDER BY updated_at DESC"
    forms = database.query_all(sql, tuple(params))
    return [_form_to_response(f) for f in forms]


@router.get("/{form_id}", response_model=FormDetailResponse)
async def get_form_detail(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE id = ?",
        (form_id,),
    )
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    attachments = database.query_all(
        "SELECT * FROM attachments WHERE form_id = ? ORDER BY uploaded_at DESC",
        (form_id,),
    )

    records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )

    audit_notes = database.query_all(
        "SELECT * FROM audit_notes WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )

    exceptions = database.query_all(
        "SELECT * FROM exception_reasons WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )
    exceptions = [{**e, "resolved": bool(e["resolved"])} for e in exceptions]

    registration_info = None
    if form["registration_id"]:
        registration_info = database.query_one(
            "SELECT * FROM registrations WHERE id = ?",
            (form["registration_id"],),
        )

    event_info = None
    if form["event_id"]:
        event_info = database.query_one(
            "SELECT * FROM events WHERE id = ?",
            (form["event_id"],),
        )

    discrepancies = []
    if form.get("has_discrepancy") and form.get("discrepancy_fields"):
        try:
            fields = json.loads(form["discrepancy_fields"])
        except (json.JSONDecodeError, TypeError):
            fields = []

        for field in fields:
            online_val = None
            import_val = None

            if registration_info and field in registration_info:
                online_val = str(registration_info[field])
            elif field in form:
                online_val = str(form[field])

            import_val = _get_import_value(form, field)

            discrepancies.append(
                DiscrepancyDetail(
                    field_name=field,
                    online_value=online_val,
                    import_value=import_val,
                )
            )

    form_resp = _form_to_response(form)
    return FormDetailResponse(
        **form_resp,
        attachments=attachments,
        processing_records=records,
        audit_notes=audit_notes,
        exception_reasons=exceptions,
        discrepancies=discrepancies,
        registration_info=registration_info,
        event_info=event_info,
    )


def _get_import_value(form: dict, field: str) -> Optional[str]:
    import_map = {
        "reader_phone": form.get("reader_phone"),
        "activity_date": form.get("activity_date"),
        "reader_name": form.get("reader_name"),
        "activity_title": form.get("activity_title"),
    }
    return import_map.get(field)


@router.post("", response_model=ActivityFormResponse)
async def create_form(
    form_data: ActivityFormCreate,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    form_no = f"RAF{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:4].upper()}"

    deadline = (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S")

    form_id = database.execute(
        """INSERT INTO reader_activity_forms
           (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
            activity_title, activity_date, form_status, source, deadline, created_by, current_handler)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)""",
        (
            form_no,
            form_data.registration_id,
            form_data.event_id,
            form_data.reader_name,
            form_data.reader_card_no,
            form_data.reader_phone,
            form_data.activity_title,
            form_data.activity_date,
            form_data.source or "online",
            deadline,
            current_user["id"],
            current_user["id"],
        ),
    )

    database.execute(
        """INSERT INTO processing_records (form_id, action, to_status, operator_id, operator_name, remark)
           VALUES (?, 'create', 'draft', ?, ?, '创建读者活动单')""",
        (form_id, current_user["id"], current_user["real_name"]),
    )

    new_form = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    return _form_to_response(new_form)


@router.put("/{form_id}", response_model=ActivityFormResponse)
async def update_form(
    form_id: int,
    form_data: ActivityFormUpdate,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    form = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    if form["form_status"] not in ("draft", "correction_needed"):
        raise HTTPException(status_code=400, detail="当前状态不可编辑")

    if form["created_by"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="只能编辑自己创建的活动单")

    update_fields = []
    params = []

    if form_data.reader_name is not None:
        update_fields.append("reader_name = ?")
        params.append(form_data.reader_name)
    if form_data.reader_phone is not None:
        update_fields.append("reader_phone = ?")
        params.append(form_data.reader_phone)
    if form_data.activity_title is not None:
        update_fields.append("activity_title = ?")
        params.append(form_data.activity_title)
    if form_data.activity_date is not None:
        update_fields.append("activity_date = ?")
        params.append(form_data.activity_date)

    if not update_fields:
        return _form_to_response(form)

    update_fields.append("updated_at = datetime('now')")
    update_fields.append("version = version + 1")
    params.append(form_id)

    database.execute(
        f"UPDATE reader_activity_forms SET {', '.join(update_fields)} WHERE id = ?",
        tuple(params),
    )

    if form_data.remark:
        database.execute(
            """INSERT INTO processing_records (form_id, action, operator_id, operator_name, remark)
               VALUES (?, 'update', ?, ?, ?)""",
            (form_id, current_user["id"], current_user["real_name"], form_data.remark),
        )

    updated = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    return _form_to_response(updated)


@router.post("/{form_id}/status", response_model=ActivityFormResponse)
async def update_form_status(
    form_id: int,
    status_data: FormStatusUpdate,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    from_status = form["form_status"]
    to_status = status_data.target_status

    if not _can_transition(from_status, to_status, current_user["role"]):
        raise HTTPException(
            status_code=400,
            detail=f"无法从{STATUS_LABELS.get(from_status, from_status)}状态变更为{STATUS_LABELS.get(to_status, to_status)}",
        )

    next_handler = None
    if to_status == "pending_review":
        next_handler = _get_user_by_role(ROLE_SUPERVISOR)
    elif to_status == "reviewing":
        next_handler = _get_user_by_role(ROLE_REVIEWER)
    elif to_status == "correction_needed":
        next_handler = form["created_by"]

    database.execute(
        """UPDATE reader_activity_forms
           SET form_status = ?, current_handler = ?, updated_at = datetime('now'), version = version + 1
           WHERE id = ?""",
        (to_status, next_handler, form_id),
    )

    action_map = {
        "pending_review": "submit",
        "reviewing": "approve",
        "correction_needed": "request_correction",
        "archived": "archive",
        "cancelled": "cancel",
        "rejected": "reject",
    }

    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (
            form_id,
            action_map.get(to_status, "status_change"),
            from_status,
            to_status,
            current_user["id"],
            current_user["real_name"],
            status_data.remark or "",
        ),
    )

    if status_data.reason_type and status_data.reason_description:
        database.execute(
            """INSERT INTO exception_reasons (form_id, reason_type, description, detail)
               VALUES (?, ?, ?, ?)""",
            (form_id, status_data.reason_type, status_data.reason_description, status_data.remark),
        )

    updated = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    return _form_to_response(updated)


def _get_user_by_role(role: str):
    user = database.query_one("SELECT id FROM users WHERE role = ? LIMIT 1", (role,))
    return user["id"] if user else None


@router.get("/{form_id}/attachments", response_model=List[AttachmentResponse])
async def get_form_attachments(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT id FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    attachments = database.query_all(
        "SELECT * FROM attachments WHERE form_id = ? ORDER BY uploaded_at DESC",
        (form_id,),
    )
    return attachments
