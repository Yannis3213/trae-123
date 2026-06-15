from ninja import Schema
from datetime import date, datetime
from typing import Optional


class FeedingRecordIn(Schema):
    pond_name: str
    feeding_date: date
    feed_type: str
    feed_quantity: float
    category: str = "smooth"
    feeding_plan_summary: str = ""
    execution_summary: str = ""
    material_summary: str = ""
    is_urgent: bool = False
    is_overdue: bool = False


class FeedingRecordOut(Schema):
    id: int
    pond_name: str
    feeding_date: date
    feed_type: str
    feed_quantity: float
    status: str
    status_display: str
    category: str
    category_display: str
    current_handler_role: str
    current_handler_role_display: str
    current_handler_name: Optional[str] = None
    is_urgent: bool
    is_overdue: bool
    version: int
    feeding_plan_summary: str
    execution_summary: str
    material_summary: str
    created_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    attachments: list["AttachmentOut"] = []
    transitions: list["StateTransitionOut"] = []
    audit_notes: list["AuditNoteOut"] = []


class FeedingRecordUpdate(Schema):
    pond_name: Optional[str] = None
    feeding_date: Optional[date] = None
    feed_type: Optional[str] = None
    feed_quantity: Optional[float] = None
    category: Optional[str] = None
    feeding_plan_summary: Optional[str] = None
    execution_summary: Optional[str] = None
    material_summary: Optional[str] = None
    is_urgent: Optional[bool] = None
    is_overdue: Optional[bool] = None


class AttachmentIn(Schema):
    file_name: str
    file_type: str
    file_content: str = ""


class AttachmentOut(Schema):
    id: int
    file_name: str
    file_type: str
    uploaded_by_name: Optional[str] = None
    uploaded_at: datetime


class StateTransitionOut(Schema):
    id: int
    from_status: str
    to_status: str
    handler_role: str
    handler_role_display: str
    handler_name: Optional[str] = None
    note: str
    created_at: datetime


class AuditNoteIn(Schema):
    content: str


class AuditNoteOut(Schema):
    id: int
    role: str
    role_display: str
    author_name: Optional[str] = None
    content: str
    created_at: datetime


class TransitionRequest(Schema):
    note: str = ""
    attachment_ids: list[int] = []


class TransitionResult(Schema):
    success: bool
    record: Optional[FeedingRecordOut] = None
    error: Optional[str] = None
    error_code: Optional[str] = None


class UserInfo(Schema):
    id: int
    username: str
    role: str
    role_display: str


class ErrorResponse(Schema):
    error: str
    error_code: str
    detail: str = ""


class FeedingRecordListOut(Schema):
    items: list[FeedingRecordOut]
    total: int
    urgent_count: int
    overdue_count: int
