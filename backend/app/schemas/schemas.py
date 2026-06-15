from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    role: str
    name: str
    created_at: datetime

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    username: str


class LoginResponse(BaseModel):
    code: int
    message: str
    data: Optional[UserSchema] = None


class ApiResponse(BaseModel):
    code: int
    message: str
    data: Optional[dict] = None


class AttachmentInput(BaseModel):
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = 0


class BatchOperationSchema(BaseModel):
    id: int
    batch_no: str
    action: str
    operator: str
    operator_role: str
    total_count: int
    success_count: int
    failed_count: int
    remark: Optional[str] = None
    file_summary: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentSchema(BaseModel):
    id: int
    case_id: int
    batch_id: Optional[int] = None
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    uploaded_by: str
    uploaded_at: datetime
    evidence_type: str
    batch: Optional[BatchOperationSchema] = None

    class Config:
        from_attributes = True


class ProcessRecordSchema(BaseModel):
    id: int
    case_id: int
    operator: str
    operator_role: str
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    remark: Optional[str] = None
    created_at: datetime
    version: Optional[int] = None

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    case_id: int
    operator: str
    note: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    case_id: int
    type: str
    reason: str
    operator: str
    created_at: datetime

    class Config:
        from_attributes = True


class ClaimCaseSchema(BaseModel):
    id: int
    case_no: str
    title: str
    customer_name: str
    insurance_type: str
    claim_amount: float
    priority: str
    deadline: Optional[datetime] = None
    status: str
    current_handler: Optional[str] = None
    registrar: str
    auditor: Optional[str] = None
    reviewer: Optional[str] = None
    version: int
    report_time: Optional[datetime] = None
    report_content: Optional[str] = None
    supplement_notes: Optional[str] = None
    payout_amount: Optional[float] = None
    payout_time: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    attachments: List[AttachmentSchema] = []
    process_records: List[ProcessRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []

    class Config:
        from_attributes = True


class ClaimCaseCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    customer_name: str = Field(..., min_length=1, max_length=100)
    insurance_type: str = Field(..., min_length=1, max_length=50)
    claim_amount: float = Field(..., gt=0)
    priority: str = "medium"
    deadline: Optional[datetime] = None
    report_content: Optional[str] = None
    report_attachments: Optional[List[AttachmentInput]] = None


class ClaimCaseSupplement(BaseModel):
    supplement_notes: Optional[str] = None
    supplement_attachments: Optional[List[AttachmentInput]] = None
    version: int


class ClaimCaseAudit(BaseModel):
    action: str
    version: int
    remark: Optional[str] = None
    payout_amount: Optional[float] = None
    payout_attachments: Optional[List[AttachmentInput]] = None


class ClaimCaseReview(BaseModel):
    action: str
    version: int
    remark: Optional[str] = None
    payout_amount: Optional[float] = None


class BatchProcessRequest(BaseModel):
    case_ids: List[int]
    action: str
    remark: Optional[str] = None
    payout_amount: Optional[float] = None
    payout_attachments: Optional[List[AttachmentInput]] = None


class BatchResultItem(BaseModel):
    id: int
    case_no: str
    success: bool
    message: str


class AuditNoteCreate(BaseModel):
    note: str = Field(..., min_length=1)


class ClaimStats(BaseModel):
    total: int
    pending_supplement: int
    under_review: int
    completed: int
    returned: int
    high_priority: int
