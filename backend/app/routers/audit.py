from fastapi import APIRouter, Depends, HTTPException
from typing import List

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
    AuditNoteCreate,
    AuditNoteResponse,
    ProcessingRecordResponse,
    ExceptionReasonResponse,
)

router = APIRouter()

ROLE_VISIBLE_NOTE_TYPES = {
    ROLE_REGISTRAR: ["correction", "review"],
    ROLE_SUPERVISOR: ["correction", "review", "internal"],
    ROLE_REVIEWER: ["correction", "review", "internal", "final"],
}

ROLE_CAN_CREATE_NOTE_TYPES = {
    ROLE_REGISTRAR: ["correction"],
    ROLE_SUPERVISOR: ["review", "internal"],
    ROLE_REVIEWER: ["review", "internal", "final"],
}


def _get_form_with_access_check(form_id: int, current_user: dict, require_edit: bool = False):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE id = ?",
        (form_id,),
    )
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    from .activity_forms import _can_view_form

    if not _can_view_form(form, current_user["role"]):
        raise HTTPException(
            status_code=403,
            detail=f"{ROLE_NAMES.get(current_user['role'], current_user['role'])}无权访问此活动单",
        )

    return form


@router.get("/forms/{form_id}/records", response_model=List[ProcessingRecordResponse])
async def get_form_processing_records(
    form_id: int,
    current_user=Depends(get_current_user),
):
    _get_form_with_access_check(form_id, current_user)

    records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )
    return records


@router.get("/forms/{form_id}/notes", response_model=List[AuditNoteResponse])
async def get_form_audit_notes(
    form_id: int,
    current_user=Depends(get_current_user),
):
    _get_form_with_access_check(form_id, current_user)

    query = "SELECT * FROM audit_notes WHERE form_id = ?"
    params = [form_id]

    visible_types = ROLE_VISIBLE_NOTE_TYPES.get(current_user["role"], [])
    if visible_types:
        placeholders = ",".join(["?"] * len(visible_types))
        query += f" AND note_type IN ({placeholders})"
        params.extend(visible_types)

    query += " ORDER BY created_at DESC"
    notes = database.query_all(query, tuple(params))
    return notes


@router.post("/forms/{form_id}/notes", response_model=AuditNoteResponse)
async def add_audit_note(
    form_id: int,
    note: AuditNoteCreate,
    current_user=Depends(get_current_user),
):
    form = _get_form_with_access_check(form_id, current_user)

    allowed_types = ROLE_CAN_CREATE_NOTE_TYPES.get(current_user["role"], [])
    if note.note_type not in allowed_types:
        raise HTTPException(
            status_code=403,
            detail=f"{ROLE_NAMES.get(current_user['role'], current_user['role'])}不能创建此类型的审计备注。允许类型：{', '.join(allowed_types)}",
        )

    note_id = database.execute(
        """INSERT INTO audit_notes (form_id, note_type, content, operator_id, operator_name)
           VALUES (?, ?, ?, ?, ?)""",
        (
            form_id,
            note.note_type,
            note.content,
            current_user["id"],
            current_user["real_name"],
        ),
    )

    from .activity_forms import _record_action

    _record_action(
        form_id=form_id,
        action=f"add_note_{note.note_type}",
        operator_id=current_user["id"],
        operator_name=current_user["real_name"],
        remark=f"添加{note.note_type}类型审计备注",
        from_status=form["form_status"],
        to_status=form["form_status"],
    )

    new_note = database.query_one("SELECT * FROM audit_notes WHERE id = ?", (note_id,))
    return new_note


@router.get("/forms/{form_id}/exceptions", response_model=List[ExceptionReasonResponse])
async def get_form_exceptions(
    form_id: int,
    current_user=Depends(get_current_user),
):
    _get_form_with_access_check(form_id, current_user)

    query = "SELECT * FROM exception_reasons WHERE form_id = ?"
    params = [form_id]

    if current_user["role"] == ROLE_REGISTRAR:
        query += " AND resolved = 0"

    query += " ORDER BY created_at DESC"
    exceptions = database.query_all(query, tuple(params))
    return [{**e, "resolved": bool(e["resolved"])} for e in exceptions]


