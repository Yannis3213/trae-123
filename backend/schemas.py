from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List
from models import (
    RoleEnum, WorkOrderStatus, PriorityEnum,
    AbnormalType, AppealStatus
)


class UserBase(BaseModel):
    username: str
    full_name: str
    role: RoleEnum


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


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class WorkOrderBase(BaseModel):
    plate_number: str
    vehicle_model: str
    customer_name: str
    customer_phone: str
    priority: PriorityEnum = PriorityEnum.MEDIUM
    abnormal_type: AbnormalType = AbnormalType.NORMAL
    abnormal_reason: Optional[str] = None
    mileage: Optional[int] = None
    appointment_time: Optional[datetime] = None
    actual_arrival_time: Optional[datetime] = None
    assigned_time: Optional[datetime] = None
    repair_start_time: Optional[datetime] = None
    repair_end_time: Optional[datetime] = None
    delivery_time: Optional[datetime] = None
    follow_up_time: Optional[datetime] = None
    deadline: datetime
    fault_description: Optional[str] = None
    repair_content: Optional[str] = None
    parts_used: Optional[str] = None
    labor_hours: int = 0
    evidence: Optional[str] = None
    review_comment: Optional[str] = None
    follow_up_result: Optional[str] = None
    assigned_to_id: Optional[int] = None


class WorkOrderCreate(WorkOrderBase):
    pass


class WorkOrderUpdate(BaseModel):
    status: Optional[WorkOrderStatus] = None
    priority: Optional[PriorityEnum] = None
    abnormal_type: Optional[AbnormalType] = None
    abnormal_reason: Optional[str] = None
    plate_number: Optional[str] = None
    vehicle_model: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    mileage: Optional[int] = None
    appointment_time: Optional[datetime] = None
    actual_arrival_time: Optional[datetime] = None
    assigned_time: Optional[datetime] = None
    repair_start_time: Optional[datetime] = None
    repair_end_time: Optional[datetime] = None
    delivery_time: Optional[datetime] = None
    follow_up_time: Optional[datetime] = None
    deadline: Optional[datetime] = None
    fault_description: Optional[str] = None
    repair_content: Optional[str] = None
    parts_used: Optional[str] = None
    labor_hours: Optional[int] = None
    evidence: Optional[str] = None
    review_comment: Optional[str] = None
    follow_up_result: Optional[str] = None
    assigned_to_id: Optional[int] = None


class WorkOrderResponse(WorkOrderBase):
    id: int
    order_no: str
    status: WorkOrderStatus
    created_by: Optional[UserResponse] = None
    assigned_to: Optional[UserResponse] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class WorkOrderListResponse(BaseModel):
    items: List[WorkOrderResponse]
    total: int
    page: int
    page_size: int


class OperationLogResponse(BaseModel):
    id: int
    work_order_id: int
    user: UserResponse
    action: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AppealBase(BaseModel):
    work_order_id: int
    appeal_type: AbnormalType
    reason: str


class AppealCreate(AppealBase):
    pass


class AppealUpdate(BaseModel):
    status: Optional[AppealStatus] = None
    handler_comment: Optional[str] = None
    correction_content: Optional[str] = None
    appeal_type: Optional[AbnormalType] = None
    reason: Optional[str] = None


class AppealResponse(AppealBase):
    id: int
    user: UserResponse
    status: AppealStatus
    handler_comment: Optional[str] = None
    correction_content: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    total_orders: int
    draft_count: int
    pending_review_count: int
    archived_count: int
    normal_count: int
    abnormal_count: int
    material_shortage_count: int
    overtime_count: int
    return_correction_count: int
    status_conflict_count: int
    pending_appeals_count: int
