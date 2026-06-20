from pydantic import BaseModel, Field
from typing import Optional, List


class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str
    role: str


class MaterialOrderBase(BaseModel):
    order_no: str
    title: str
    copyright_material: Optional[str] = None
    auth_verification: Optional[str] = None
    usage_archive: Optional[str] = None
    auditor_remark: Optional[str] = None


class MaterialOrderCreate(MaterialOrderBase):
    pass


class MaterialOrderUpdate(BaseModel):
    title: Optional[str] = None
    copyright_material: Optional[str] = None
    auth_verification: Optional[str] = None
    usage_archive: Optional[str] = None
    auditor_remark: Optional[str] = None


class MaterialOrderResponse(BaseModel):
    id: int
    order_no: str
    title: str
    copyright_material: Optional[str] = None
    auth_verification: Optional[str] = None
    usage_archive: Optional[str] = None
    status: str
    current_handler: Optional[str] = None
    version: int
    auditor_remark: Optional[str] = None
    created_by: str
    created_at: str
    updated_at: str


class AuditTrailResponse(BaseModel):
    id: int
    order_id: int
    order_no: str
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    operator: str
    operator_role: str
    remark: Optional[str] = None
    created_at: str


class BatchOperationRequest(BaseModel):
    ids: List[int]
    action: str
    remark: Optional[str] = None


class BatchResultItem(BaseModel):
    id: Optional[int] = None
    order_no: str
    success: bool
    message: str


class BatchOperationResponse(BaseModel):
    total: int
    success: int
    failed: int
    results: List[BatchResultItem]


class ImportRow(BaseModel):
    order_no: str
    title: str
    copyright_material: Optional[str] = None
    auth_verification: Optional[str] = None
    usage_archive: Optional[str] = None


class ImportMode(BaseModel):
    mode: str = Field(default="skip_conflict", pattern="^(skip_conflict|overwrite|error_on_conflict)$")


class ImportRetryRequest(BaseModel):
    record_ids: List[int]
    mode: str = Field(default="skip_conflict", pattern="^(skip_conflict|overwrite|error_on_conflict)$")


class ImportBatchResponse(BaseModel):
    batch_id: int
    batch_no: str
    total_count: int
    success_count: int
    failed_count: int
    conflict_count: int
    records: List[dict]
