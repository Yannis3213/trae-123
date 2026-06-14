from datetime import date, datetime, timedelta
from typing import Optional, Any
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


class CheckErrorItem(Schema):
    check_key: str = ""
    detail: str = ""
    field: str = ""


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
    offline_ledger_snapshot: dict = {}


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
    deadline_correction: Optional[datetime] = None
    deadline_review: Optional[datetime] = None
    deadline_approval: Optional[datetime] = None
    is_overdue: bool = False
    overdue_days: int = 0
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    attachment_count: int = 0
    evidence_count: int = 0
    unresolved_exceptions: int = 0
    has_conflict: bool = False
    duty_queue_type: str = ""
    available_actions: list = []


class ApplicationListOut(Schema):
    items: list[ApplicationOut]
    total: int
    page: int
    page_size: int
    queue_summary: dict = {}


class QueueSummary(Schema):
    my_todo: int = 0
    my_done: int = 0
    role_todo: int = 0
    overdue: int = 0


class ApplicationFilterIn(Schema):
    status: Optional[str] = None
    borrower_name: Optional[str] = None
    application_no: Optional[str] = None
    loan_contract_no: Optional[str] = None
    created_by: Optional[int] = None
    current_handler: Optional[int] = None
    queue: Optional[str] = None
    page: int = 1
    page_size: int = 20


class WorkflowActionIn(Schema):
    action: str
    version: int
    status: str = ""
    remark: str = ""


class BatchCheckAppSnapshot(Schema):
    application_id: int
    version: int = 0
    status: str = ""


class BatchProcessAppSnapshot(Schema):
    application_id: int
    version: int = 0
    status: str = ""


class CheckResultOut(Schema):
    handler: bool = True
    handler_detail: str = ""
    status: bool = True
    status_detail: str = ""
    version: bool = True
    version_detail: str = ""
    evidence: bool = True
    evidence_detail: str = ""
    time_limit: bool = True
    time_limit_detail: str = ""
    ledger: bool = True
    ledger_detail: str = ""
    submitted_version: int = 0
    submitted_status: str = ""
    actual_version: int = 0
    actual_status: str = ""


class WorkflowErrorOut(Schema):
    detail: str
    error_type: str = ""
    check: CheckResultOut = None
    material_errors: list[CheckErrorItem] = []
    permission_errors: list[CheckErrorItem] = []
    time_limit_errors: list[CheckErrorItem] = []
    status_errors: list[CheckErrorItem] = []


class WorkflowResultOut(Schema):
    application: ApplicationOut
    check_result: CheckResultOut


class AttachmentOut(Schema):
    id: int
    file_name: str
    file_type: str
    file_size: int
    uploaded_by_name: str = ""
    uploaded_at: datetime
    is_evidence: bool
    evidence_type: str = ""
    description: str
    content_hash: str = ""


class AttachmentCreateIn(Schema):
    file_name: str
    file_type: str = ""
    file_size: int = 0
    is_evidence: bool = False
    evidence_type: str = ""
    description: str = ""
    content_hash: str = ""


class ProcessingRecordOut(Schema):
    id: int
    action: str
    from_status: str
    to_status: str
    operator_name: str = ""
    operator_role: str
    previous_handler_name: str = ""
    next_handler_name: str = ""
    version_before: int = 0
    version_after: int = 0
    submitted_version: int = 0
    submitted_status: str = ""
    actual_version: int = 0
    actual_status: str = ""
    conflict_reason: dict = {}
    retry_of_id: Optional[int] = None
    remark: str
    diff_snapshot: dict = {}
    check_items_passed: dict = {}
    check_items_failed: dict = {}
    created_at: datetime


class AuditNoteOut(Schema):
    id: int
    note_type: str
    action: str = ""
    content: str
    author_name: str = ""
    version_tag: int = 0
    submitted_version: int = 0
    submitted_status: str = ""
    actual_version: int = 0
    actual_status: str = ""
    conflict_reason: dict = {}
    retry_of_id: Optional[int] = None
    created_at: datetime


class AuditNoteCreateIn(Schema):
    note_type: str = "info"
    content: str


class ExceptionReasonOut(Schema):
    id: int
    exception_type: str
    exception_type_display: str
    detail: str
    field_name: str = ""
    check_value: dict = {}
    is_resolved: bool
    resolved_by_name: str = ""
    resolved_at: Optional[datetime] = None
    created_at: datetime


class ExceptionReasonCreateIn(Schema):
    exception_type: str
    detail: str = ""
    field_name: str = ""


class BatchProcessIn(Schema):
    application_ids: list[int]
    action: str
    remark: str = ""
    application_snapshots: list[BatchProcessAppSnapshot] = []


class BatchCheckIn(Schema):
    application_ids: list[int]
    action: str
    application_snapshots: list[BatchCheckAppSnapshot] = []


class BatchCheckItemOut(Schema):
    application_id: int
    application_no: str = ""
    borrower_name: str = ""
    can_process: bool = False
    handler: bool = True
    status: bool = True
    version: bool = True
    evidence: bool = True
    time_limit: bool = True
    ledger: bool = True
    material_errors: list = []
    permission_errors: list = []
    time_limit_errors: list = []
    status_errors: list = []
    submitted_version: int = 0
    submitted_status: str = ""
    actual_version: int = 0
    actual_status: str = ""


class BatchCheckOut(Schema):
    items: list[BatchCheckItemOut]
    total: int = 0
    can_process_count: int = 0
    cannot_process_count: int = 0


class BatchResultOut(Schema):
    id: int
    batch_no: str
    application_no: str
    action: str = ""
    success: bool
    error_type: str
    error_detail: str
    material_errors: list = []
    permission_errors: list = []
    time_limit_errors: list = []
    status_errors: list = []
    conflict_reason: dict = {}
    version_before: int = 0
    version_after: int = 0
    submitted_version: int = 0
    submitted_status: str = ""
    actual_version: int = 0
    actual_status: str = ""
    created_at: datetime
    retry_of_id: Optional[int] = None
    processing_record_id: Optional[int] = None
    operator_name: str = ""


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


class ConflictOut(Schema):
    id: int
    application_id: Optional[int] = None
    application_no: str = ""
    conflict_type: str
    conflict_type_display: str
    offline_ledger_ref: str
    import_batch_no: str
    diff_fields: list = []
    resolved: bool
    created_at: datetime


class LedgerDiffOut(Schema):
    id: int
    application_id: Optional[int] = None
    application_no: str = ""
    offline_ledger_ref: str
    field_name: str
    offline_value: str
    online_value: str
    severity: str
    resolved: bool
    created_at: datetime