@router.post("/exceptions/{exception_id}/resolve")
async def resolve_exception(
    exception_id: int,
    current_user=Depends(require_role([ROLE_REGISTRAR, ROLE_SUPERVISOR])),
):
    exception = database.query_one(
        "SELECT * FROM exception_reasons WHERE id = ?",
        (exception_id,),
    )
    if not exception:
        raise HTTPException(status_code=404, detail="异常原因不存在")

    form = _get_form_with_access_check(exception["form_id"], current_user, require_edit=True)

    if current_user["role"] == ROLE_REGISTRAR and form["form_status"] != "correction_needed":
        raise HTTPException(status_code=400, detail="仅在待补正状态下可标记异常为已解决")

    if current_user["role"] == ROLE_REGISTRAR and form["created_by"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="只能解决自己创建活动单的异常")

    database.execute(
        """UPDATE exception_reasons
           SET resolved = 1, resolved_at = datetime('now'), resolved_by = ?
           WHERE id = ?""",
        (current_user["id"], exception_id),
    )

    from .activity_forms import _record_action

    _record_action(
        form_id=exception["form_id"],
        action="resolve_exception",
        operator_id=current_user["id"],
        operator_name=current_user["real_name"],
        remark=f"标记异常已解决：{exception['description']}",
        from_status=form["form_status"],
        to_status=form["form_status"],
    )

    remaining = database.query_one(
        "SELECT COUNT(*) as cnt FROM exception_reasons WHERE form_id = ? AND resolved = 0",
        (exception["form_id"],),
    )
    if remaining and remaining["cnt"] == 0 and form["form_status"] == "correction_needed":
        database.execute(
            "UPDATE reader_activity_forms SET has_discrepancy = 0, updated_at = datetime('now') WHERE id = ?",
            (exception["form_id"],),
        )

    return {"message": "异常已标记为已解决", "exception_id": exception_id}


@router.get("/trail/{form_id}")
async def get_full_audit_trail(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = _get_form_with_access_check(form_id, current_user)

    records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at",
        (form_id,),
    )

    notes_query = "SELECT * FROM audit_notes WHERE form_id = ?"
    notes_params = [form_id]
    visible_types = ROLE_VISIBLE_NOTE_TYPES.get(current_user["role"], [])
    if visible_types:
        placeholders = ",".join(["?"] * len(visible_types))
        notes_query += f" AND note_type IN ({placeholders})"
        notes_params.extend(visible_types)
    notes_query += " ORDER BY created_at"
    notes = database.query_all(notes_query, tuple(notes_params))

    exceptions_query = "SELECT * FROM exception_reasons WHERE form_id = ?"
    exc_params = [form_id]
    if current_user["role"] == ROLE_REGISTRAR:
        exceptions_query += " AND resolved = 0"
    exceptions_query += " ORDER BY created_at"
    exceptions = database.query_all(exceptions_query, tuple(exc_params))
    exceptions = [{**e, "resolved": bool(e["resolved"])} for e in exceptions]

    trail = []
    for r in records:
        trail.append({
            "type": "processing",
            "time": r["created_at"],
            "action": r["action"],
            "operator": r.get("operator_name", "系统"),
            "detail": r.get("remark", ""),
            "from_status": r.get("from_status"),
            "to_status": r.get("to_status"),
        })

    for n in notes:
        trail.append({
            "type": "audit_note",
            "time": n["created_at"],
            "action": n["note_type"],
            "operator": n.get("operator_name", "系统"),
            "detail": n["content"],
        })

    for e in exceptions:
        trail.append({
            "type": "exception",
            "time": e["created_at"],
            "action": e["reason_type"],
            "operator": "系统",
            "detail": e["description"],
            "resolved": e["resolved"],
        })

    trail.sort(key=lambda x: x["time"])

    return {
        "form_id": form_id,
        "form_no": form["form_no"],
        "form_status": form["form_status"],
        "trail": trail,
        "total_events": len(trail),
    }
