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

ROLE_VISIBLE_STATUSES = {
    ROLE_REGISTRAR: ["draft", "correction_needed", "pending_review", "reviewing"],
    ROLE_SUPERVISOR: ["pending_review", "reviewing", "correction_needed", "archived"],
    ROLE_REVIEWER: ["reviewing", "correction_needed", "archived", "rejected"],
}

ROLE_EDITABLE_STATUSES = {
    ROLE_REGISTRAR: ["draft", "correction_needed"],
}

ROLE_STATUS_ACTIONS = {
    ROLE_REGISTRAR: {
        "draft": ["pending_review"],
        "correction_needed": ["pending_review"],
    },
    ROLE_SUPERVISOR: {
        "pending_review": ["reviewing", "correction_needed"],
    },
    ROLE_REVIEWER: {
        "reviewing": ["archived", "correction_needed", "rejected"],
    },
}

ACTION_LABELS = {
    "create": "创建",
    "update": "更新",
    "submit": "提交审核",
    "approve": "审核通过",
    "request_correction": "退回补正",
    "archive": "复核归档",
    "cancel": "取消",
    "reject": "驳回",
    "register": "报名创建",
    "checkin": "签到完成",
    "import": "批量导入",
    "correction": "补正完成",
}


def _form_to_response(form: dict) -> dict:
    form_copy = dict(form)
    form_copy["has_discrepancy"] = bool(form_copy.get("has_discrepancy", 0))
    return form_copy


def _can_view_form(form: dict, role: str) -> bool:
    return form["form_status"] in ROLE_VISIBLE_STATUSES.get(role, [])


def _can_edit_form(form: dict, user: dict) -> bool:
    if user["role"] != ROLE_REGISTRAR:
        return False
    if form["form_status"] not in ROLE_EDITABLE_STATUSES.get(ROLE_REGISTRAR, []):
        return False
    if form["created_by"] != user["id"]:
        return False
    return True


def _can_transition_status(from_status: str, to_status: str, role: str) -> bool:
    role_actions = ROLE_STATUS_ACTIONS.get(role, {})
    allowed = role_actions.get(from_status, [])
    return to_status in allowed


