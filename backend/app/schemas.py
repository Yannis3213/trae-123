from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict
from .models import (
    Role, OrderStatus, Priority, WarningLevel,
    ProcessingNode, ExceptionTag
)


class UserBase(BaseModel):
    username: str
    full_name: str
    role: Role


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AttachmentBase(BaseModel):
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    is_required: bool = False
    node: ProcessingNode


class AttachmentCreate(AttachmentBase):
    file_path: str
    uploaded_by: str
    order_id: int


class AttachmentResponse(AttachmentBase):
    id: int
    order_id: int
    uploaded_by: str
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProcessingRecordBase(BaseModel):
    node: ProcessingNode
    action: str
    result: Optional[str] = None
    return_reason: Optional[str] = None
    processing_result: Optional[str] = None
    exception_tag: Optional[ExceptionTag] = None


class ProcessingRecordCreate(ProcessingRecordBase):
    order_id: int
    from_status: Optional[OrderStatus] = None
    to_status: Optional[OrderStatus] = None
    handler: str
    handler_role: Role


class ProcessingRecordResponse(ProcessingRecordBase):
    id: int
    order_id: int
    from_status: Optional[OrderStatus] = None
    to_status: Optional[OrderStatus] = None
    handler: str
    handler_role: Role
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditRemarkBase(BaseModel):
    remark: str


class AuditRemarkCreate(AuditRemarkBase):
    order_id: int
    created_by: str


class AuditRemarkResponse(AuditRemarkBase):
    id: int
    order_id: int
    created_by: str
    created_by_role: Optional[Role] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExceptionReasonBase(BaseModel):
    exception_tag: ExceptionTag
    reason: str
    node: ProcessingNode


class ExceptionReasonCreate(ExceptionReasonBase):
    order_id: int
    reported_by: str


class ExceptionReasonResponse(ExceptionReasonBase):
    id: int
    order_id: int
    reported_by: str
    created_at: datetime
    resolved: bool
    resolved_at: Optional[datetime] = None
    resolved_by: Optional[str] = None
    correction_note: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ColdChainOutboundOrderBase(BaseModel):
    order_no: str
    customer_name: str
    product_name: str
    quantity: int
    temperature_requirement: str
    priority: Priority = Priority.MEDIUM
    responsible_person: str
    deadline: date
    current_node: ProcessingNode = ProcessingNode.OUTBOUND_REVIEW


class ColdChainOutboundOrderCreate(ColdChainOutboundOrderBase):
    exception_tag: Optional[ExceptionTag] = None
    exception_reason: Optional[str] = None


class ColdChainOutboundOrderUpdate(BaseModel):
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    temperature_requirement: Optional[str] = None
    priority: Optional[Priority] = None
    responsible_person: Optional[str] = None
    deadline: Optional[date] = None
    exception_tag: Optional[ExceptionTag] = None
    exception_reason: Optional[str] = None


class ColdChainOutboundOrderResponse(ColdChainOutboundOrderBase):
    id: int
    status: OrderStatus
    current_handler: Optional[str] = None
    exception_tag: Optional[ExceptionTag] = None
    exception_reason: Optional[str] = None
    version: int
    created_by: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    warning_level: WarningLevel = WarningLevel.NORMAL

    model_config = ConfigDict(from_attributes=True)


class ColdChainOutboundOrderDetailResponse(ColdChainOutboundOrderResponse):
    attachments: List[AttachmentResponse] = []
    processing_records: List[ProcessingRecordResponse] = []
    audit_remarks: List[AuditRemarkResponse] = []
    exception_reasons: List[ExceptionReasonResponse] = []


class OrderTransitionRequest(BaseModel):
    order_id: int
    current_version: int
    action: str
    processing_result: Optional[str] = None
    return_reason: Optional[str] = None
    to_status: Optional[OrderStatus] = None
    next_handler: Optional[str] = None
    exception_tag: Optional[ExceptionTag] = None
    exception_reason: Optional[str] = None
    correction_note: Optional[str] = None


class BatchProcessingItem(BaseModel):
    order_id: int
    current_version: int
    action: str
    processing_result: Optional[str] = None
    return_reason: Optional[str] = None
    to_status: Optional[OrderStatus] = None
    next_handler: Optional[str] = None
    exception_tag: Optional[ExceptionTag] = None
    exception_reason: Optional[str] = None
    correction_note: Optional[str] = None


class BatchProcessingRequest(BaseModel):
    items: List[BatchProcessingItem]


class BatchProcessingResultItem(BaseModel):
    order_id: int
    order_no: str
    success: bool
    message: str
    status: Optional[OrderStatus] = None
    version: Optional[int] = None
    warning_level: Optional[WarningLevel] = None
    current_handler: Optional[str] = None


class BatchProcessingResponse(BaseModel):
    total: int
    success_count: int
    failed_count: int
    results: List[BatchProcessingResultItem]


class StatisticsResponse(BaseModel):
    total: int
    pending_assignment: int
    processing: int
    closed: int
    normal: int
    near_expiry: int
    overdue: int
    my_pending: int


class ListFilterParams(BaseModel):
    status: Optional[OrderStatus] = None
    priority: Optional[Priority] = None
    warning_level: Optional[WarningLevel] = None
    exception_tag: Optional[ExceptionTag] = None
    current_node: Optional[ProcessingNode] = None
    responsible_person: Optional[str] = None
    current_handler: Optional[str] = None
    search: Optional[str] = None
    page: int = 1
    page_size: int = 20


class ListResponse(BaseModel):
    items: List[ColdChainOutboundOrderResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
