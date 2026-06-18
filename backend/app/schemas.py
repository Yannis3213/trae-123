from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from .models import (
    RoleEnum, OrderStatusEnum, PriorityEnum, WarningLevelEnum
)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    username: Optional[str] = None


class UserBase(BaseModel):
    username: str
    full_name: str
    role: RoleEnum
    phone: Optional[str] = None


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(UserBase):
    id: int
    is_active: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class EvidenceBase(BaseModel):
    evidence_type: str
    file_name: str
    file_url: Optional[str] = None
    description: Optional[str] = None
    stage: Optional[str] = None


class EvidenceCreate(EvidenceBase):
    pass


class EvidenceResponse(EvidenceBase):
    id: int
    order_id: int
    uploaded_by: Optional[int] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class OperationLogBase(BaseModel):
    operation: str
    stage: Optional[str] = None
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    detail: Optional[str] = None


class OperationLogResponse(OperationLogBase):
    id: int
    order_id: int
    operator_id: int
    operator_name: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ReportSection(BaseModel):
    report_source: Optional[str] = None
    user_name: Optional[str] = None
    user_phone: Optional[str] = None
    user_address: Optional[str] = None
    leak_type: Optional[str] = None
    leak_location: Optional[str] = None
    report_desc: Optional[str] = None
    report_time: Optional[datetime] = None


class DispatchSection(BaseModel):
    assigned_to_id: Optional[int] = None
    dispatch_note: Optional[str] = None
    repair_team: Optional[str] = None
    repair_start_time: Optional[datetime] = None
    repair_end_time: Optional[datetime] = None
    repair_result: Optional[str] = None
    repair_materials: Optional[str] = None
    repair_cost: Optional[str] = None


class VisitSection(BaseModel):
    visit_result: Optional[str] = None
    visit_remark: Optional[str] = None
    visited_at: Optional[datetime] = None
    user_satisfaction: Optional[int] = None


class RepairOrderBase(BaseModel):
    priority: PriorityEnum = PriorityEnum.MEDIUM
    deadline: Optional[datetime] = None
    abnormal_reason: Optional[str] = None
    return_reason: Optional[str] = None


class RepairOrderCreate(RepairOrderBase):
    report: ReportSection
    evidences: Optional[List[EvidenceCreate]] = []


class RepairOrderUpdate(RepairOrderBase):
    status: Optional[OrderStatusEnum] = None
    report: Optional[ReportSection] = None
    dispatch: Optional[DispatchSection] = None
    visit: Optional[VisitSection] = None
    review_note: Optional[str] = None
    evidences: Optional[List[EvidenceCreate]] = None


class RepairOrderListResponse(BaseModel):
    id: int
    order_no: str
    status: OrderStatusEnum
    priority: PriorityEnum
    warning_level: Optional[WarningLevelEnum] = None
    user_name: str
    user_address: str
    user_phone: str
    leak_type: Optional[str] = None
    deadline: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    created_by_name: Optional[str] = None
    assigned_to_name: Optional[str] = None
    is_overdue: bool = False

    class Config:
        from_attributes = True


class RepairOrderDetailResponse(BaseModel):
    id: int
    order_no: str
    status: OrderStatusEnum
    priority: PriorityEnum
    warning_level: Optional[WarningLevelEnum] = None
    deadline: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    archived_at: Optional[datetime] = None
    version: int = 1
    abnormal_reason: Optional[str] = None
    return_reason: Optional[str] = None

    report: ReportSection
    dispatch: DispatchSection
    visit: VisitSection

    report_editable: bool = False
    dispatch_editable: bool = False
    visit_editable: bool = False
    review_editable: bool = False

    created_by: Optional[UserResponse] = None
    assigned_to: Optional[UserResponse] = None

    evidences: List[EvidenceResponse] = []
    operation_logs: List[OperationLogResponse] = []
    review_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None

    is_overdue: bool = False

    class Config:
        from_attributes = True


class RepairOrderListWithCount(BaseModel):
    total: int
    items: List[RepairOrderListResponse]


class RepairOrderQuery(BaseModel):
    status: Optional[List[OrderStatusEnum]] = None
    priority: Optional[List[PriorityEnum]] = None
    warning_level: Optional[List[WarningLevelEnum]] = None
    assigned_to_id: Optional[int] = None
    created_by_id: Optional[int] = None
    keyword: Optional[str] = None
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None
    deadline_from: Optional[datetime] = None
    deadline_to: Optional[datetime] = None
    role_queue: Optional[str] = None
    page: int = 1
    page_size: int = 20


class BatchAction(BaseModel):
    order_ids: List[int]
    action: str
    payload: Optional[dict] = None


class BatchResultItem(BaseModel):
    order_id: int
    success: bool
    error: Optional[str] = None
    error_type: Optional[str] = None


class BatchResult(BaseModel):
    total: int
    success_count: int
    failed_count: int
    results: List[BatchResultItem]


class DashboardStats(BaseModel):
    total_count: int = 0
    draft_count: int = 0
    pending_review_count: int = 0
    archived_count: int = 0
    overdue_count: int = 0
    approaching_count: int = 0
    my_queue_count: int = 0
    by_priority: dict = {}
    by_status: dict = {}
