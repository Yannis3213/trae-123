from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field
from models import BillStatus, DueStatus, BillType, Role


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    username: str
    display_name: str
    role: Role


class AttachmentOut(BaseModel):
    id: int
    bill_id: int
    filename: str
    file_type: str
    evidence_type: Optional[str] = None
    uploaded_by: Optional[str] = None
    uploaded_at: datetime


class AttachmentCreate(BaseModel):
    filename: str
    file_type: str
    evidence_type: Optional[str] = None


class ProcessingRecordOut(BaseModel):
    id: int
    bill_id: int
    handler_name: str
    handler_role: Role
    action: str
    from_status: Optional[BillStatus] = None
    to_status: Optional[BillStatus] = None
    remark: Optional[str] = None
    anomaly_reason: Optional[str] = None
    version_at_action: int
    node_deadline: Optional[datetime] = None
    created_at: datetime


class AuditNoteOut(BaseModel):
    id: int
    bill_id: int
    author_name: str
    author_role: Role
    content: str
    created_at: datetime


class AuditNoteCreate(BaseModel):
    content: str


class RentBillCreate(BaseModel):
    tenant_name: str
    room_no: str
    bill_type: BillType = BillType.RENT
    amount: float
    period_start: str
    period_end: str
    due_date: str
    evidence_contract: bool = False
    evidence_payment: bool = False
    evidence_receipt: bool = False
    evidence_identity: bool = False


class RentBillOut(BaseModel):
    id: int
    bill_no: str
    tenant_name: str
    room_no: str
    bill_type: BillType
    amount: float
    period_start: str
    period_end: str
    due_date: str
    status: BillStatus
    due_status: DueStatus
    current_handler: Optional[str] = None
    current_handler_role: Optional[Role] = None
    version: int
    evidence_contract: bool
    evidence_payment: bool
    evidence_receipt: bool
    evidence_identity: bool
    anomaly_reason: Optional[str] = None
    node_deadline: Optional[datetime] = None
    entered_status_at: datetime
    timeout_responsible: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    attachments: list[AttachmentOut] = []
    processing_records: list[ProcessingRecordOut] = []
    audit_notes: list[AuditNoteOut] = []


class RentBillListItem(BaseModel):
    id: int
    bill_no: str
    tenant_name: str
    room_no: str
    bill_type: BillType
    amount: float
    period_start: str
    period_end: str
    due_date: str
    status: BillStatus
    due_status: DueStatus
    current_handler: Optional[str] = None
    current_handler_role: Optional[Role] = None
    version: int
    anomaly_reason: Optional[str] = None
    node_deadline: Optional[datetime] = None
    entered_status_at: datetime
    timeout_responsible: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ProcessAction(BaseModel):
    bill_id: int
    action: str
    to_status: BillStatus
    remark: Optional[str] = None
    anomaly_reason: Optional[str] = None
    version: int
    evidence_contract: Optional[bool] = None
    evidence_payment: Optional[bool] = None
    evidence_receipt: Optional[bool] = None
    evidence_identity: Optional[bool] = None


class BatchProcessRequest(BaseModel):
    actions: list[ProcessAction]


class BatchProcessResultItem(BaseModel):
    bill_id: int
    bill_no: str
    success: bool
    reason: Optional[str] = None
    new_status: Optional[BillStatus] = None
    new_version: Optional[int] = None


class BatchProcessResponse(BaseModel):
    total: int
    success_count: int
    fail_count: int
    results: list[BatchProcessResultItem]


class BillStats(BaseModel):
    total: int = 0
    pending_correction: int = 0
    processing: int = 0
    under_review: int = 0
    completed: int = 0
    rejected: int = 0
    normal: int = 0
    approaching: int = 0
    overdue: int = 0
