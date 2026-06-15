from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, Field, field_validator


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserInfo"


class UserInfo(BaseModel):
    id: int
    username: str
    name: str
    role: str


class UserBase(BaseModel):
    username: str
    name: str
    role: str


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class InspectionOrderBase(BaseModel):
    equipment_name: str
    equipment_code: str
    location: str
    inspection_date: datetime
    inspector: str
    anomaly_type: Optional[str] = None
    anomaly_description: Optional[str] = None
    material_status: str = "正常"
    deadline: Optional[datetime] = None


class InspectionOrderCreate(InspectionOrderBase):
    order_no: Optional[str] = None


class InspectionOrderUpdate(BaseModel):
    equipment_name: Optional[str] = None
    equipment_code: Optional[str] = None
    location: Optional[str] = None
    inspection_date: Optional[datetime] = None
    inspector: Optional[str] = None
    anomaly_type: Optional[str] = None
    anomaly_description: Optional[str] = None
    material_status: Optional[str] = None
    deadline: Optional[datetime] = None


class InspectionOrderResponse(BaseModel):
    id: int
    order_no: str
    equipment_name: str
    equipment_code: str
    location: str
    inspection_date: datetime
    inspector: str
    status: str
    current_handler: str
    anomaly_type: Optional[str]
    anomaly_description: Optional[str]
    material_status: str
    deadline: Optional[datetime]
    version: int
    created_by: str
    created_at: datetime
    updated_at: datetime
    import_batch_no: Optional[str]
    import_source: Optional[str]
    is_overdue: Optional[bool] = False

    class Config:
        from_attributes = True


class InspectionOrderDetailResponse(InspectionOrderResponse):
    attachments: List["AttachmentResponse"] = []
    processing_records: List["ProcessingRecordResponse"] = []


class StatusTransitionRequest(BaseModel):
    order_ids: List[int]
    target_status: str
    remark: Optional[str] = None
    version_map: Optional[dict] = None
    anomaly_reason: Optional[str] = None

    @field_validator("target_status")
    def validate_target_status(cls, v):
        valid_statuses = ["待补正", "复核中", "办结"]
        if v not in valid_statuses:
            raise ValueError(f"无效的目标状态，必须是: {valid_statuses}")
        return v


class BatchOperationResult(BaseModel):
    order_id: int
    order_no: str
    success: bool
    result_message: str


class BatchOperationResponse(BaseModel):
    batch_no: str
    action: str
    total_count: int
    success_count: int
    fail_count: int
    results: List[BatchOperationResult]


class AttachmentUploadRequest(BaseModel):
    file_name: str
    file_type: str
    file_size: int
    file_data: str
    evidence_type: str
    expected_version: Optional[int] = None

    @field_validator("evidence_type")
    def validate_evidence_type(cls, v):
        valid_types = ["巡检照片", "巡检记录", "维修确认单", "验收照片", "缺料证明"]
        if v not in valid_types:
            raise ValueError(f"无效的证据类型，必须是: {valid_types}")
        return v


class AttachmentResponse(BaseModel):
    id: int
    order_id: int
    file_name: str
    file_type: str
    file_size: int
    evidence_type: str
    uploaded_by: str
    created_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordResponse(BaseModel):
    id: int
    order_id: int
    from_status: str
    to_status: str
    action: str
    handler: str
    remark: Optional[str]
    anomaly_reason: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogResponse(BaseModel):
    id: int
    order_id: Optional[int]
    operator_name: str
    operator_role: str
    action: str
    detail: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class ImportBatchResponse(BaseModel):
    id: int
    batch_no: str
    source: str
    total_count: int
    success_count: int
    fail_count: int
    difference_detail: Optional[str]
    imported_by: str
    created_at: datetime

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    pending_correction: int
    under_review: int
    completed: int
    overdue: int
    total: int


TokenResponse.model_rebuild()
InspectionOrderDetailResponse.model_rebuild()
