import uuid
from ninja import Schema
from typing import Optional
from datetime import datetime


class UserOut(Schema):
    id: uuid.UUID
    username: str
    display_name: str
    role: str
    created_at: datetime


class FormOut(Schema):
    id: uuid.UUID
    form_number: str
    clue_source: str
    clue_content: str
    clue_type: str
    involved_person: str
    involved_location: str
    status: str
    status_display: str
    current_handler_id: Optional[uuid.UUID]
    current_handler_name: Optional[str]
    version: int
    correction_note: str
    batch_id: str
    created_at: datetime
    updated_at: datetime


class FormIn(Schema):
    form_number: str
    clue_source: str
    clue_content: str
    clue_type: str = ""
    involved_person: str = ""
    involved_location: str = ""


class BatchImportItem(Schema):
    form_number: str
    clue_source: str
    clue_content: str
    clue_type: str = ""
    involved_person: str = ""
    involved_location: str = ""


class BatchImportIn(Schema):
    items: list[BatchImportItem]
    operator_id: str


class StatusTransitionIn(Schema):
    form_id: str
    action: str
    operator_id: str
    remark: str = ""


class BatchStatusTransitionIn(Schema):
    form_ids: list[str]
    action: str
    operator_id: str
    remark: str = ""


class AuditTrailOut(Schema):
    id: uuid.UUID
    form_id: uuid.UUID
    form_number: str
    operator_id: Optional[uuid.UUID]
    operator_name: Optional[str]
    action: str
    from_status: str
    to_status: str
    remark: str
    batch_id: str
    created_at: datetime


class BatchItemOut(Schema):
    id: uuid.UUID
    form_number: str
    form_id: Optional[uuid.UUID]
    operator_id: Optional[uuid.UUID]
    operator_name: Optional[str]
    success: bool
    error_reason: str
    version: int
    audit_remark: str
    from_status: str
    to_status: str
    created_at: datetime


class BatchResultOut(Schema):
    id: uuid.UUID
    batch_id: str
    operation: str
    operation_display: str
    operator_id: Optional[uuid.UUID]
    operator_name: Optional[str]
    total_count: int
    success_count: int
    fail_count: int
    remark: str
    items: list[BatchItemOut]
    created_at: datetime


class ErrorResponse(Schema):
    detail: str
