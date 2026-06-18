from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, Field


class UserLogin(BaseModel):
    username: str
    password: str


class UserInfo(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    role_label: str
    department: str

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    token: str
    user: UserInfo


class OrderBase(BaseModel):
    client_name: str
    client_account: str
    exception_type: str
    exception_reason: str = ""
    evidence: str = ""


class OrderCreate(OrderBase):
    registrar_id: Optional[int] = None


class OrderUpdate(BaseModel):
    client_name: Optional[str] = None
    client_account: Optional[str] = None
    exception_type: Optional[str] = None
    exception_reason: Optional[str] = None
    evidence: Optional[str] = None
    registrar_remark: Optional[str] = None
    supervisor_remark: Optional[str] = None
    manager_remark: Optional[str] = None
    registrar_id: Optional[int] = None
    supervisor_id: Optional[int] = None


class OrderAssign(BaseModel):
    registrar_id: int


class OrderProgress(BaseModel):
    remark: Optional[str] = ""


class OrderSimple(BaseModel):
    id: int
    order_no: str
    client_name: str
    client_account: str
    exception_type: str
    status: str
    warning: str
    created_at: datetime
    deadline_at: datetime
    current_handler_name: str = ""
    registrar_name: str = ""
    supervisor_name: str = ""

    class Config:
        from_attributes = True


class OrderDetail(BaseModel):
    id: int
    order_no: str
    client_name: str
    client_account: str
    exception_type: str
    exception_reason: str
    status: str
    warning: str
    evidence: str
    registrar_remark: str
    supervisor_remark: str
    manager_remark: str
    version: int
    created_at: datetime
    deadline_at: datetime
    updated_at: datetime
    created_by_name: str = ""
    registrar_name: str = ""
    supervisor_name: str = ""
    manager_name: str = ""
    current_handler_name: str = ""
    current_handler_role: str = ""
    can_actions: List[str] = []
    audit_logs: List["AuditLogInfo"] = []

    class Config:
        from_attributes = True


class AuditLogInfo(BaseModel):
    id: int
    order_id: int
    operator_name: str
    operator_role: str
    operator_role_label: str = ""
    action: str
    from_status: str
    to_status: str
    remark: str
    created_at: datetime

    class Config:
        from_attributes = True


class OrderListResponse(BaseModel):
    total: int
    items: List[OrderSimple]


class DashboardStats(BaseModel):
    total_count: int
    pending_count: int
    processing_count: int
    closed_count: int
    normal_count: int
    approaching_count: int
    overdue_count: int
    my_pending: int


class BatchActionRequest(BaseModel):
    ids: List[int]
    action: str
    remark: str = ""
    target_id: Optional[int] = None


class BatchResult(BaseModel):
    success: int
    failed: int
    failed_items: List[Any] = []
