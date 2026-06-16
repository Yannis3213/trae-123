from fastapi import APIRouter, Depends, HTTPException
from typing import List

from .. import database
from ..auth import get_current_user, require_role, ROLE_REGISTRAR, ROLE_SUPERVISOR, ROLE_REVIEWER
from ..schemas import EventCreate, EventResponse

router = APIRouter()


@router.get("", response_model=List[EventResponse])
async def list_events(
    status: str = None,
    current_user=Depends(get_current_user),
):
    if status:
        events = database.query_all(
            "SELECT * FROM events WHERE status = ? ORDER BY created_at DESC",
            (status,),
        )
    else:
        events = database.query_all(
            "SELECT * FROM events ORDER BY created_at DESC"
        )
    return events


@router.get("/{event_id}", response_model=EventResponse)
async def get_event(
    event_id: int,
    current_user=Depends(get_current_user),
):
    event = database.query_one(
        "SELECT * FROM events WHERE id = ?",
        (event_id,),
    )
    if not event:
        raise HTTPException(status_code=404, detail="活动不存在")
    return event


@router.post("", response_model=EventResponse)
async def create_event(
    event: EventCreate,
    current_user=Depends(require_role([ROLE_REGISTRAR])),
):
    event_id = database.execute(
        """INSERT INTO events (title, description, event_date, location, max_participants, created_by)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (
            event.title,
            event.description,
            event.event_date,
            event.location,
            event.max_participants or 0,
            current_user["id"],
        ),
    )
    new_event = database.query_one("SELECT * FROM events WHERE id = ?", (event_id,))
    return new_event
