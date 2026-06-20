from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class AttachmentSchema(BaseModel):
    id: int
    file_name: str
    file_type: str
    file_size: int
    uploaded_by_role: str
    uploaded_by_name: str
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    action: str
    operator_role: str
    operator_name: str
    comment: str
    from_status: str
    to_status: str
    from_queue: str
    to_queue: str
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    note: str
    author_role: str
    author_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    reason_type: str
    description: str
    resolved: bool
    resolved_at: Optional[datetime] = None
    created_by_role: str
    created_by_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class RiskWarningSchema(BaseModel):
    id: int
    warning_no: str
    batch_no: str
    source: str
    source_display: str
    customer_name: str
    warning_type: str
    warning_level: str
    status: str
    status_display: str
    current_queue: str
    current_queue_display: str
    evidence: str
    exception_reason: str
    is_overdue: bool
    has_material_missing: bool
    has_status_conflict: bool
    is_returned: bool
    deadline: Optional[datetime] = None
    created_by_role: str
    created_by_name: str
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    closed_by: str

    class Config:
        from_attributes = True


class RiskWarningDetailSchema(RiskWarningSchema):
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []


class RiskWarningCreateSchema(BaseModel):
    customer_name: str
    warning_type: str
    warning_level: str = 'medium'
    evidence: str = ''
    batch_no: str = ''
    source: str = 'manual'


class RiskWarningUpdateSchema(BaseModel):
    customer_name: Optional[str] = None
    warning_type: Optional[str] = None
    warning_level: Optional[str] = None
    evidence: Optional[str] = None
    exception_reason: Optional[str] = None


class DispatchSchema(BaseModel):
    queue: str
    comment: str = ''


class ProcessSchema(BaseModel):
    action: str
    comment: str = ''
    target_queue: Optional[str] = None
    target_status: Optional[str] = None
    resolved_exception_ids: List[int] = []


class ReturnSchema(BaseModel):
    reason: str
    comment: str = ''


class AuditNoteCreateSchema(BaseModel):
    note: str


class ExceptionReasonCreateSchema(BaseModel):
    reason_type: str
    description: str


class RoleInfoSchema(BaseModel):
    role: str
    role_name: str
    name: str


class StatusCountSchema(BaseModel):
    pending_dispatch: int
    processing: int
    closed: int


class QueueCountSchema(BaseModel):
    customer_ops: int
    risk_control: int
    funds_manager: int
