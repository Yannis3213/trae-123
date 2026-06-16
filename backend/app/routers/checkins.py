from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime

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
    event_id: int = None,
    registration_id: int = None,
    current_user=Depends(get_current_user),
):
    sql = """
        SELECT c.*, r.reader_name, r.reader_card_no, e.title as event_title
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

    _sync_form_after_checkin(reg["id"])

    return {
        "id": checkin_id,
        "message": "签到成功",
    }


def _sync_form_after_checkin(registration_id: int):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE registration_id = ?",
        (registration_id,),
    )
    if form:
        database.execute(
            """UPDATE reader_activity_forms
               SET updated_at = datetime('now')
               WHERE id = ?""",
            (form["id"],),
        )
        database.execute(
            """INSERT INTO processing_records (form_id, action, operator_id, operator_name, remark)
               VALUES (?, 'checkin', ?, ?, '读者签到完成')""",
            (form["id"], None, "系统"),
        )
