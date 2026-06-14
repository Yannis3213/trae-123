from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class RoleEnum(str, Enum):
    FABRIC_REGISTRAR = "fabric_registrar"
    FABRIC_SUPERVISOR = "fabric_supervisor"
    ORDER_FOLLOWER = "order_follower"
    PATTERN_SUPERVISOR = "pattern_supervisor"
    FACTORY_REVIEWER = "factory_reviewer"


class OrderStatusEnum(str, Enum):
    PENDING_VERIFICATION = "pending_verification"
    VERIFICATION_FAILED = "verification_failed"
    VERIFICATION_COMPLETED = "verification_completed"
    SUPPLEMENT_REQUIRED = "supplement_required"
    PENDING_CUTTING_RECEIPT = "pending_cutting_receipt"
    PENDING_FOLLOWER_CONFIRM = "pending_follower_confirm"
    PENDING_PATTERN_CONFIRM = "pending_pattern_confirm"
    PENDING_FINAL_ARCHIVE = "pending_final_archive"
    ARCHIVED = "archived"


class WarningLevelEnum(str, Enum):
    NORMAL = "normal"
    APPROACHING = "approaching"
    OVERDUE = "overdue"


class ArchiveStatusEnum(str, Enum):
    NOT_ARCHIVED = "not_archived"
    PENDING_ARCHIVE = "pending_archive"
    ARCHIVED = "archived"


class ResponsiblePostEnum(str, Enum):
    FABRIC_REGISTRAR = "fabric_registrar"
    FABRIC_SUPERVISOR = "fabric_supervisor"
    ORDER_FOLLOWER = "order_follower"
    PATTERN_SUPERVISOR = "pattern_supervisor"
    FACTORY_REVIEWER = "factory_reviewer"


class UserBase(BaseModel):
    username: str
    name: str
    role: RoleEnum


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    category: Optional[str] = None


class AttachmentCreate(AttachmentBase):
    pass


class AttachmentResponse(AttachmentBase):
    id: int
    order_id: int
    uploaded_by: Optional[str] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordBase(BaseModel):
    action: str
    handler: str
    handler_role: Optional[str] = None
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    opinion: Optional[str] = None
    remark: Optional[str] = None


class ProcessingRecordCreate(ProcessingRecordBase):
    pass


class ProcessingRecordResponse(ProcessingRecordBase):
    id: int
    order_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class AuditRemarkBase(BaseModel):
    content: str


class AuditRemarkCreate(AuditRemarkBase):
    pass


class AuditRemarkResponse(AuditRemarkBase):
    id: int
    order_id: int
    created_by: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonBase(BaseModel):
    reason_type: str
    description: str
    related_module: Optional[str] = None


class ExceptionReasonCreate(ExceptionReasonBase):
    pass


class ExceptionReasonResponse(ExceptionReasonBase):
    id: int
    order_id: int
    created_by: Optional[str] = None
    created_at: datetime
    resolved: int = 0
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class FabricPurchaseOrderBase(BaseModel):
    order_no: str
    fabric_name: str
    fabric_type: Optional[str] = None
    quantity: int
    unit: str = "米"
    supplier: Optional[str] = None
    expected_date: Optional[datetime] = None
    actual_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    fabric_purchase_data: Optional[str] = None
    arrival_inspection_data: Optional[str] = None
    registration_data: Optional[str] = None


class FabricPurchaseOrderCreate(FabricPurchaseOrderBase):
    pass


class FabricPurchaseOrderUpdate(BaseModel):
    fabric_name: Optional[str] = None
    fabric_type: Optional[str] = None
    quantity: Optional[int] = None
    unit: Optional[str] = None
    supplier: Optional[str] = None
    expected_date: Optional[datetime] = None
    actual_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    fabric_purchase_data: Optional[str] = None
    arrival_inspection_data: Optional[str] = None
    registration_data: Optional[str] = None


class FabricPurchaseOrderResponse(FabricPurchaseOrderBase):
    id: int
    status: OrderStatusEnum
    version: int
    current_handler: Optional[str] = None
    current_handler_name: Optional[str] = None
    responsible_post: Optional[ResponsiblePostEnum] = None
    last_handler: Optional[str] = None
    last_handler_name: Optional[str] = None
    last_opinion: Optional[str] = None
    warning_level: WarningLevelEnum
    archive_status: ArchiveStatusEnum
    cutting_receipt_data: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[str] = None
    attachments: List[AttachmentResponse] = []
    processing_records: List[ProcessingRecordResponse] = []
    audit_remarks: List[AuditRemarkResponse] = []
    exception_reasons: List[ExceptionReasonResponse] = []
    cutting_receipts: List["CuttingReceiptResponse"] = []

    class Config:
        from_attributes = True


class CuttingReceiptBase(BaseModel):
    receipt_no: Optional[str] = None
    cutting_quantity: Optional[int] = None
    cutting_unit: str = "米"
    received_by: Optional[str] = None
    received_by_name: Optional[str] = None
    received_at: Optional[datetime] = None
    warehouse_keeper: Optional[str] = None
    pattern_room_remark: Optional[str] = None
    remark: Optional[str] = None


class CuttingReceiptCreate(CuttingReceiptBase):
    version: int


class CuttingReceiptResponse(CuttingReceiptBase):
    id: int
    order_id: int
    created_by: Optional[str] = None
    created_by_name: Optional[str] = None
    created_at: datetime
    confirmed_by_follower: int = 0
    follower_confirmed_at: Optional[datetime] = None
    follower_confirmed_by: Optional[str] = None
    confirmed_by_pattern: int = 0
    pattern_confirmed_at: Optional[datetime] = None
    pattern_confirmed_by: Optional[str] = None

    class Config:
        from_attributes = True


class CuttingReceiptConfirmRequest(BaseModel):
    version: int
    opinion: Optional[str] = None


class StatusUpdateRequest(BaseModel):
    action: str
    opinion: Optional[str] = None
    remark: Optional[str] = None
    version: int


class SupplementRequest(BaseModel):
    module: str
    data: str
    opinion: Optional[str] = None
    version: int


class BatchItem(BaseModel):
    id: int
    version: int


class BatchProcessRequest(BaseModel):
    items: List[BatchItem]
    action: str
    opinion: Optional[str] = None


class BatchResultItem(BaseModel):
    id: int
    order_no: Optional[str] = None
    success: bool
    message: str
    status: Optional[str] = None
    current_handler: Optional[str] = None
    current_handler_name: Optional[str] = None
    responsible_post: Optional[str] = None


class BatchProcessResponse(BaseModel):
    total: int
    success_count: int
    failed_count: int
    results: List[BatchResultItem]


class OrderListResponse(BaseModel):
    total: int
    items: List[FabricPurchaseOrderResponse]
    page: int
    page_size: int
