from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: "UserOut"


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    role_name: str

    class Config:
        from_attributes = True


class AuditTrailOut(BaseModel):
    id: int
    order_id: int
    user_id: int
    user_name: str = ""
    user_role: str = ""
    action: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    remark: Optional[str] = None
    evidence_url: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class TailGoodsOrderBase(BaseModel):
    order_no: str
    style_no: str
    style_name: str
    fabric_type: Optional[str] = None
    total_qty: int = 0
    tail_qty: int = 0
    unit_price: Optional[str] = None
    tail_reason: str
    evidence_url: Optional[str] = None
    abnormal_reason: Optional[str] = None
    repair_plan: Optional[str] = None
    process_deadline: Optional[date] = None


class TailGoodsOrderCreate(TailGoodsOrderBase):
    pass


class TailGoodsOrderUpdate(BaseModel):
    style_no: Optional[str] = None
    style_name: Optional[str] = None
    fabric_type: Optional[str] = None
    total_qty: Optional[int] = None
    tail_qty: Optional[int] = None
    unit_price: Optional[str] = None
    tail_reason: Optional[str] = None
    evidence_url: Optional[str] = None
    abnormal_reason: Optional[str] = None
    repair_plan: Optional[str] = None
    process_deadline: Optional[date] = None
    version: Optional[int] = None


class TailGoodsOrderOut(BaseModel):
    id: int
    order_no: str
    style_no: str
    style_name: str
    fabric_type: Optional[str] = None
    total_qty: int
    tail_qty: int
    unit_price: Optional[str] = None
    tail_reason: str
    evidence_url: Optional[str] = None
    status: str
    status_color: str = ""
    abnormal_reason: Optional[str] = None
    repair_plan: Optional[str] = None
    process_deadline: Optional[date] = None
    created_at: datetime
    updated_at: datetime
    registered_at: Optional[datetime] = None
    audited_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    archived_at: Optional[datetime] = None
    created_by_name: Optional[str] = None
    processed_by_name: Optional[str] = None
    reviewed_by_name: Optional[str] = None
    version: int
    audit_trails: List[AuditTrailOut] = []

    class Config:
        from_attributes = True


class OrderListResponse(BaseModel):
    items: List[TailGoodsOrderOut]
    total: int
    page: int
    page_size: int
    stats: dict


class OrderActionRequest(BaseModel):
    remark: Optional[str] = None
    evidence_url: Optional[str] = None
    abnormal_reason: Optional[str] = None
    repair_plan: Optional[str] = None
    version: Optional[int] = None


class BatchImportItemOut(BaseModel):
    id: int
    row_index: int
    order_no: str
    status: str
    detail: Optional[str] = None
    retry_count: int
    last_error: Optional[str] = None
    order_id: Optional[int] = None

    class Config:
        from_attributes = True


class BatchImportOut(BaseModel):
    id: int
    batch_no: str
    file_name: str
    total_count: int
    success_count: int
    fail_count: int
    conflict_count: int
    new_count: int
    overwrite_count: int
    status: str
    imported_at: datetime
    retry_parent_id: Optional[int] = None
    items: List[BatchImportItemOut] = []

    class Config:
        from_attributes = True


class BatchListResponse(BaseModel):
    items: List[BatchImportOut]
    total: int


class BatchRetryRequest(BaseModel):
    item_ids: List[int]
    mode: str = "overwrite"


class BatchPreviewRow(BaseModel):
    row_index: int
    order_no: str
    style_no: str
    style_name: str
    fabric_type: Optional[str] = None
    total_qty: int = 0
    tail_qty: int = 0
    unit_price: Optional[str] = None
    tail_reason: str
    import_strategy: str
    conflict_reason: Optional[str] = None


TokenResponse.model_rebuild()
