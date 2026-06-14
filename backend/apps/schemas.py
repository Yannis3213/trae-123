from datetime import date, datetime
from typing import Optional
from ninja import Schema
from .models import Role, AppStatus, ExceptionType


class LoginIn(Schema):
    username: str
    password: str


class LoginOut(Schema):
    id: int
    username: str
    display_name: str
    role: str
    role_display: str
    token: str


class SwitchRoleIn(Schema):
    role: str


class ErrorOut(Schema):
    detail: str
    error_type: str = ""


class UserOut(Schema):
    id: int
    username: str
    display_name: str
    role: str
    role_display: str


class ApplicationCreateIn(Schema):
    borrower_name: str = ""
    borrower_id_no: str = ""
    loan_contract_no: str = ""
    original_loan_amount: float = 0
    original_maturity_date: Optional[date] = None
    extension_months: int = 0
    extension_reason: str = ""
    repayment_plan: str = ""
    offline_ledger_ref: str = ""
    import_batch_id: Optional[int] = None


class ApplicationUpdateIn(Schema):
    borrower_name: Optional[str] = None
    borrower_id_no: Optional[str] = None
    loan_contract_no: Optional[str] = None
    original_loan_amount: Optional[float] = None
    original_maturity_date: Optional[date] = None
    extension_months: Optional[int] = None
    extension_reason: Optional[str] = None
    repayment_plan: Optional[str] = None
    offline_ledger_ref: Optional[str] = None
    version: int


class ApplicationOut(Schema):
    id: int
    application_no: str
    borrower_name: str
    borrower_id_no: str
    loan_contract_no: str
    original_loan_amount: float
    original_maturity_date: Optional[date] = None
    extension_months: int
    extension_reason: str
    repayment_plan: str
    status: str
    status_display: str
    version: int
    current_handler_id: Optional[int] = None
    current_handler_name: str = ""
    created_by_id: Optional[int] = None
    created_by_name: str = ""
    import_batch_id: Optional[int] = None
    import_batch_no: str = ""
    offline_ledger_ref: str
    created_at: datetime
    updated_at: datetime
    attachment_count: int = 0
    evidence_count: int = 0


class ApplicationListOut(Schema):
    items: list[ApplicationOut]
    total: int
    page: int
    page_size: int


class ApplicationFilterIn(Schema):
    status: Optional[str] = None
    borrower_name: Optional[str] = None
    application_no: Optional[str] = None
    loan_contract_no: Optional[str] = None
    created_by: Optional[int] = None
    current_handler: Optional[int] = None
    page: int = 1
    page_size: int = 20


class WorkflowActionIn(Schema):
    action: str
    version: int
    remark: str = ""


class AttachmentOut(Schema):
    id: int
    file_name: str
    file_type: str
    file_size: int
    uploaded_by_name: str = ""
    uploaded_at: datetime
    is_evidence: bool
    description: str


class AttachmentCreateIn(Schema):
    file_name: str
    file_type: str = ""
    file_size: int = 0
    is_evidence: bool = False
    description: str = ""


class ProcessingRecordOut(Schema):
    id: int
    action: str
    from_status: str
    to_status: str
    operator_name: str = ""
    operator_role: str
    remark: str
    created_at: datetime


class AuditNoteOut(Schema):
    id: int
    note_type: str
    content: str
    author_name: str = ""
    created_at: datetime


class AuditNoteCreateIn(Schema):
    note_type: str = "info"
    content: str


class ExceptionReasonOut(Schema):
    id: int
    exception_type: str
    exception_type_display: str
    detail: str
    is_resolved: bool
    resolved_by_name: str = ""
    resolved_at: Optional[datetime] = None
    created_at: datetime


class ExceptionReasonCreateIn(Schema):
    exception_type: str
    detail: str = ""


class BatchProcessIn(Schema):
    application_ids: list[int]
    action: str
    remark: str = ""


class BatchResultOut(Schema):
    id: int
    batch_no: str
    application_no: str
    success: bool
    error_type: str
    error_detail: str
    created_at: datetime


class BatchResultListOut(Schema):
    items: list[BatchResultOut]
    total: int


class ImportBatchOut(Schema):
    id: int
    batch_no: str
    source: str
    total_count: int
    success_count: int
    fail_count: int
    imported_at: datetime
    operator_name: str = ""


class StatsOut(Schema):
    total: int
    pending_correction: int
    under_review: int
    completed: int
    by_role: dict


class ImportBatchCreateIn(Schema):
    batch_no: str
    source: str = "offline_ledger"
    applications: list[ApplicationCreateIn]


class RepaymentCalcIn(Schema):
    original_loan_amount: float
    original_maturity_date: date
    extension_months: int
    annual_rate: float = 0.0


class RepaymentCalcOut(Schema):
    original_principal: float
    extended_maturity_date: date
    extension_months: int
    estimated_interest: float
    total_repayment: float
