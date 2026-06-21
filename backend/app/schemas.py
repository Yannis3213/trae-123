from __future__ import annotations

from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class Role:
    RECEPTION = "reception"
    DOCTOR = "doctor"
    DIRECTOR = "director"


class Status:
    PENDING_ACCEPT = "待接单"
    ACCEPTED = "已接单"
    PENDING_REVIEW = "待院长复核"
    ACCEPTANCE_PASSED = "验收通过"
    RETURNED_CORRECTION = "退回补正"
    MATERIAL_SHORTAGE = "缺料"
    TIMEOUT = "超时"
    STATUS_CONFLICT = "状态冲突"


STATUS_FLOW = {
    Status.PENDING_ACCEPT: [Status.ACCEPTED, Status.RETURNED_CORRECTION],
    Status.ACCEPTED: [Status.PENDING_REVIEW, Status.MATERIAL_SHORTAGE, Status.TIMEOUT, Status.RETURNED_CORRECTION],
    Status.PENDING_REVIEW: [Status.ACCEPTED],
    Status.RETURNED_CORRECTION: [Status.PENDING_ACCEPT],
    Status.MATERIAL_SHORTAGE: [Status.ACCEPTED],
    Status.TIMEOUT: [Status.ACCEPTED],
}


class UserOut(BaseModel):
    id: int
    username: str
    name: str
    role: str
    store: str


class LoginIn(BaseModel):
    username: str
    password: str


class LoginOut(BaseModel):
    token: str
    user: UserOut


class RecordSource:
    ORIGINAL = "原始记录"
    SUPPLEMENTARY = "补录记录"


class TreatmentPlanCreate(BaseModel):
    patient_name: str
    patient_gender: str
    patient_age: int
    patient_phone: str
    diagnosis: str
    treatment_content: str
    estimated_fee: float = Field(gt=0)
    next_visit_date: Optional[str] = None
    remarks: Optional[str] = None


class TreatmentPlanUpdate(BaseModel):
    diagnosis: Optional[str] = None
    treatment_content: Optional[str] = None
    estimated_fee: Optional[float] = Field(default=None, gt=0)
    next_visit_date: Optional[str] = None
    remarks: Optional[str] = None


class TreatmentPlanOut(BaseModel):
    id: int
    plan_no: str
    patient_name: str
    patient_gender: str
    patient_age: int
    patient_phone: str
    diagnosis: str
    treatment_content: str
    estimated_fee: float
    next_visit_date: Optional[str]
    remarks: Optional[str]
    status: str
    current_handler_role: Optional[str]
    created_by: int
    created_by_name: str
    created_at: str
    updated_at: str


class TreatmentPlanDetail(TreatmentPlanOut):
    original_records: list[dict]
    supplementary_records: list[dict]
    audit_trail: list[dict]
    exception_reasons: list[dict]


class StatusTransitionIn(BaseModel):
    target_status: str
    remark: Optional[str] = None
    exception_reason: Optional[str] = None


class CorrectionIn(BaseModel):
    diagnosis: Optional[str] = None
    treatment_content: Optional[str] = None
    estimated_fee: Optional[float] = Field(default=None, gt=0)
    next_visit_date: Optional[str] = None
    remarks: Optional[str] = None
    correction_reason: str


class ReviewIn(BaseModel):
    passed: bool
    review_remark: Optional[str] = None
