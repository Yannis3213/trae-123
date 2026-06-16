from fastapi import APIRouter, Depends, HTTPException
from typing import List

from .. import database
from ..auth import (
    get_current_user,
    require_role,
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_REVIEWER,
)
from ..schemas import (
    AuditNoteCreate,
    AuditNoteResponse,
    ProcessingRecordResponse,
    ExceptionReasonResponse,
)

router = APIRouter()


@router.get("/forms/{form_id}/records", response_model=List[ProcessingRecordResponse])
async def get_form_processing_records(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT id FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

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
    form = database.query_one("SELECT id FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    notes = database.query_all(
        "SELECT * FROM audit_notes WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )
    return notes


@router.post("/forms/{form_id}/notes", response_model=AuditNoteResponse)
async def add_audit_note(
    form_id: int,
    note: AuditNoteCreate,
    current_user=Depends(require_role([ROLE_SUPERVISOR, ROLE_REVIEWER])),
):
    form = database.query_one("SELECT id FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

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

    new_note = database.query_one("SELECT * FROM audit_notes WHERE id = ?", (note_id,))
    return new_note


@router.get("/forms/{form_id}/exceptions", response_model=List[ExceptionReasonResponse])
async def get_form_exceptions(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT id FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    exceptions = database.query_all(
        "SELECT * FROM exception_reasons WHERE form_id = ? ORDER BY created_at DESC",
        (form_id,),
    )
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

    database.execute(
        """UPDATE exception_reasons
           SET resolved = 1, resolved_at = datetime('now'), resolved_by = ?
           WHERE id = ?""",
        (current_user["id"], exception_id),
    )

    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE id = ?",
        (exception["form_id"],),
    )
    if form:
        remaining = database.query_one(
            "SELECT COUNT(*) as cnt FROM exception_reasons WHERE form_id = ? AND resolved = 0",
            (exception["form_id"],),
        )
        if remaining and remaining["cnt"] == 0 and form["form_status"] == "correction_needed":
            database.execute(
                "UPDATE reader_activity_forms SET has_discrepancy = 0 WHERE id = ?",
                (exception["form_id"],),
            )

    return {"message": "异常已标记为已解决", "exception_id": exception_id}


@router.get("/trail/{form_id}")
async def get_full_audit_trail(
    form_id: int,
    current_user=Depends(get_current_user),
):
    form = database.query_one("SELECT * FROM reader_activity_forms WHERE id = ?", (form_id,))
    if not form:
        raise HTTPException(status_code=404, detail="读者活动单不存在")

    records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at",
        (form_id,),
    )

    notes = database.query_all(
        "SELECT * FROM audit_notes WHERE form_id = ? ORDER BY created_at",
        (form_id,),
    )

    exceptions = database.query_all(
        "SELECT * FROM exception_reasons WHERE form_id = ? ORDER BY created_at",
        (form_id,),
    )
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
        "trail": trail,
        "total_events": len(trail),
    }
