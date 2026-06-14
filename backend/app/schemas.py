from typing import Optional, List, Any, Dict
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field

from app.models import Role, Status, Priority, ConflictType


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None


class UserBase(BaseModel):
    username: str
    full_name: str
    email: EmailStr
    role: Role


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    role: Optional[Role] = None
    password: Optional[str] = None


class UserResponse(UserBase):
    id: int
    is_active: int

    class Config:
        from_attributes = True


class SwitchRoleRequest(BaseModel):
    role: Role


class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class VersionReleaseSchema(BaseModel):
    change_content: Optional[str] = None
    test_report: Optional[str] = None
    risk_assessment: Optional[str] = None


class RollbackPlanSchema(BaseModel):
    rollback_steps: Optional[str] = None
    rollback_owner: Optional[str] = None
    rollback_verify: Optional[str] = None


class ReviewSummarySchema(BaseModel):
    problem_encountered: Optional[str] = None
    solution: Optional[str] = None
    improvement: Optional[str] = None


class ReleaseApplicationBase(BaseModel):
    apply_no: Optional[str] = None
    project_code: Optional[str] = None
    project_name: str
    contractor: Optional[str] = None
    project_manager: Optional[str] = None
    dev_lead_id: Optional[int] = None
    delivery_mgr_id: Optional[int] = None
    description: Optional[str] = None
    current_handler_id: Optional[int] = None
    required_attachments: Optional[List[str]] = []
    apply_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    priority: Optional[Priority] = Priority.NORMAL
    version_no: Optional[str] = None
    plan_release_time: Optional[datetime] = None
    actual_release_time: Optional[datetime] = None
    version_release: Optional[Dict[str, Any]] = {}
    rollback_plan: Optional[Dict[str, Any]] = {}
    review_summary: Optional[Dict[str, Any]] = {}
    batch_import_id: Optional[int] = None


class ReleaseApplicationCreate(ReleaseApplicationBase):
    status: Optional[Status] = Status.REVIEWING


class ReleaseApplicationUpdate(BaseModel):
    project_name: Optional[str] = None
    contractor: Optional[str] = None
    project_manager: Optional[str] = None
    dev_lead_id: Optional[int] = None
    delivery_mgr_id: Optional[int] = None
    description: Optional[str] = None
    current_handler_id: Optional[int] = None
    required_attachments: Optional[List[str]] = None
    apply_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    priority: Optional[Priority] = None
    version_no: Optional[str] = None
    plan_release_time: Optional[datetime] = None
    actual_release_time: Optional[datetime] = None
    version_release: Optional[Dict[str, Any]] = None
    rollback_plan: Optional[Dict[str, Any]] = None
    review_summary: Optional[Dict[str, Any]] = None
    batch_import_id: Optional[int] = None


class ReleaseApplicationResponse(ReleaseApplicationBase):
    id: int
    status: Status
    import_version: int
    creator_id: Optional[int] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    is_timeout: Optional[bool] = False
    creator: Optional[UserResponse] = None
    current_handler: Optional[UserResponse] = None
    dev_lead: Optional[UserResponse] = None
    delivery_mgr: Optional[UserResponse] = None
    attachments_count: Optional[int] = 0

    class Config:
        from_attributes = True


class ReleaseApplicationListResponse(BaseModel):
    items: List[ReleaseApplicationResponse]
    total: int
    page: int
    page_size: int


class ReleaseApplicationFilter(BaseModel):
    keyword: Optional[str] = None
    status: Optional[Status] = None
    project_code: Optional[str] = None
    project_manager: Optional[str] = None
    dev_lead_id: Optional[int] = None
    delivery_mgr_id: Optional[int] = None
    apply_date_from: Optional[datetime] = None
    apply_date_to: Optional[datetime] = None
    is_timeout: Optional[bool] = None
    page: int = 1
    page_size: int = 20


class StatusChangeRequest(BaseModel):
    to_status: Status
    remark: Optional[str] = None
    import_version: Optional[int] = None


class ProcessRecordBase(BaseModel):
    application_id: int
    from_status: Optional[Status] = None
    to_status: Status
    remark: Optional[str] = None
    fail_reason: Optional[str] = None


class ProcessRecordCreate(ProcessRecordBase):
    operator_id: int


class ProcessRecordResponse(ProcessRecordBase):
    id: int
    operator_id: int
    operated_at: datetime
    operator: Optional[UserResponse] = None

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    application_id: int
    attachment_type: Optional[str] = None
    file_name: str
    file_path: str
    file_size: Optional[int] = None


class AttachmentCreate(AttachmentBase):
    pass


class AttachmentResponse(AttachmentBase):
    id: int
    uploaded_by: Optional[int] = None
    uploaded_at: datetime
    uploader: Optional[UserResponse] = None

    class Config:
        from_attributes = True


class AuditLogBase(BaseModel):
    application_id: int
    action: str
    from_status: Optional[Status] = None
    to_status: Optional[Status] = None
    remark: Optional[str] = None
    fail_reason: Optional[str] = None
    is_success: bool = True


class AuditLogCreate(AuditLogBase):
    operator_id: int
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None


class AuditLogResponse(AuditLogBase):
    id: int
    operator_id: int
    operated_at: datetime
    operator: Optional[UserResponse] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None

    class Config:
        from_attributes = True


class BatchImportItemResult(BaseModel):
    id: Optional[int] = None
    row_no: int
    apply_no: Optional[str] = None
    is_success: bool
    conflict_type: Optional[str] = None
    fail_reason: Optional[str] = None
    application_id: Optional[int] = None
    application_name: Optional[str] = None


class BatchImportResponse(BaseModel):
    batch_no: str
    total_count: int
    success_count: int
    fail_count: int
    duplicate_count: int
    conflict_count: int
    overwrite_count: int
    imported_at: datetime
    items: List[BatchImportItemResult]
    diff_summary: Dict[str, int]


class BatchProcessItemResult(BaseModel):
    id: Optional[int] = None
    application_id: int
    application_no: Optional[str] = None
    project_name: Optional[str] = None
    is_success: bool
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    fail_reason: Optional[str] = None


class BatchProcessRequest(BaseModel):
    apply_ids: List[int]
    action: str
    remark: Optional[str] = None
    to_status: Optional[Status] = None
    import_version: Optional[int] = None


class BatchProcessResponse(BaseModel):
    batch_id: int
    total_count: int
    success_count: int
    fail_count: int
    processed_at: datetime
    items: List[BatchProcessItemResult]


class StatusDistributionItem(BaseModel):
    status: Status
    count: int


class RoleQueueItem(BaseModel):
    role: Role
    queue_name: str
    count: int


class TimeoutStatistics(BaseModel):
    total_timeout: int
    reviewing_timeout: int
    pending_correction_timeout: int


class DashboardStatisticsResponse(BaseModel):
    total_applications: int
    status_distribution: List[StatusDistributionItem]
    role_queues: List[RoleQueueItem]
    timeout_statistics: TimeoutStatistics
    recent_applications: List[ReleaseApplicationResponse]
