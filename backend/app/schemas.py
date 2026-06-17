from __future__ import annotations

from datetime import datetime
from typing import Optional, List, Any
from enum import Enum

from pydantic import BaseModel, Field

from app.models import OrderStatus, AfterSaleType, UserRole, ExceptionType


class UserInfo(BaseModel):
    id: int
    username: str
    name: str
    role: UserRole

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    user: UserInfo
    token: str


class AfterSaleOrderBase(BaseModel):
    title: str
    type: AfterSaleType
    community_name: str
    group_leader: str
    customer_name: str
    customer_phone: str
    amount: str = "0"
    description: str = ""
    has_customer_service_evidence: bool = False
    customer_service_note: str = ""
    missing_materials_reason: str = ""
    deadline_at: Optional[datetime] = None


class AfterSaleOrderCreate(AfterSaleOrderBase):
    pass


class AfterSaleOrderUpdate(BaseModel):
    title: Optional[str] = None
    type: Optional[AfterSaleType] = None
    community_name: Optional[str] = None
    group_leader: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    amount: Optional[str] = None
    description: Optional[str] = None
    has_customer_service_evidence: Optional[bool] = None
    customer_service_note: Optional[str] = None
    missing_materials_reason: Optional[str] = None
    deadline_at: Optional[datetime] = None
    version: Optional[int] = None


class AfterSaleOrderSchema(AfterSaleOrderBase):
    id: int
    order_no: str
    status: OrderStatus
    current_handler: str
    version: int
    created_by: str
    created_at: datetime
    updated_at: datetime
    fulfillment_verified: bool = False
    city_manager_confirmed: bool = False
    is_overdue: bool = False
    is_near_deadline: bool = False
    exception_types: List[str] = []

    class Config:
        from_attributes = True


class AuditTrailSchema(BaseModel):
    id: int
    order_id: int
    action: str
    operator: str
    operator_role: UserRole
    remark: str = ""
    from_status: Optional[OrderStatus] = None
    to_status: Optional[OrderStatus] = None
    created_at: datetime

    class Config:
        from_attributes = True


class OrderDetailResponse(BaseModel):
    order: AfterSaleOrderSchema
    audit_trails: List[AuditTrailSchema]


class OrderListResponse(BaseModel):
    items: List[AfterSaleOrderSchema]
    total: int
    overdue_count: int = 0
    near_deadline_count: int = 0


class ActionRequest(BaseModel):
    remark: str = ""
    missing_reason: str = ""
    version: Optional[int] = None


class BatchActionItem(BaseModel):
    id: int
    version: Optional[int] = None


class BatchActionRequest(BaseModel):
    ids: Optional[List[int]] = None
    items: Optional[List[BatchActionItem]] = None
    remark: str = ""
    missing_reason: str = ""

    def get_items(self) -> List[BatchActionItem]:
        if self.items:
            return self.items
        if self.ids:
            return [BatchActionItem(id=id) for id in self.ids]
        return []


class BatchResultItem(BaseModel):
    id: int
    success: bool = False
    error_type: Optional[str] = None
    error_message: Optional[str] = None
    order_no: Optional[str] = None


class BatchResult(BaseModel):
    success_ids: List[int] = []
    failed_ids: List[int] = []
    errors: List[dict] = []
    details: List[BatchResultItem] = []
