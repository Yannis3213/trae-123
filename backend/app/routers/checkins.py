from fastapi import APIRouter, Depends, HTTPException
from typing import List, Optional
from datetime import datetime
import json

from .. import database
from ..auth import (
    get_current_user,
    require_role,
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
)
from ..schemas import CheckinCreate

router = APIRouter()


@router.get("")
async def list_checkins(
    event_id: Optional[int] = None,
    registration_id: Optional[int] = None,
    include_form: Optional[bool] = False,
    current_user=Depends(get_current_user),
):
    sql = """
        SELECT c.*, r.reader_name, r.reader_card_no, e.title as event_title,
               r.id as reg_id, r.status as reg_status
        FROM checkins c
        LEFT JOIN registrations r ON c.registration_id = r.id
        LEFT JOIN events e ON c.event_id = e.id
        WHERE 1=1
    """
    params = []
    if event_id:
        sql += " AND c.event_id = ?"
        params.append(event_id)
    if registration_id:
        sql += " AND c.registration_id = ?"
        params.append(registration_id)
    sql += " ORDER BY c.checkin_time DESC"
    checkins = database.query_all(sql, tuple(params))

    if include_form:
        for c in checkins:
            if c.get("reg_id"):
                form = database.query_one(
                    "SELECT id, form_no, form_status, has_discrepancy, current_handler, deadline, updated_at, discrepancy_fields FROM reader_activity_forms WHERE registration_id = ?",
                    (c["reg_id"],),
                )
                if form:
                    form_dict = dict(form)
                    form_dict["has_discrepancy"] = bool(form_dict["has_discrepancy"])
                    if form_dict.get("discrepancy_fields"):
                        try:
                            form_dict["discrepancies"] = json.loads(form_dict["discrepancy_fields"])
                        except (json.JSONDecodeError, TypeError):
                            form_dict["discrepancies"] = []
                    c["activity_form"] = form_dict
                else:
                    c["activity_form"] = None

    return checkins


@router.post("")
async def create_checkin(
    checkin: CheckinCreate,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    reg = database.query_one(
        "SELECT * FROM registrations WHERE id = ?",
        (checkin.registration_id,),
    )
    if not reg:
        raise HTTPException(status_code=404, detail="报名记录不存在")

    existing = database.query_one(
        "SELECT * FROM checkins WHERE registration_id = ?",
        (checkin.registration_id,),
    )
    if existing:
        raise HTTPException(status_code=400, detail="该读者已签到")

    checkin_id = database.execute(
        """INSERT INTO checkins (registration_id, event_id, checkin_method, operator_id)
           VALUES (?, ?, ?, ?)""",
        (
            checkin.registration_id,
            reg["event_id"],
            checkin.checkin_method,
            current_user["id"],
        ),
    )

    database.execute(
        "UPDATE registrations SET status = 'checked_in' WHERE id = ?",
        (checkin.registration_id,),
    )

    form_info = _sync_form_after_checkin(reg["id"], current_user)

    result = {
        "id": checkin_id,
        "message": "签到成功",
        "registration_status": "checked_in",
    }
    if form_info:
        result["activity_form"] = form_info

    return result


def _sync_form_after_checkin(registration_id: int, current_user):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE registration_id = ?",
        (registration_id,),
    )

    from .activity_forms import _record_action, _record_audit_note

    operator_id = current_user["id"] if current_user else None
    operator_name = current_user["real_name"] if current_user else "系统"

    if form:
        database.execute(
            """UPDATE reader_activity_forms
               SET updated_at = datetime('now'), version = version + 1
               WHERE id = ?""",
            (form["id"],),
        )

        _record_action(
            form_id=form["id"],
            action="checkin",
            operator_id=operator_id,
            operator_name=operator_name,
            remark=f"读者签到完成，签到方式：{current_user and current_user.get('checkin_method', '系统签到')}",
            from_status=form["form_status"],
            to_status=form["form_status"],
        )

        _record_audit_note(
            form_id=form["id"],
            note_type="review",
            content="读者已完成活动现场签到，签到证据已确认",
            operator_id=operator_id,
            operator_name=operator_name,
        )

        return {
            "id": form["id"],
            "form_no": form["form_no"],
            "form_status": form["form_status"],
            "has_discrepancy": bool(form["has_discrepancy"]),
            "updated_at": form["updated_at"],
        }
    else:
        reg = database.query_one(
            "SELECT * FROM registrations WHERE id = ?",
            (registration_id,),
        )
        if reg:
            from .registrations import _sync_form_status_from_registration

            form_id = _sync_form_status_from_registration(
                registration_id, reg["event_id"], "checked_in", current_user
            )
            if form_id:
                _record_action(
                    form_id=form_id,
                    action="checkin",
                    operator_id=operator_id,
                    operator_name=operator_name,
                    remark="签到时自动创建并同步读者活动单",
                    from_status=None,
                    to_status="draft",
                )
                form = database.query_one(
                    "SELECT id, form_no, form_status, has_discrepancy FROM reader_activity_forms WHERE id = ?",
                    (form_id,),
                )
                if form:
                    return {
                        **dict(form),
                        "has_discrepancy": bool(form["has_discrepancy"]),
                    }

    return None
