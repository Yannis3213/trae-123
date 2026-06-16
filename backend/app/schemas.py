from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    queue_role: str

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class DispatchOrderOut(BaseModel):
    id: int
    order_no: str
    student_name: str
    student_id: str
    school_name: str
    major: str
    enterprise_name: str
    position_name: str
    internship_start: Optional[str] = None
    internship_end: Optional[str] = None
    return_visit_evidence: Optional[str] = None
    return_visit_evaluation: Optional[str] = None
    abnormal_reason: Optional[str] = None
    status: str
    main_status: str
    current_step: str
    version: int
    handler_id: Optional[int] = None
    handler_name: Optional[str] = None
    batch_id: Optional[int] = None
    source: str
    is_duplicate: bool
    diff_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DispatchOrderDetail(DispatchOrderOut):
    handler_user: Optional[UserOut] = None


class DispatchOrderCreate(BaseModel):
    order_no: str
    student_name: str
    student_id: str
    school_name: str
    major: str
    enterprise_name: str
    position_name: str
    internship_start: Optional[str] = None
    internship_end: Optional[str] = None
    return_visit_evidence: Optional[str] = None
    return_visit_evaluation: Optional[str] = None
    source: str = "manual"


class DispatchOrderUpdate(BaseModel):
    student_name: Optional[str] = None
    student_id: Optional[str] = None
    school_name: Optional[str] = None
    major: Optional[str] = None
    enterprise_name: Optional[str] = None
    position_name: Optional[str] = None
    internship_start: Optional[str] = None
    internship_end: Optional[str] = None
    return_visit_evidence: Optional[str] = None
    return_visit_evaluation: Optional[str] = None
    abnormal_reason: Optional[str] = None


class StatusUpdateRequest(BaseModel):
    action: str
    remark: Optional[str] = None
    abnormal_reason: Optional[str] = None
    return_visit_evidence: Optional[str] = None
    return_visit_evaluation: Optional[str] = None
    expected_version: Optional[int] = None


class BatchOut(BaseModel):
    id: int
    batch_no: str
    batch_name: str
    source: str
    total_count: int
    success_count: int
    failed_count: int
    duplicate_count: int
    created_by: Optional[int] = None
    created_at: datetime
    remark: Optional[str] = None

    class Config:
        from_attributes = True


class BatchImportResult(BaseModel):
    batch: BatchOut
    success_count: int
    failed_count: int
    duplicate_count: int
    total_count: int
    failed_items: List[dict] = []
    duplicate_items: List[dict] = []


class AuditLogOut(BaseModel):
    id: int
    dispatch_id: int
    user_id: Optional[int] = None
    action: str
    action_label: Optional[str] = None
    previous_status: Optional[str] = None
    new_status: Optional[str] = None
    previous_main_status: Optional[str] = None
    new_main_status: Optional[str] = None
    remark: Optional[str] = None
    version: int
    created_at: datetime
    user: Optional[UserOut] = None

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    items: List[DispatchOrderOut]
    total: int
    page: int
    page_size: int
