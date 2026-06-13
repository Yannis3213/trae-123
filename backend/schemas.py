from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from models import UserRole, PurchaseOrderStatus, Priority


class UserBase(BaseModel):
    username: str
    full_name: str
    role: UserRole


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str
    user: User


class OrderBookBase(BaseModel):
    isbn: Optional[str] = None
    book_title: str
    author: Optional[str] = None
    publisher: Optional[str] = None
    quantity: int = 1
    unit_price: int = 0


class OrderBookCreate(OrderBookBase):
    pass


class OrderBook(OrderBookBase):
    id: int
    order_id: int

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    filename: str
    file_path: str
    file_size: Optional[int] = None
    evidence_type: Optional[str] = None


class AttachmentCreate(AttachmentBase):
    pass


class Attachment(AttachmentBase):
    id: int
    order_id: int
    uploaded_by: Optional[int] = None
    upload_time: datetime

    class Config:
        from_attributes = True


class HandlingRecordBase(BaseModel):
    action: str
    from_status: Optional[PurchaseOrderStatus] = None
    to_status: Optional[PurchaseOrderStatus] = None
    result: Optional[str] = None
    notes: Optional[str] = None


class HandlingRecordCreate(HandlingRecordBase):
    pass


class HandlingRecord(HandlingRecordBase):
    id: int
    order_id: int
    handler_id: int
    handler: Optional[User] = None
    return_reason: Optional[str] = None
    version_before: Optional[int] = None
    version_after: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteBase(BaseModel):
    content: str


class AuditNoteCreate(AuditNoteBase):
    pass


class AuditNote(AuditNoteBase):
    id: int
    order_id: int
    author_id: int
    author: Optional[User] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionRecordBase(BaseModel):
    exception_type: str
    reason: str


class ExceptionRecordCreate(ExceptionRecordBase):
    pass


class ExceptionRecord(ExceptionRecordBase):
    id: int
    order_id: int
    reported_by: Optional[int] = None
    created_at: datetime
    resolved: bool = False
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PurchaseOrderBase(BaseModel):
    title: str
    description: Optional[str] = None
    priority: Priority = Priority.MEDIUM
    deadline: Optional[datetime] = None
    supplier: Optional[str] = None
    books: List[OrderBookCreate] = Field(default_factory=list)


class PurchaseOrderCreate(PurchaseOrderBase):
    pass


class PurchaseOrderUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[Priority] = None
    deadline: Optional[datetime] = None
    supplier: Optional[str] = None
    books: Optional[List[OrderBookCreate]] = None
    return_reason: Optional[str] = None
    inspection_result: Optional[str] = None
    shelf_result: Optional[str] = None


class PurchaseOrderAction(BaseModel):
    action: str
    notes: Optional[str] = None
    return_reason: Optional[str] = None
    audit_note: Optional[str] = None
    version: int
    has_evidence: Optional[bool] = False


class BatchActionResult(BaseModel):
    order_id: int
    order_no: str
    success: bool
    code: Optional[str] = None
    message: Optional[str] = None
    remedy: Optional[str] = None
    required_role: Optional[str] = None
    status: Optional[str] = None
    status_name: Optional[str] = None
    version: Optional[int] = None


class BatchPurchaseOrderAction(BaseModel):
    action: str
    order_ids: List[int]
    notes: Optional[str] = None
    audit_note: Optional[str] = None
    version_map: Optional[dict] = None
    has_evidence: Optional[bool] = False


class BatchResponse(BaseModel):
    total: int
    success_count: int
    failed_count: int
    results: List[BatchActionResult]


class PurchaseOrder(PurchaseOrderBase):
    id: int
    order_no: str
    status: PurchaseOrderStatus
    version: int
    current_handler_id: Optional[int] = None
    current_handler: Optional[User] = None
    responsible_person_id: Optional[int] = None
    responsible_person: Optional[User] = None
    book_count: int = 0
    total_amount: int = 0
    has_attachment: bool = False
    has_evidence: bool = False
    exception_tag: Optional[str] = None
    return_reason: Optional[str] = None
    inspection_result: Optional[str] = None
    shelf_result: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    books: List[OrderBook] = Field(default_factory=list)
    attachments: List[Attachment] = Field(default_factory=list)
    handling_records: List[HandlingRecord] = Field(default_factory=list)
    audit_notes: List[AuditNote] = Field(default_factory=list)
    exception_records: List[ExceptionRecord] = Field(default_factory=list)

    class Config:
        from_attributes = True


class PurchaseOrderListItem(BaseModel):
    id: int
    order_no: str
    title: str
    status: PurchaseOrderStatus
    priority: Priority
    current_handler_id: Optional[int] = None
    current_handler_name: Optional[str] = None
    responsible_person_id: Optional[int] = None
    responsible_person_name: Optional[str] = None
    deadline: Optional[datetime] = None
    exception_tag: Optional[str] = None
    has_attachment: bool = False
    has_evidence: bool = False
    book_count: int = 0
    total_amount: int = 0
    version: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    overdue_status: Optional[str] = None
    available_actions: List[str] = Field(default_factory=list)
    not_actionable_reason: Optional[str] = None

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    total: int
    draft: int
    pending_accept: int
    accepted: int
    purchasing: int
    delivered: int
    inspection_passed: int
    shelved: int
    archived: int
    rejected: int
    returned_for_correction: int
    normal: int
    approaching: int
    overdue: int