def _record_action(
    form_id: int,
    action: str,
    operator_id: int,
    operator_name: str,
    remark: str = "",
    from_status: Optional[str] = None,
    to_status: Optional[str] = None,
):
    database.execute(
        """INSERT INTO processing_records
           (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_id, action, from_status, to_status, operator_id, operator_name, remark),
    )


def _record_exception(
    form_id: int,
    reason_type: str,
    description: str,
    detail: Optional[str] = None,
):
    database.execute(
        """INSERT INTO exception_reasons
           (form_id, reason_type, description, detail)
           VALUES (?, ?, ?, ?)""",
        (form_id, reason_type, description, detail),
    )


def _record_audit_note(
    form_id: int,
    note_type: str,
    content: str,
    operator_id: int,
    operator_name: str,
):
    database.execute(
        """INSERT INTO audit_notes
           (form_id, note_type, content, operator_id, operator_name)
           VALUES (?, ?, ?, ?, ?)""",
        (form_id, note_type, content, operator_id, operator_name),
    )


def _get_next_handler(to_status: str, form_creator_id: Optional[int]) -> Optional[int]:
    if to_status == "pending_review":
        user = database.query_one(
            "SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1",
            (ROLE_SUPERVISOR,),
        )
        return user["id"] if user else None
    elif to_status == "reviewing":
        user = database.query_one(
            "SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1",
            (ROLE_REVIEWER,),
        )
        return user["id"] if user else None
    elif to_status == "correction_needed":
        return form_creator_id
    return None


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

    visible_statuses = ROLE_VISIBLE_STATUSES.get(current_user["role"], [])
    if visible_statuses:
        placeholders = ",".join(["?"] * len(visible_statuses))
        sql += f" AND form_status IN ({placeholders})"
        params.extend(visible_statuses)

    if current_user["role"] == ROLE_REGISTRAR:
        sql += " AND (created_by = ? OR form_status IN ('draft', 'correction_needed'))"
        params.append(current_user["id"])

    if status:
        if status not in visible_statuses:
            raise HTTPException(status_code=403, detail="无权查看该状态的活动单")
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

    if not _can_view_form(form, current_user["role"]):
        raise HTTPException(
            status_code=403,
            detail=f"{ROLE_NAMES.get(current_user['role'], current_user['role'])}无权查看此状态的活动单",
        )

    attachments = database.query_all(
        "SELECT * FROM attachments WHERE form_id = ? ORDER BY uploaded_at DESC",
        (form_id,),
    )

    records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )

    audit_notes_query = "SELECT * FROM audit_notes WHERE form_id = ?"
    audit_params = [form_id]
    if current_user["role"] == ROLE_REGISTRAR:
        audit_notes_query += " AND note_type IN ('correction', 'review')"
    audit_notes_query += " ORDER BY created_at DESC"
    audit_notes = database.query_all(audit_notes_query, tuple(audit_params))

    exceptions_query = "SELECT * FROM exception_reasons WHERE form_id = ?"
    exc_params = [form_id]
    if current_user["role"] == ROLE_REGISTRAR:
        exceptions_query += " AND resolved = 0"
    exceptions_query += " ORDER BY created_at DESC"
    exceptions = database.query_all(exceptions_query, tuple(exc_params))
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

        if isinstance(fields, list) and len(fields) > 0 and isinstance(fields[0], dict):
            for d in fields:
                if registration_info and d.get("field_name") in registration_info:
                    d["online_value"] = str(registration_info[d["field_name"]])
                if event_info:
                    if d.get("field_name") == "activity_title":
                        d["online_value"] = event_info["title"]
                    elif d.get("field_name") == "activity_date":
                        d["online_value"] = event_info["event_date"]

                discrepancies.append(DiscrepancyDetail(**d))
        else:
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
                        field_label=field,
                        online_value=online_val,
                        import_value=import_val,
                        data_source="unknown",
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

    registration_id = form_data.registration_id
    event_id = form_data.event_id
    import_data = {}
    online_data = {}
    has_discrepancy = 0
    discrepancy_details = []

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

    form_data_dict = form_data.model_dump()
    import_data = {k: form_data_dict.get(k) for k in field_labels.keys()}

    if registration_id or event_id:
        online_data = {}
        reg = None
        evt = None

        if registration_id:
            reg = database.query_one(
                "SELECT * FROM registrations WHERE id = ?",
                (registration_id,),
            )
            if reg:
                online_data["reader_name"] = reg["reader_name"]
                online_data["reader_card_no"] = reg["reader_card_no"]
                online_data["reader_phone"] = reg.get("reader_phone")
                if not event_id:
                    event_id = reg.get("event_id")

        if event_id:
            evt = database.query_one(
                "SELECT * FROM events WHERE id = ?",
                (event_id,),
            )
            if evt:
                online_data["activity_title"] = evt["title"]
                online_data["activity_date"] = evt["event_date"]

        for field in field_labels.keys():
            import_val = import_data.get(field)
            online_val = online_data.get(field)
            if import_val and online_val and str(import_val) != str(online_val):
                has_discrepancy = 1
                discrepancy_details.append({
                    "field_name": field,
                    "field_label": field_labels[field],
                    "online_value": str(online_val),
                    "import_value": str(import_val),
                    "data_source": field_sources[field],
                })

    business_priority = 0
    if has_discrepancy and form_data.source == "import":
        business_priority = 100
    elif has_discrepancy:
        business_priority = 50

    form_id = database.execute(
        """INSERT INTO reader_activity_forms
           (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
            activity_title, activity_date, form_status, source, import_batch_id,
            has_discrepancy, discrepancy_fields, import_data, online_data,
            business_priority, deadline, created_by, current_handler, version)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)""",
        (
            form_no,
            registration_id,
            event_id,
            form_data.reader_name,
            form_data.reader_card_no,
            form_data.reader_phone,
            form_data.activity_title,
            form_data.activity_date,
            form_data.source or "online",
            form_data.import_batch_id,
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

    _record_action(
        form_id=form_id,
        action="create",
        operator_id=current_user["id"],
        operator_name=current_user["real_name"],
        remark="读者活动登记员发起创建读者活动单",
        from_status=None,
        to_status="draft",
    )

    if has_discrepancy:
        discrepancy_desc = "; ".join([
            f"{d['field_label']}: 输入值='{d['import_value']}', 线上值='{d['online_value']}' (来源: {d['data_source']})"
            for d in discrepancy_details
        ])
        _record_exception(
            form_id=form_id,
            reason_type="status_conflict",
            description="发起时检测到数据差异",
            detail=discrepancy_desc,
        )
        _record_audit_note(
            form_id=form_id,
            note_type="correction",
            content=f"系统检测到{len(discrepancy_details)}处数据差异，请核实补正: {discrepancy_desc}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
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

    if not _can_edit_form(form, current_user):
        if form["form_status"] not in ROLE_EDITABLE_STATUSES.get(ROLE_REGISTRAR, []):
            raise HTTPException(
                status_code=400,
                detail=f"当前状态为{STATUS_LABELS.get(form['form_status'], form['form_status'])}，不可编辑",
            )
        if form["created_by"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="只能编辑自己创建的活动单")
        raise HTTPException(status_code=403, detail="无权编辑此活动单")

    update_fields = []
    params = []
    changed_fields = []

    if form_data.reader_name is not None and form_data.reader_name != form["reader_name"]:
        update_fields.append("reader_name = ?")
        params.append(form_data.reader_name)
        changed_fields.append("reader_name")
    if form_data.reader_phone is not None and form_data.reader_phone != form.get("reader_phone"):
        update_fields.append("reader_phone = ?")
        params.append(form_data.reader_phone)
        changed_fields.append("reader_phone")
    if form_data.activity_title is not None and form_data.activity_title != form.get("activity_title"):
        update_fields.append("activity_title = ?")
        params.append(form_data.activity_title)
        changed_fields.append("activity_title")
    if form_data.activity_date is not None and form_data.activity_date != form.get("activity_date"):
        update_fields.append("activity_date = ?")
        params.append(form_data.activity_date)
        changed_fields.append("activity_date")

    if not update_fields:
        return _form_to_response(form)

    update_fields.append("updated_at = datetime('now')")
    update_fields.append("version = version + 1")

    if form["form_status"] == "correction_needed":
        update_fields.append("form_status = 'draft'")
        update_fields.append("has_discrepancy = 0")
        update_fields.append("discrepancy_fields = NULL")

    params.append(form_id)

    database.execute(
        f"UPDATE reader_activity_forms SET {', '.join(update_fields)} WHERE id = ?",
        tuple(params),
    )

    action_remark = f"更新字段: {', '.join(changed_fields)}"
    if form_data.remark:
        action_remark += f" - {form_data.remark}"

    action_type = "correction" if form["form_status"] == "correction_needed" else "update"
    from_status = form["form_status"]
    to_status = "draft" if form["form_status"] == "correction_needed" else from_status

    _record_action(
        form_id=form_id,
        action=action_type,
        operator_id=current_user["id"],
        operator_name=current_user["real_name"],
        remark=action_remark,
        from_status=from_status,
        to_status=to_status,
    )

    if form["form_status"] == "correction_needed":
        _record_audit_note(
            form_id=form_id,
            note_type="correction",
            content=f"补正完成：{form_data.remark or '已修正差异字段'}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
        )

        database.execute(
            "UPDATE exception_reasons SET resolved = 1, resolved_at = datetime('now'), resolved_by = ? WHERE form_id = ? AND resolved = 0",
            (current_user["id"], form_id),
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

    if not _can_view_form(form, current_user["role"]):
        raise HTTPException(status_code=403, detail="无权操作此活动单")

    from_status = form["form_status"]
    to_status = status_data.target_status

    if not _can_transition_status(from_status, to_status, current_user["role"]):
        allowed = ROLE_STATUS_ACTIONS.get(current_user["role"], {}).get(from_status, [])
        allowed_labels = [STATUS_LABELS.get(s, s) for s in allowed]
        if allowed:
            raise HTTPException(
                status_code=400,
                detail=f"{ROLE_NAMES.get(current_user['role'], current_user['role'])}无法从{STATUS_LABELS.get(from_status, from_status)}变更为{STATUS_LABELS.get(to_status, to_status)}。允许变更为：{', '.join(allowed_labels)}",
            )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"当前状态{STATUS_LABELS.get(from_status, from_status)}不允许变更",
            )

    next_handler = _get_next_handler(to_status, form["created_by"])

    action_map = {
        "pending_review": "submit",
        "reviewing": "approve",
        "correction_needed": "request_correction",
        "archived": "archive",
        "cancelled": "cancel",
        "rejected": "reject",
    }
    action = action_map.get(to_status, "status_change")

    database.execute(
        """UPDATE reader_activity_forms
           SET form_status = ?, current_handler = ?, updated_at = datetime('now'), version = version + 1
           WHERE id = ?""",
        (to_status, next_handler, form_id),
    )

    role_remark_prefix = {
        ROLE_REGISTRAR: "读者活动登记员",
        ROLE_SUPERVISOR: "读者活动审核主管",
        ROLE_REVIEWER: "图书馆复核负责人",
    }
    remark_prefix = role_remark_prefix.get(current_user["role"], "")
    full_remark = f"{remark_prefix}{status_data.remark or ACTION_LABELS.get(action, action)}"

    _record_action(
        form_id=form_id,
        action=action,
        operator_id=current_user["id"],
        operator_name=current_user["real_name"],
        remark=full_remark,
        from_status=from_status,
        to_status=to_status,
    )

    if to_status == "correction_needed":
        reason_type = status_data.reason_type or "missing_evidence"
        reason_desc = status_data.reason_description or "需补充材料或修正信息"
        _record_exception(
            form_id=form_id,
            reason_type=reason_type,
            description=reason_desc,
            detail=status_data.remark,
        )
        _record_audit_note(
            form_id=form_id,
            note_type="review",
            content=f"退回补正：{reason_desc} - {status_data.remark or ''}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
        )
    elif to_status == "reviewing":
        _record_audit_note(
            form_id=form_id,
            note_type="review",
            content=f"审核通过，送复核：{status_data.remark or '材料齐全，同意提交复核'}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
        )
    elif to_status == "archived":
        _record_audit_note(
            form_id=form_id,
            note_type="review",
            content=f"复核通过，完成归档：{status_data.remark or '流程完整，同意归档'}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
        )
    elif to_status == "pending_review":
        if from_status == "correction_needed":
            _record_audit_note(
                form_id=form_id,
                note_type="correction",
                content=f"补正后重新提交审核：{status_data.remark or '已修正问题'}",
                operator_id=current_user["id"],
                operator_name=current_user["real_name"],
            )
    elif to_status == "rejected":
        _record_audit_note(
            form_id=form_id,
            note_type="review",
            content=f"复核驳回：{status_data.remark or '不符合要求'}",
            operator_id=current_user["id"],
            operator_name=current_user["real_name"],
        )

    if status_data.reason_type and status_data.reason_description and to_status != "correction_needed":
        _record_exception(
            form_id=form_id,
            reason_type=status_data.reason_type,
            description=status_data.reason_description,
            detail=status_data.remark,
        )

    updated = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    return _form_to_response(updated)


@router.get("/{form_id}/attachments", response_model=List[AttachmentResponse])
async def get_form_attachments(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    if not _can_view_form(form, current_user["role"]):
        raise HTTPException(status_code=403, detail="无权查看此活动单的附件")

    attachments = database.query_all(
        "SELECT * FROM attachments WHERE form_id = ? ORDER BY uploaded_at DESC",
        (form_id,),
    )
    return attachments


@router.get("/by-registration/{reg_id}", response_model=Optional[ActivityFormResponse])
async def get_form_by_registration(
    reg_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE registration_id = ?",
        (reg_id,),
    )
    if not form:
        return None
    if not _can_view_form(form, current_user["role"]):
        return None
    return _form_to_response(form)
