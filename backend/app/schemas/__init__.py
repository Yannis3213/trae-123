from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserBase(BaseModel):
    username: str
    name: str
    role: str
    department: Optional[str] = None


class UserLogin(BaseModel):
    username: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    category: Optional[str] = None


class AttachmentResponse(AttachmentBase):
    id: int
    uploaded_by: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentUploadResponse(BaseModel):
    id: int
    record_id: int
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    category: Optional[str] = None
    uploaded_by: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ProcessLogResponse(BaseModel):
    id: int
    action: str
    operator: str
    operator_role: Optional[str] = None
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogResponse(BaseModel):
    id: int
    operation: str
    operator: str
    operator_role: Optional[str] = None
    before_status: Optional[str] = None
    after_status: Optional[str] = None
    before_version: Optional[int] = None
    after_version: Optional[int] = None
    fail_reason: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionRecordResponse(BaseModel):
    id: int
    exception_type: str
    description: str
    responsible_person: Optional[str] = None
    is_resolved: bool
    created_at: datetime

    class Config:
        from_attributes = True


class MedicalRecordBase(BaseModel):
    record_no: str
    patient_name: str
    gender: Optional[str] = None
    age: Optional[int] = None
    department: str
    admitting_diagnosis: Optional[str] = None
    discharge_diagnosis: Optional[str] = None
    admission_date: Optional[datetime] = None
    discharge_date: Optional[datetime] = None
    attending_doctor: Optional[str] = None
    qc_deadline: Optional[datetime] = None
    rectification_deadline: Optional[datetime] = None


class MedicalRecordCreate(MedicalRecordBase):
    pass


class MedicalRecordUpdate(BaseModel):
    patient_name: Optional[str] = None
    gender: Optional[str] = None
    age: Optional[int] = None
    department: Optional[str] = None
    admitting_diagnosis: Optional[str] = None
    discharge_diagnosis: Optional[str] = None
    admission_date: Optional[datetime] = None
    discharge_date: Optional[datetime] = None
    attending_doctor: Optional[str] = None
    qc_deadline: Optional[datetime] = None
    rectification_deadline: Optional[datetime] = None


class MedicalRecordResponse(MedicalRecordBase):
    id: int
    status: str
    current_handler: Optional[str] = None
    version: int
    qc_opinion: Optional[str] = None
    qc_doctor: Optional[str] = None
    qc_time: Optional[datetime] = None
    rectification_notice: Optional[str] = None
    notice_time: Optional[datetime] = None
    rectification_content: Optional[str] = None
    rectification_submit_time: Optional[datetime] = None
    rectification_department: Optional[str] = None
    review_opinion: Optional[str] = None
    reviewer: Optional[str] = None
    review_time: Optional[datetime] = None
    is_filed: bool
    filed_time: Optional[datetime] = None
    last_reject_reason: Optional[str] = None
    reject_count: int
    warn_level: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    attachments: List[AttachmentResponse] = []
    process_logs: List[ProcessLogResponse] = []
    audit_logs: List[AuditLogResponse] = []
    exceptions: List[ExceptionRecordResponse] = []

    class Config:
        from_attributes = True


class MedicalRecordListResponse(BaseModel):
    id: int
    record_no: str
    patient_name: str
    department: str
    status: str
    current_handler: Optional[str] = None
    version: int
    warn_level: Optional[str] = None
    reject_count: int
    qc_deadline: Optional[datetime] = None
    rectification_deadline: Optional[datetime] = None
    attending_doctor: Optional[str] = None
    last_reject_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    items: List[MedicalRecordListResponse]
    total: int
    page: int
    page_size: int
    groups: dict = {}


class QCReviewRequest(BaseModel):
    record_id: int
    passed: bool
    opinion: str
    version: int


class RectificationNoticeRequest(BaseModel):
    record_id: int
    notice: str
    deadline: datetime
    version: int


class RectificationSubmitRequest(BaseModel):
    record_id: int
    content: str
    version: int


class ReviewRequest(BaseModel):
    record_id: int
    passed: bool
    opinion: str
    version: int


class BatchOperationResult(BaseModel):
    record_id: int
    record_no: str
    success: bool
    message: str


class BatchOperationResponse(BaseModel):
    total: int
    success_count: int
    fail_count: int
    results: List[BatchOperationResult]


class StatisticsResponse(BaseModel):
    total: int
    pending_submit: int
    rejected: int
    resubmitted: int
    pending_qc: int
    pending_rectification: int
    pending_review: int
    filed: int
    overdue: int
    warning: int
    normal: int
