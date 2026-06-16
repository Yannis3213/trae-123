from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    real_name: str
    role: str
    role_name: Optional[str] = None
    created_at: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class EventCreate(BaseModel):
    title: str
    description: Optional[str] = None
    event_date: str
    location: Optional[str] = None
    max_participants: Optional[int] = 0


class EventResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    event_date: str
    location: Optional[str] = None
    max_participants: int
    status: str
    created_at: str


class RegistrationCreate(BaseModel):
    event_id: int
    reader_name: str
    reader_card_no: str
    reader_phone: Optional[str] = None


class RegistrationResponse(BaseModel):
    id: int
    event_id: int
    reader_name: str
    reader_card_no: str
    reader_phone: Optional[str] = None
    status: str
    queued_at: Optional[str] = None
    registered_at: Optional[str] = None
    activity_form: Optional[dict] = None


class CheckinCreate(BaseModel):
    registration_id: int
    checkin_method: Optional[str] = "manual"


class ActivityFormCreate(BaseModel):
    registration_id: Optional[int] = None
    event_id: Optional[int] = None
    import_batch_id: Optional[int] = None
    reader_name: str
    reader_card_no: str
    reader_phone: Optional[str] = None
    activity_title: Optional[str] = None
    activity_date: Optional[str] = None
    source: Optional[str] = "online"


class ActivityFormUpdate(BaseModel):
    reader_name: Optional[str] = None
    reader_phone: Optional[str] = None
    activity_title: Optional[str] = None
    activity_date: Optional[str] = None
    remark: Optional[str] = None


class ActivityFormResponse(BaseModel):
    id: int
    form_no: str
    registration_id: Optional[int] = None
    event_id: Optional[int] = None
    reader_name: str
    reader_card_no: str
    reader_phone: Optional[str] = None
    activity_title: Optional[str] = None
    activity_date: Optional[str] = None
    form_status: str
    source: str
    import_batch_id: Optional[str] = None
    has_discrepancy: bool = False
    discrepancy_fields: Optional[str] = None
    deadline: Optional[str] = None
    created_at: str
    updated_at: str
    created_by: Optional[int] = None
    current_handler: Optional[int] = None
    version: int


class BatchImportItem(BaseModel):
    reader_name: str
    reader_card_no: str
    reader_phone: Optional[str] = None
    activity_title: Optional[str] = None
    activity_date: Optional[str] = None
    form_no: Optional[str] = None


class BatchImportRequest(BaseModel):
    items: List[BatchImportItem]
    batch_id: Optional[str] = None


class BatchFailureItem(BaseModel):
    row_index: int
    error_type: str
    error_message: str
    row_data: Optional[dict] = None


class BatchImportResponse(BaseModel):
    batch_id: str
    total_count: int
    success_count: int
    failed_count: int
    successes: List[ActivityFormResponse] = []
    failures: List[BatchFailureItem] = []


class FormStatusUpdate(BaseModel):
    target_status: str
    remark: Optional[str] = None
    reason_type: Optional[str] = None
    reason_description: Optional[str] = None


class AttachmentResponse(BaseModel):
    id: int
    form_id: int
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    evidence_type: Optional[str] = None
    uploaded_by: Optional[int] = None
    uploaded_at: str


class ProcessingRecordResponse(BaseModel):
    id: int
    form_id: int
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    operator_id: Optional[int] = None
    operator_name: Optional[str] = None
    remark: Optional[str] = None
    created_at: str


class AuditNoteCreate(BaseModel):
    note_type: str
    content: str


class AuditNoteResponse(BaseModel):
    id: int
    form_id: int
    note_type: str
    content: str
    operator_id: Optional[int] = None
    operator_name: Optional[str] = None
    created_at: str


class ExceptionReasonResponse(BaseModel):
    id: int
    form_id: int
    reason_type: str
    description: str
    detail: Optional[str] = None
    resolved: bool = False
    resolved_at: Optional[str] = None
    created_at: str


class DiscrepancyDetail(BaseModel):
    field_name: str
    field_label: str
    online_value: Optional[str] = None
    import_value: Optional[str] = None
    data_source: Optional[str] = None


class FormDetailResponse(ActivityFormResponse):
    attachments: List[AttachmentResponse] = []
    processing_records: List[ProcessingRecordResponse] = []
    audit_notes: List[AuditNoteResponse] = []
    exception_reasons: List[ExceptionReasonResponse] = []
    discrepancies: List[DiscrepancyDetail] = []
    registration_info: Optional[dict] = None
    event_info: Optional[dict] = None
