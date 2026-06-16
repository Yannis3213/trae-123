from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime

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
    event_id: int = None,
    status: str = None,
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
    return registrations


@router.get("/{reg_id}", response_model=RegistrationResponse)
async def get_registration(
    reg_id: int,
    current_user=Depends(get_current_user),
):
    reg = database.query_one(
        "SELECT * FROM registrations WHERE id = ?",
        (reg_id,),
    )
    if not reg:
        raise HTTPException(status_code=404, detail="报名记录不存在")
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

    _sync_form_status_from_registration(reg_id, reg.event_id, "registered")

    new_reg = database.query_one("SELECT * FROM registrations WHERE id = ?", (reg_id,))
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
    _sync_form_status_from_registration(reg_id, reg["event_id"], "queued")

    return {"message": "已加入队列", "status": "queued"}


def _sync_form_status_from_registration(reg_id: int, event_id: int, status: str):
    form = database.query_one(
        "SELECT * FROM reader_activity_forms WHERE registration_id = ?",
        (reg_id,),
    )
    if not form:
        reg = database.query_one("SELECT * FROM registrations WHERE id = ?", (reg_id,))
        event = database.query_one("SELECT * FROM events WHERE id = ?", (event_id,))
        import uuid
        form_no = f"RAF{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:4].upper()}"
        database.execute(
            """INSERT INTO reader_activity_forms
               (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
                activity_title, activity_date, form_status, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                form_no,
                reg_id,
                event_id,
                reg["reader_name"],
                reg["reader_card_no"],
                reg["reader_phone"],
                event["title"] if event else None,
                event["event_date"] if event else None,
                "draft",
                "online",
            ),
        )
