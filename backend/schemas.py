from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class UserOut(BaseModel):
    id: int
    username: str
    display_name: str
    role: str


class MaterialCreate(BaseModel):
    material_type: str
    material_name: str


class MaterialUpdate(BaseModel):
    status: Optional[str] = None
    remark: Optional[str] = None
    file_path: Optional[str] = None


class MaterialOut(BaseModel):
    id: int
    application_id: int
    material_type: str
    material_name: str
    file_path: Optional[str] = None
    status: str
    uploaded_at: Optional[str] = None
    verified_at: Optional[str] = None
    verified_by: Optional[int] = None
    remark: Optional[str] = None


class ApplicationCreate(BaseModel):
    applicant_name: str
    nationality: Optional[str] = None
    passport_no: Optional[str] = None
    visa_type: Optional[str] = None
    destination_country: Optional[str] = None
    travel_date: Optional[str] = None
    return_date: Optional[str] = None
    priority: str = "normal"
    deadline: str
    materials: list[MaterialCreate] = []


class ApplicationOut(BaseModel):
    id: int
    applicant_name: str
    nationality: Optional[str] = None
    passport_no: Optional[str] = None
    visa_type: Optional[str] = None
    destination_country: Optional[str] = None
    travel_date: Optional[str] = None
    return_date: Optional[str] = None
    priority: str
    status: str
    current_handler_role: Optional[str] = None
    current_handler_id: Optional[int] = None
    deadline: str
    version: int
    created_by: int
    created_at: str
    updated_at: str


class ApplicationDetail(ApplicationOut):
    materials: list[MaterialOut] = []
    processing_records: list[dict] = []
    audit_notes: list[dict] = []
    exception_reasons: list[dict] = []
    submission_tracking: Optional[dict] = None
    correction_requests: list[dict] = []


class StatusTransition(BaseModel):
    target_status: str
    comment: Optional[str] = None
    version: int


class BatchAction(BaseModel):
    application_ids: list[int]
    action: str
    comment: Optional[str] = None
    versions: Optional[dict] = None


class BatchResultItem(BaseModel):
    application_id: int
    success: bool
    reason: Optional[str] = None


class BatchResult(BaseModel):
    results: list[BatchResultItem]


class AuditNoteCreate(BaseModel):
    content: str
    note_type: str = "general"


class ExceptionReasonCreate(BaseModel):
    category: str
    reason: str
    detail: Optional[str] = None


class CorrectionRequestCreate(BaseModel):
    reason: str
    required_materials: str
    deadline: Optional[str] = None


class SubmissionTrackingCreate(BaseModel):
    submission_channel: Optional[str] = None
    submission_date: Optional[str] = None
    tracking_no: Optional[str] = None
    expected_result_date: Optional[str] = None
    remark: Optional[str] = None


class SubmissionTrackingUpdate(BaseModel):
    submission_channel: Optional[str] = None
    submission_date: Optional[str] = None
    tracking_no: Optional[str] = None
    expected_result_date: Optional[str] = None
    actual_result_date: Optional[str] = None
    result_status: Optional[str] = None
    remark: Optional[str] = None


class ExpiryStats(BaseModel):
    normal: int
    approaching: int
    overdue: int


class DashboardStats(BaseModel):
    total: int
    by_status: dict[str, int]
    by_priority: dict[str, int]
    expiry: ExpiryStats
