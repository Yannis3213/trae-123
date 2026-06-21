from pydantic import BaseModel, Field
from datetime import datetime, date
from typing import Optional, List
from enum import Enum


class UserRole(str, Enum):
    REGISTRAR = "registrar"
    AUDITOR = "auditor"
    REVIEWER = "reviewer"


class TransferStatus(str, Enum):
    PENDING = "待接单"
    ACCEPTED = "已接单"
    PASSED = "验收通过"


class OperationType(str, Enum):
    CREATE = "create"
    ACCEPT = "accept"
    SUPPLEMENT = "supplement"
    HANDLE = "handle"
    RETURN = "return"
    ARCHIVE = "archive"
    UPDATE = "update"


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    username: Optional[str] = None
    user_id: Optional[int] = None
    role: Optional[str] = None


class UserBase(BaseModel):
    username: str
    name: str
    role: UserRole


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class ConsultationBase(BaseModel):
    consultation_no: str
    patient_name: str
    patient_gender: str
    patient_age: int
    patient_phone: str
    visit_date: date
    department: str
    doctor_name: str
    diagnosis: str
    symptoms: Optional[str] = None
    tongue: Optional[str] = None
    pulse: Optional[str] = None
    has_abnormal: bool = False
    abnormal_reason: Optional[str] = None


class ConsultationCreate(ConsultationBase):
    pass


class Consultation(ConsultationBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PrescriptionBase(BaseModel):
    consultation_id: int
    prescription_no: str
    patient_name: str
    patient_gender: str
    patient_age: int
    doctor_name: str
    prescription_date: date
    diagnosis: str
    herbs: str
    dosage: str
    frequency: str
    notes: Optional[str] = None
    has_abnormal: bool = False
    abnormal_reason: Optional[str] = None


class PrescriptionCreate(PrescriptionBase):
    pass


class Prescription(PrescriptionBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TransferOrderBase(BaseModel):
    prescription_id: int
    consultation_id: int
    abnormal_type: Optional[str] = None
    abnormal_reason: Optional[str] = None
    evidence: Optional[str] = None
    supplement_content: Optional[str] = None
    original_value: Optional[str] = None


class TransferOrderCreate(TransferOrderBase):
    pass


class TransferOrderUpdate(BaseModel):
    status: Optional[TransferStatus] = None
    abnormal_reason: Optional[str] = None
    evidence: Optional[str] = None
    supplement_content: Optional[str] = None
    remark: Optional[str] = None
    returned_reason: Optional[str] = None


class TransferOrder(TransferOrderBase):
    id: int
    transfer_no: str
    status: TransferStatus
    current_handler_role: str
    current_handler_id: Optional[int] = None
    current_handler_name: Optional[str] = None
    version: int
    is_overdue: bool
    is_returned: bool
    returned_reason: Optional[str] = None
    created_by: int
    created_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TransferVersion(BaseModel):
    id: int
    transfer_order_id: int
    version: int
    status: str
    handler_role: str
    handler_id: int
    handler_name: Optional[str] = None
    operation: str
    remark: Optional[str] = None
    abnormal_reason: Optional[str] = None
    evidence: Optional[str] = None
    supplement_content: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditTrailBase(BaseModel):
    transfer_order_id: int
    operation_type: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    remark: Optional[str] = None


class AuditTrail(AuditTrailBase):
    id: int
    operator_id: int
    operator_name: Optional[str] = None
    operator_role: str
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AbnormalLedger(BaseModel):
    id: int
    consultation_id: Optional[int] = None
    prescription_id: Optional[int] = None
    transfer_order_id: Optional[int] = None
    abnormal_type: str
    abnormal_reason: str
    status: str
    handled_by: Optional[int] = None
    handled_by_name: Optional[str] = None
    handled_at: Optional[datetime] = None
    created_at: datetime


class BatchOperationRequest(BaseModel):
    ids: List[int]
    operation: str
    remark: Optional[str] = None


class BatchOperationResult(BaseModel):
    success_count: int
    failed_count: int
    results: List[dict]
