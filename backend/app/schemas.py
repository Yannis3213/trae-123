from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field

from registration.models import UserRole, FormStatus, WarningLevel, BusinessType


class UserOut(BaseModel):
    id: int
    username: str
    role: UserRole
    role_display: str
    employee_id: str
    phone: Optional[str] = None
    first_name: str
    last_name: str
    token: str

    class Config:
        from_attributes = True


class LoginSchema(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    success: bool
    message: str
    user: Optional[UserOut] = None


class EvidenceOut(BaseModel):
    id: int
    form_id: int
    evidence_type: str
    evidence_type_display: str
    evidence_name: str
    description: str
    is_valid: bool
    uploaded_by: Optional[UserOut] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class EvidenceCreate(BaseModel):
    evidence_type: str
    evidence_name: str
    description: str = ''
    is_valid: bool = True


class EvidenceUpdate(BaseModel):
    evidence_type: Optional[str] = None
    evidence_name: Optional[str] = None
    description: Optional[str] = None
    is_valid: Optional[bool] = None


class OperationRecordOut(BaseModel):
    id: int
    form_id: int
    operator: Optional[UserOut] = None
    operator_role: UserRole
    operator_role_display: str
    action: str
    old_status: Optional[FormStatus] = None
    old_status_display: Optional[str] = None
    new_status: Optional[FormStatus] = None
    new_status_display: Optional[str] = None
    notes: str
    created_at: datetime

    class Config:
        from_attributes = True

    @classmethod
    def model_validate(cls, obj, **kwargs):
        if hasattr(obj, 'old_status') and obj.old_status == '':
            obj.old_status = None
        if hasattr(obj, 'new_status') and obj.new_status == '':
            obj.new_status = None
        return super().model_validate(obj, **kwargs)


class MonthlyQueueOut(BaseModel):
    id: int
    form_id: int
    form_no: str
    applicant_name: str
    business_type: BusinessType
    business_type_display: str
    responsible_person: Optional[UserOut] = None
    queue_month: str
    deadline: datetime
    warning_level: WarningLevel
    warning_level_display: str
    form_status: FormStatus
    form_status_display: str
    exception_reason: str
    position: int
    added_at: datetime

    class Config:
        from_attributes = True


class HouseholdRegistrationFormOut(BaseModel):
    id: int
    form_no: str
    applicant_name: str
    applicant_id_card: str
    applicant_phone: str
    applicant_address: str
    business_type: BusinessType
    business_type_display: str
    description: str
    status: FormStatus
    status_display: str
    current_owner: Optional[UserOut] = None
    registrar: Optional[UserOut] = None
    reviewer: Optional[UserOut] = None
    supervisor: Optional[UserOut] = None
    exception_reason: str
    correction_notes: str
    warning_level: WarningLevel
    warning_level_display: str
    deadline: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    evidences: List[EvidenceOut] = []
    operation_records: List[OperationRecordOut] = []
    queue_entry: Optional[MonthlyQueueOut] = None
    allowed_transitions: List['AllowedTransitionOut'] = []

    class Config:
        from_attributes = True


class SuggestedOwnerOut(BaseModel):
    role: str
    role_display: str
    username: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None


class AllowedTransitionOut(BaseModel):
    target_status: FormStatus
    target_status_display: str
    requires_exception_reason: bool = False
    exception_hint: str = ''
    suggested_owner: Optional[SuggestedOwnerOut] = None


class HouseholdRegistrationFormCreate(BaseModel):
    applicant_name: str
    applicant_id_card: str
    applicant_phone: str
    applicant_address: str
    business_type: BusinessType
    description: str


class HouseholdRegistrationFormUpdate(BaseModel):
    applicant_name: Optional[str] = None
    applicant_id_card: Optional[str] = None
    applicant_phone: Optional[str] = None
    applicant_address: Optional[str] = None
    description: Optional[str] = None
    correction_notes: Optional[str] = None


class StatusUpdateSchema(BaseModel):
    new_status: FormStatus
    notes: Optional[str] = None
    exception_reason: Optional[str] = None
    warning_level: Optional[WarningLevel] = None


class FormListResponse(BaseModel):
    total: int
    items: List[HouseholdRegistrationFormOut]


class ApiResponse(BaseModel):
    success: bool
    message: str
    data: Optional[dict] = None
