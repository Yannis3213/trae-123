from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


class UserBase(BaseModel):
    username: str
    full_name: str
    role: str
    department: Optional[str] = None


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AttachmentBase(BaseModel):
    file_name: str
    file_path: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    stage: Optional[str] = None


class AttachmentResponse(AttachmentBase):
    id: int
    report_id: Optional[int] = None
    correction_id: Optional[int] = None
    uploaded_by: int
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogResponse(BaseModel):
    id: int
    report_id: int
    user_id: int
    action: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    remark: Optional[str] = None
    created_at: datetime
    user: UserResponse

    class Config:
        from_attributes = True


class CorrectionBase(BaseModel):
    reason: str
    content: Optional[str] = None


class CorrectionResponse(CorrectionBase):
    id: int
    report_id: int
    correction_no: str
    anomaly_reason: Optional[str] = None
    resolved_content: Optional[str] = None
    raised_by: int
    raised_at: datetime
    resolved_by: Optional[int] = None
    resolved_at: Optional[datetime] = None
    status: str
    stage: str
    attachments: List[AttachmentResponse] = []

    class Config:
        from_attributes = True


class ProgressReportBase(BaseModel):
    project_name: str
    report_period: str
    construction_unit: Optional[str] = None
    supervision_unit: Optional[str] = None
    total_progress: Optional[str] = None
    quality_status: Optional[str] = None
    safety_status: Optional[str] = None
    investment_status: Optional[str] = None
    content: Optional[str] = None
    anomaly_reason: Optional[str] = None


class ProgressReportCreate(ProgressReportBase):
    pass


class ProgressReportUpdate(ProgressReportBase):
    pass


class ProgressReportResponse(ProgressReportBase):
    id: int
    report_no: str
    status: str
    is_overdue: bool
    overdue_reason: Optional[str] = None
    created_by: int
    created_at: datetime
    updated_at: datetime
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[int] = None
    review_comment: Optional[str] = None
    archived_at: Optional[datetime] = None
    archived_by: Optional[int] = None
    archive_comment: Optional[str] = None
    business_line: str

    class Config:
        from_attributes = True


class ProgressReportDetailResponse(ProgressReportResponse):
    attachments: List[AttachmentResponse] = []
    audit_logs: List[AuditLogResponse] = []
    corrections: List[CorrectionResponse] = []


class StatusUpdateRequest(BaseModel):
    comment: Optional[str] = None
    anomaly_reason: Optional[str] = None
    attachment_ids: Optional[List[int]] = None


class CorrectionRequest(BaseModel):
    reason: Optional[str] = None
    content: Optional[str] = None
    anomaly_reason: Optional[str] = None
    attachment_ids: Optional[List[int]] = None


class BatchActionRequest(BaseModel):
    ids: List[int]
    comment: Optional[str] = None


class PaginatedResponse(BaseModel):
    items: List[ProgressReportResponse]
    total: int
    page: int
    page_size: int
