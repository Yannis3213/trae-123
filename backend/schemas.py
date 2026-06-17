from pydantic import BaseModel, field_validator
from typing import Optional, List
from datetime import datetime

VALID_ACTION_TYPES = ["转办", "回访", "回退登记员", "退回补正", "补正提交", "归档", "医师确认", "药房确认"]
REMARK_REQUIRED_ACTIONS = ["退回补正", "补正提交", "归档", "医师确认", "药房确认"]


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str
    role: str

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    token: str
    user: UserResponse


class EvidenceBase(BaseModel):
    evidence_type: str
    evidence_name: str
    uploader: Optional[str] = None


class EvidenceResponse(EvidenceBase):
    id: int
    acceptance_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class CorrectionBase(BaseModel):
    acceptance_id: int
    correction_reason: str
    correction_content: Optional[str] = ""
    corrector: str
    corrector_role: str


class CorrectionCreate(CorrectionBase):
    pass


class CorrectionResolve(BaseModel):
    correction_content: str
    resolver: str
    resolver_role: str


class CorrectionResponse(CorrectionBase):
    id: int
    is_resolved: bool
    resolved_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class OperationLogResponse(BaseModel):
    id: int
    acceptance_id: int
    operator_name: str
    operator_role: str
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class HerbAcceptanceBase(BaseModel):
    herb_name: str
    batch_no: str
    quantity: int
    unit: str = "kg"
    supplier: Optional[str] = None
    incoming_date: datetime
    expected_date: Optional[datetime] = None


class HerbAcceptanceCreate(HerbAcceptanceBase):
    created_by: Optional[str] = None


class HerbAcceptanceUpdate(BaseModel):
    herb_name: Optional[str] = None
    batch_no: Optional[str] = None
    quantity: Optional[int] = None
    unit: Optional[str] = None
    supplier: Optional[str] = None
    incoming_date: Optional[datetime] = None
    expected_date: Optional[datetime] = None
    abnormal_reason: Optional[str] = None
    evidence_complete: Optional[bool] = None


class StatusUpdate(BaseModel):
    target_status: str
    operator_name: str
    operator_role: str
    remark: Optional[str] = None
    action_type: str

    @field_validator("action_type")
    @classmethod
    def validate_action_type(cls, v):
        if v not in VALID_ACTION_TYPES:
            raise ValueError(f"action_type 必须是以下之一：{VALID_ACTION_TYPES}，收到「{v}」")
        return v

    @field_validator("remark")
    @classmethod
    def validate_remark_by_action(cls, v, info):
        at = info.data.get("action_type") if hasattr(info, "data") else None
        if at in REMARK_REQUIRED_ACTIONS and (v is None or not v.strip()):
            raise ValueError(f"执行「{at}」必须填写备注说明")
        return v


class BatchStatusUpdate(BaseModel):
    ids: List[int]
    target_status: str
    operator_name: str
    operator_role: str
    remark: Optional[str] = None
    action_type: str

    @field_validator("action_type")
    @classmethod
    def validate_action_type(cls, v):
        if v not in VALID_ACTION_TYPES:
            raise ValueError(f"action_type 必须是以下之一：{VALID_ACTION_TYPES}，收到「{v}」")
        return v

    @field_validator("remark")
    @classmethod
    def validate_remark_by_action(cls, v, info):
        at = info.data.get("action_type") if hasattr(info, "data") else None
        if at in REMARK_REQUIRED_ACTIONS and (v is None or not v.strip()):
            raise ValueError(f"执行「{at}」必须填写备注说明")
        return v


class HerbAcceptanceResponse(HerbAcceptanceBase):
    id: int
    order_no: str
    status: str
    current_role: str
    is_overdue: bool
    is_expiring: bool
    evidence_complete: bool
    abnormal_reason: Optional[str] = None
    correction_count: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    created_by: Optional[str] = None
    operations: List[OperationLogResponse] = []
    corrections: List[CorrectionResponse] = []
    evidence: List[EvidenceResponse] = []

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    total: int
    pending: int
    transferred: int
    visited: int
    overdue: int
    expiring: int
    abnormal: int
