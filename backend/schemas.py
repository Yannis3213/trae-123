from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional
import enum


class ReviewStatus(str, enum.Enum):
    PENDING_CORRECTION = "待补正"
    UNDER_REVIEW = "复核中"
    COMPLETED = "办结"


class Role(str, enum.Enum):
    REGISTRAR = "素材审核登记员"
    SUPERVISOR = "素材审核主管"
    REVIEWER = "广告代理公司复核负责人"


class MaterialReviewOrderBase(BaseModel):
    title: str
    client_name: str
    ad_type: str
    deadline: datetime
    evidence: str = ""
    anomaly_reason: str = ""


class MaterialReviewOrderCreate(MaterialReviewOrderBase):
    pass


class MaterialReviewOrderUpdate(BaseModel):
    title: Optional[str] = None
    client_name: Optional[str] = None
    ad_type: Optional[str] = None
    deadline: Optional[datetime] = None
    evidence: Optional[str] = None
    anomaly_reason: Optional[str] = None


class MaterialReviewOrder(MaterialReviewOrderBase):
    id: int
    order_no: str
    status: ReviewStatus
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MaterialReviewOrderDetail(MaterialReviewOrder):
    urgency_status: str
    is_overdue: bool
    is_approaching_deadline: bool
    last_audit_action: str = ""
    last_audit_time: str = ""
    last_audit_detail: str = ""
    last_audit_operator: str = ""
    last_audit_status_change: str = ""
    last_audit_changed_fields: str = ""

    class Config:
        from_attributes = True


class AuditLogBase(BaseModel):
    order_id: int
    action: str
    operator: str
    role: str
    detail: str = ""
    previous_status: str = ""
    new_status: str = ""
    changed_fields: str = ""


class AuditLogCreate(AuditLogBase):
    pass


class AuditLog(AuditLogBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class UserBase(BaseModel):
    username: str
    name: str
    role: str


class User(UserBase):
    id: int

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    username: str
    password: str


class StatusUpdateRequest(BaseModel):
    new_status: ReviewStatus
    evidence: str = ""
    anomaly_reason: str = ""
    operator: str
    role: str


class ContinueCorrectionRequest(BaseModel):
    evidence: str = ""
    anomaly_reason: str = ""
    operator: str
    role: str


class BatchUpdateRequest(BaseModel):
    order_ids: List[int]
    new_status: ReviewStatus
    evidence: str = ""
    anomaly_reason: str = ""
    operator: str
    role: str


class PaginatedResponse(BaseModel):
    items: List[MaterialReviewOrderDetail]
    total: int
    page: int
    page_size: int


class StatisticsResponse(BaseModel):
    total: int
    pending_correction: int
    under_review: int
    completed: int
    normal: int
    approaching_deadline: int
    overdue: int
