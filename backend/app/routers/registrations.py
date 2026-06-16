from fastapi import APIRouter, Depends, HTTPException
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
)
from ..schemas import RegistrationCreate, RegistrationResponse

router = APIRouter()


@router.get("", response_model=List[RegistrationResponse])
async def list_registrations(
    event_id: Optional[int] = None,
    status: Optional[str] = None,
    include_form: Optional[bool] = False,
    current_user=Depends(get_current_user),
):
    sql = "SELECT * FROM registrations WHERE 1=1"
    params = []
    if event_id:
        sql += " AND event_id = ?"
        params.append(event_id)
    if status:
        sql += " AND status = ?"
        params.append(status)
    sql += " ORDER BY created_at DESC"
    registrations = database.query_all(sql, tuple(params))

    if include_form:
        for reg in registrations:
            form = database.query_one(
                "SELECT id, form_no, form_status, has_discrepancy, current_handler, deadline, updated_at, discrepancy_fields FROM reader_activity_forms WHERE registration_id = ?",
                (reg["id"],),
            )
            if form:
                form_dict = dict(form)
                form_dict["has_discrepancy"] = bool(form_dict["has_discrepancy"])
                if form_dict.get("discrepancy_fields"):
                    try:
                        form_dict["discrepancies"] = json.loads(form_dict["discrepancy_fields"])
                    except (json.JSONDecodeError, TypeError):
                        form_dict["discrepancies"] = []
                reg["activity_form"] = form_dict
            else:
                reg["activity_form"] = None

    return registrations


@router.get("/{reg_id}", response_model=RegistrationResponse)
async def get_registration(
    reg_id: int,
    include_form: Optional[bool] = False,
    current_user=Depends(get_current_user),
):
    reg = database.query_one(
        "SELECT * FROM registrations WHERE id = ?",
        (reg_id,),
    )
    if not reg:
        raise HTTPException(status_code=404, detail="报名记录不存在")

    if include_form:
        form = database.query_one(
            "SELECT id, form_no, form_status, has_discrepancy, current_handler, deadline, updated_at, discrepancy_fields FROM reader_activity_forms WHERE registration_id = ?",
            (reg_id,),
        )
        if form:
            form_dict = dict(form)
            form_dict["has_discrepancy"] = bool(form_dict["has_discrepancy"])
            if form_dict.get("discrepancy_fields"):
                try:
                    form_dict["discrepancies"] = json.loads(form_dict["discrepancy_fields"])
                except (json.JSONDecodeError, TypeError):
                    form_dict["discrepancies"] = []
            reg["activity_form"] = form_dict
        else:
            reg["activity_form"] = None

    return reg


