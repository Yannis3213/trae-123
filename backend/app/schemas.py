from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    real_name: str
    role: str
    role_name: str

    class Config:
        from_attributes = True


class AttachmentSchema(BaseModel):
    id: int
    file_name: str
    file_type: str
    file_url: str
    uploaded_by: str
    uploaded_by_name: str
    uploaded_at: datetime
    category: str

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    action: str
    action_name: str
    operator: str
    operator_name: str
    operator_role: str
    operator_role_name: str
    from_status: str
    to_status: str
    opinion: str
    remark: str
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    note_type: str
    content: str
    operator: str
    operator_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    reason_type: str
    reason: str
    reported_by: str
    reported_by_name: str
    is_resolved: bool
    resolved_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ScheduleRecordListItem(BaseModel):
    id: int
    record_no: str
    store_name: str
    schedule_month: str
    shift_count: int
    attendance_count: int
    status: str
    status_name: str = ''
    version: int
    created_by: str
    created_by_name: str
    created_at: datetime
    current_handler: str
    current_handler_name: str
    deadline: Optional[datetime] = None
    urgency_level: str = 'normal'
    updated_at: datetime
    group_name: str = ''

    class Config:
        from_attributes = True


class ScheduleRecordDetail(ScheduleRecordListItem):
    shift_evidence: str
    attendance_evidence: str
    last_opinion: str
    last_operator: str
    last_operator_name: str
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []


class ScheduleRecordCreate(BaseModel):
    store_name: str
    schedule_month: str
    shift_count: Optional[int] = 0
    shift_evidence: Optional[str] = ''
    attendance_count: Optional[int] = 0
    attendance_evidence: Optional[str] = ''


class ScheduleRecordUpdate(BaseModel):
    shift_count: Optional[int] = None
    shift_evidence: Optional[str] = None
    attendance_count: Optional[int] = None
    attendance_evidence: Optional[str] = None


class ActionSubmit(BaseModel):
    version: int
    opinion: Optional[str] = ''
    shift_count: Optional[int] = None
    shift_evidence: Optional[str] = None
    attendance_count: Optional[int] = None
    attendance_evidence: Optional[str] = None


class ActionReturn(BaseModel):
    version: int
    opinion: str
    reason_type: Optional[str] = ''
    shift_count: Optional[int] = None
    shift_evidence: Optional[str] = None
    attendance_count: Optional[int] = None
    attendance_evidence: Optional[str] = None


class ActionRecheck(BaseModel):
    version: int
    opinion: Optional[str] = ''
    shift_count: Optional[int] = None
    shift_evidence: Optional[str] = None
    attendance_count: Optional[int] = None
    attendance_evidence: Optional[str] = None


class ActionArchive(BaseModel):
    version: int
    opinion: Optional[str] = ''


class BatchResultItem(BaseModel):
    id: int
    record_no: str
    success: bool
    message: str


class BatchActionRequest(BaseModel):
    record_ids: List[int]
    action: str
    opinion: Optional[str] = ''


class RecordListQuery(BaseModel):
    status: Optional[str] = None
    urgency: Optional[str] = None
    store_name: Optional[str] = None
    schedule_month: Optional[str] = None
    module: Optional[str] = None
    group: Optional[str] = None
    page: int = 1
    page_size: int = 20


class PaginatedResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: List[ScheduleRecordListItem]


class StatisticsData(BaseModel):
    total: int
    pending_confirm: int
    pending_review: int
    exception: int
    rechecked: int
    archived: int
    overdue: int
    warning: int
    normal: int


class ModuleStatistics(BaseModel):
    module: str
    module_name: str
    pending: int
    missing: int
    completed: int
    my_pending: int
    total: int


class ActionOption(BaseModel):
    action: str
    action_name: str
    action_type: str
    description: str
    require_opinion: bool
    require_reason_type: bool = False
    is_primary: bool = False


class RecordActionsResponse(BaseModel):
    record_id: int
    status: str
    status_name: str
    current_handler: str
    current_handler_name: str
    version: int
    is_overdue: bool
    can_edit: bool
    available_actions: List[ActionOption]
    missing_fields: List[str] = []
