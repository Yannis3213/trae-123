from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List
from database import OrderStatus, OrderType, Role, ImportStatus


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=50)


class LoginResponse(BaseModel):
    token: str
    user: dict


class UserInfo(BaseModel):
    id: int
    username: str
    real_name: str
    role: Role

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    id: int
    file_name: str
    file_size: int
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessingTrackBase(BaseModel):
    id: int
    from_status: Optional[OrderStatus] = None
    to_status: OrderStatus
    handler_name: str
    handler_role: Role
    action: str
    comment: Optional[str] = None
    processed_at: datetime

    class Config:
        from_attributes = True


class ReturnOrderList(BaseModel):
    id: int
    order_no: str
    order_type: OrderType
    status: OrderStatus
    customer_name: str
    product_name: str
    product_sku: str
    quantity: int
    version: int
    current_handler: Optional[UserInfo] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ReturnOrderDetail(BaseModel):
    id: int
    order_no: str
    order_type: OrderType
    status: OrderStatus
    version: int
    customer_name: str
    product_name: str
    product_sku: str
    quantity: int
    return_reason: Optional[str] = None
    warehouse_entry_evidence: Optional[str] = None
    quality_evidence: Optional[str] = None
    location_evidence: Optional[str] = None
    location_code: Optional[str] = None
    quality_result: Optional[str] = None
    current_handler: Optional[UserInfo] = None
    created_at: datetime
    updated_at: datetime
    tracks: List[ProcessingTrackBase] = []
    attachments: List[AttachmentBase] = []
    import_error: Optional[str] = None
    corrected_from_import_detail_id: Optional[int] = None
    corrected_from_batch_no: Optional[str] = None
    corrected_from_row_number: Optional[int] = None

    class Config:
        from_attributes = True


class OrderStatusTransition(BaseModel):
    target_status: OrderStatus
    current_version: int
    comment: Optional[str] = None
    evidence: Optional[dict] = None


class ImportDetailItem(BaseModel):
    id: int
    row_number: int
    order_no: str
    success: bool
    error_message: Optional[str] = None
    order_id: Optional[int] = None
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    product_sku: Optional[str] = None
    quantity: Optional[int] = None
    return_reason: Optional[str] = None
    order_type: Optional[str] = None
    corrected_by_name: Optional[str] = None
    corrected_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ImportDetailFull(BaseModel):
    id: int
    batch_import_id: int
    batch_no: str
    row_number: int
    order_no: str
    success: bool
    error_message: Optional[str] = None
    order_id: Optional[int] = None
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    product_sku: Optional[str] = None
    quantity: Optional[int] = None
    return_reason: Optional[str] = None
    order_type: Optional[str] = None
    raw_data: Optional[str] = None
    corrected_by_id: Optional[int] = None
    corrected_by_name: Optional[str] = None
    corrected_at: Optional[datetime] = None
    corrected_orders: List[dict] = []

    class Config:
        from_attributes = True


class CorrectImportRequest(BaseModel):
    new_order_no: str
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    product_sku: Optional[str] = None
    quantity: Optional[int] = None
    return_reason: Optional[str] = None
    order_type: Optional[str] = None
    comment: Optional[str] = None


class BatchImportList(BaseModel):
    id: int
    batch_no: str
    file_name: str
    total_count: int
    success_count: int
    failed_count: int
    status: ImportStatus
    imported_by_name: str
    imported_at: datetime

    class Config:
        from_attributes = True


class BatchImportDetail(BaseModel):
    id: int
    batch_no: str
    file_name: str
    total_count: int
    success_count: int
    failed_count: int
    status: ImportStatus
    imported_by_name: str
    imported_at: datetime
    details: List[ImportDetailItem] = []

    class Config:
        from_attributes = True


class ApiResponse(BaseModel):
    success: bool = True
    message: str = "操作成功"
    data: Optional[dict] = None


class OrderStatistics(BaseModel):
    total: int = 0
    pending_assign: int = 0
    transferred: int = 0
    visited: int = 0
    by_status: dict = {}
    by_type: dict = {}