@router.post("", response_model=RegistrationResponse)
async def create_registration(
    reg: RegistrationCreate,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    existing = database.query_one(
        "SELECT * FROM registrations WHERE event_id = ? AND reader_card_no = ?",
        (reg.event_id, reg.reader_card_no),
    )
    if existing:
        raise HTTPException(status_code=400, detail="该读者已报名此活动")

    event = database.query_one("SELECT * FROM events WHERE id = ?", (reg.event_id,))
    if not event:
        raise HTTPException(status_code=404, detail="活动不存在")

    reg_id = database.execute(
        """INSERT INTO registrations (event_id, reader_name, reader_card_no, reader_phone, status, registered_at)
           VALUES (?, ?, ?, ?, 'registered', ?)""",
        (
            reg.event_id,
            reg.reader_name,
            reg.reader_card_no,
            reg.reader_phone,
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        ),
    )

    form_id = _sync_form_status_from_registration(
        reg_id, reg.event_id, "registered", current_user
    )

    new_reg = database.query_one("SELECT * FROM registrations WHERE id = ?", (reg_id,))
    if form_id:
        form = database.query_one(
            "SELECT id, form_no, form_status, has_discrepancy, current_handler, deadline FROM reader_activity_forms WHERE id = ?",
            (form_id,),
        )
        if form:
            new_reg["activity_form"] = {
                **dict(form),
                "has_discrepancy": bool(form["has_discrepancy"]),
            }
    return new_reg


@router.post("/{reg_id}/queue")
async def queue_registration(
    reg_id: int,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    reg = database.query_one("SELECT * FROM registrations WHERE id = ?", (reg_id,))
    if not reg:
        raise HTTPException(status_code=404, detail="报名记录不存在")

    database.execute(
        "UPDATE registrations SET status = 'queued' WHERE id = ?",
        (reg_id,),
    )
    form_id = _sync_form_status_from_registration(
        reg_id, reg["event_id"], "queued", current_user
    )

    result = {"message": "已加入队列", "status": "queued"}
    if form_id:
        form = database.query_one(
            "SELECT id, form_no, form_status FROM reader_activity_forms WHERE id = ?",
            (form_id,),
        )
        result["activity_form"] = dict(form) if form else None

    return result


def _sync_form_status_from_registration(
    reg_id: int,
    event_id: int,
    status: str,
    current_user,
):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE registration_id = ?",
        (reg_id,),
    )

    reg = database.query_one("SELECT * FROM registrations WHERE id = ?", (reg_id,))
    event = database.query_one("SELECT * FROM events WHERE id = ?", (event_id,))

    if not reg:
        return None

    deadline = (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S")

    if not form:
        form_no = f"RAF{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:4].upper()}"

        import_data = {}
        online_data = {}
        has_discrepancy = 0
        discrepancy_details = []

        if reg and event:
            online_data = {
                "reader_name": reg["reader_name"],
                "reader_card_no": reg["reader_card_no"],
                "reader_phone": reg.get("reader_phone"),
                "activity_title": event["title"],
                "activity_date": event["event_date"],
            }

        form_id = database.execute(
            """INSERT INTO reader_activity_forms
               (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
                activity_title, activity_date, form_status, source, has_discrepancy, discrepancy_fields,
                import_data, online_data, deadline, created_by, current_handler, version)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, 1)""",
            (
                form_no,
                reg_id,
                event_id,
                reg["reader_name"],
                reg["reader_card_no"],
                reg.get("reader_phone"),
                event["title"] if event else None,
                event["event_date"] if event else None,
                "online",
                0,
                None,
                json.dumps(import_data, ensure_ascii=False) if import_data else None,
                json.dumps(online_data, ensure_ascii=False) if online_data else None,
                deadline,
                current_user["id"] if current_user else None,
                current_user["id"] if current_user else None,
            ),
        )

        from .activity_forms import _record_action, _record_audit_note

        operator_id = current_user["id"] if current_user else None
        operator_name = current_user["real_name"] if current_user else "系统"

        _record_action(
            form_id=form_id,
            action="register",
            operator_id=operator_id,
            operator_name=operator_name,
            remark=f"活动报名自动创建读者活动单，报名状态：{status}",
            from_status=None,
            to_status="draft",
        )

        _record_audit_note(
            form_id=form_id,
            note_type="review",
            content=f"来自活动报名的读者活动单，活动：{event['title'] if event else '未知'}，报名时间：{reg['registered_at']}",
            operator_id=operator_id,
            operator_name=operator_name,
        )

        return form_id
    else:
        database.execute(
            "UPDATE reader_activity_forms SET updated_at = datetime('now'), version = version + 1 WHERE id = ?",
            (form["id"],),
        )

        from .activity_forms import _record_action

        operator_id = current_user["id"] if current_user else None
        operator_name = current_user["real_name"] if current_user else "系统"

        _record_action(
            form_id=form["id"],
            action="register_update",
            operator_id=operator_id,
            operator_name=operator_name,
            remark=f"报名状态变更为：{status}",
            from_status=form["form_status"],
            to_status=form["form_status"],
        )

        return form["id"]
