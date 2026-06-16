from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    department: Optional[str]
    name: str

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class EventCreate(BaseModel):
    patient_name: str
    patient_id: str
    department: str
    event_type: str
    event_level: str
    event_date: str
    description: Optional[str] = None


class EventUpdate(BaseModel):
    patient_name: Optional[str] = None
    patient_id: Optional[str] = None
    department: Optional[str] = None
    event_type: Optional[str] = None
    event_level: Optional[str] = None
    event_date: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    version: Optional[int] = None


class EventResponse(BaseModel):
    id: int
    event_no: str
    patient_name: str
    patient_id: str
    department: str
    event_type: str
    event_level: str
    event_date: str
    description: Optional[str]
    status: str
    created_at: str
    updated_at: str
    created_by: Optional[int]
    current_handler: Optional[int]
    version: int
    is_overdue: int
    is_missing_material: int
    conflict_flag: int
    created_by_name: Optional[str] = None
    current_handler_name: Optional[str] = None


class AssignRequest(BaseModel):
    handler_id: int
    remark: Optional[str] = None
    evidence: Optional[str] = None


class VisitRequest(BaseModel):
    remark: Optional[str] = None
    evidence: Optional[str] = None
    description: Optional[str] = None


class ReviewRequest(BaseModel):
    remark: Optional[str] = None
    evidence: Optional[str] = None


class ReturnRequest(BaseModel):
    reason: str
    remark: Optional[str] = None
    evidence: Optional[str] = None


class BatchAssignRequest(BaseModel):
    event_ids: List[int]
    handler_id: int
    remark: Optional[str] = None


class SupplementRequest(BaseModel):
    patient_name: Optional[str] = None
    patient_id: Optional[str] = None
    department: Optional[str] = None
    event_type: Optional[str] = None
    event_level: Optional[str] = None
    event_date: Optional[str] = None
    description: Optional[str] = None
    remark: Optional[str] = None
    evidence: Optional[str] = None


class BatchReviewRequest(BaseModel):
    event_ids: List[int]
    remark: Optional[str] = None


class ExceptionCreate(BaseModel):
    exception_type: str
    reason: str
    detail: Optional[str] = None


class ExceptionResponse(BaseModel):
    id: int
    event_id: int
    exception_type: str
    reason: str
    detail: Optional[str]
    handled: int
    created_at: str
    handled_at: Optional[str]


class AttachmentResponse(BaseModel):
    id: int
    event_id: int
    file_name: str
    file_size: Optional[int]
    upload_by: Optional[int]
    upload_at: str
    upload_by_name: Optional[str] = None


class ProcessingRecordResponse(BaseModel):
    id: int
    event_id: int
    action: str
    operator: Optional[int]
    operator_role: Optional[str]
    status_before: Optional[str]
    status_after: Optional[str]
    evidence: Optional[str]
    remark: Optional[str]
    created_at: str
    operator_name: Optional[str] = None


class AuditNoteResponse(BaseModel):
    id: int
    event_id: int
    note_type: str
    content: str
    author: Optional[int]
    created_at: str
    author_name: Optional[str] = None


class ImportRecordResponse(BaseModel):
    id: int
    import_batch_no: str
    file_name: str
    total_count: int
    success_count: int
    fail_count: int
    import_type: str
    status: str
    created_at: str
    retry_count: int
    fail_details: Optional[Any] = None


class EventListResponse(BaseModel):
    items: List[EventResponse]
    total: int
    page: int
    page_size: int


class ProcessingRecordFullResponse(ProcessingRecordResponse):
    event_no: Optional[str] = None
    patient_name: Optional[str] = None


class EventDetailResponse(EventResponse):
    attachments: List[AttachmentResponse] = []
    processing_records: List[ProcessingRecordFullResponse] = []
    audit_notes: List[AuditNoteResponse] = []
    exceptions: List[ExceptionResponse] = []
