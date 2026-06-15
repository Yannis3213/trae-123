from datetime import datetime
from decimal import Decimal
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, Field

from .models import Role, Status, Stage, EvidenceType, WarningStatus


class ErrorCode:
    UNAUTHORIZED = '40100'
    PERMISSION_DENIED = '40300'
    INVALID_TOKEN = '40101'
    TOKEN_EXPIRED = '40102'
    ROLE_REQUIRED = '40301'
    STATUS_CONFLICT = '40901'
    VERSION_CONFLICT = '40902'
    EVIDENCE_MISSING = '42201'
    OVERDUE_BLOCKED = '42202'
    INVALID_TRANSITION = '42203'
    NOT_YOUR_TASK = '40302'
    DUPLICATE_SUBMIT = '40903'
    STAGE_MISMATCH = '42204'
    DEADLINE_PASSED = '42205'


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = 'bearer'
    user: 'UserSchema'


class UserSchema(BaseModel):
    id: int
    username: str
    role: Role
    role_name: str
    department: str
    phone: Optional[str] = None

    class Config:
        from_attributes = True


class UserSimpleSchema(BaseModel):
    id: int
    username: str
    role_name: str


class AttachmentSchema(BaseModel):
    id: int
    evidence_type: EvidenceType
    evidence_type_name: str
    file_name: str
    file_size: int
    uploaded_by: Optional[UserSimpleSchema] = None
    uploaded_at: datetime
    description: str
    stage: Stage

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    operator: Optional[UserSimpleSchema] = None
    operator_role: Role
    operator_role_name: str
    action: str
    from_status: Optional[Status] = None
    from_status_name: Optional[str] = None
    to_status: Optional[Status] = None
    to_status_name: Optional[str] = None
    from_stage: Optional[Stage] = None
    from_stage_name: Optional[str] = None
    to_stage: Optional[Stage] = None
    to_stage_name: Optional[str] = None
    remarks: str
    correction_content: str
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    noted_by: Optional[UserSimpleSchema] = None
    role_name: str
    note_type: str
    content: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionLogSchema(BaseModel):
    id: int
    exception_type: str
    error_code: str
    message: str
    operator: Optional[UserSimpleSchema] = None
    operator_role_name: Optional[str] = None
    created_at: datetime
    resolved: bool

    class Config:
        from_attributes = True


class ContractReviewBase(BaseModel):
    contract_no: str
    contract_name: str
    party_a: str
    party_b: str
    amount: Decimal = Field(default=Decimal('0'))
    contract_type: str = '服务合同'
    deadline: Optional[datetime] = None
    remarks: Optional[str] = None


class ContractReviewCreate(ContractReviewBase):
    pass


class ContractReviewUpdate(BaseModel):
    contract_name: Optional[str] = None
    party_a: Optional[str] = None
    party_b: Optional[str] = None
    amount: Optional[Decimal] = None
    contract_type: Optional[str] = None
    deadline: Optional[datetime] = None
    remarks: Optional[str] = None


class ContractReviewSchema(BaseModel):
    id: int
    contract_no: str
    contract_name: str
    party_a: str
    party_b: str
    amount: Decimal
    contract_type: str
    status: Status
    status_name: str
    current_stage: Stage
    current_stage_name: str
    current_handler: Optional[UserSimpleSchema] = None
    assigned_to: Optional[UserSimpleSchema] = None

    review_entry_complete: bool
    correction_complete: bool
    archive_evidence_complete: bool
    has_required_evidence: bool

    deadline: Optional[datetime] = None
    stage_deadline: Optional[datetime] = None

    warning_status: WarningStatus
    warning_status_name: str
    is_overdue: bool
    is_approaching: bool

    version: int
    created_by: Optional[UserSimpleSchema] = None
    created_at: datetime
    updated_at: datetime

    attachments: List[AttachmentSchema] = []
    records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exceptions: List[ExceptionLogSchema] = []

    class Config:
        from_attributes = True


class ContractReviewListItem(BaseModel):
    id: int
    contract_no: str
    contract_name: str
    party_a: str
    party_b: str
    amount: Decimal
    contract_type: str
    status: Status
    status_name: str
    current_stage: Stage
    current_stage_name: str
    current_handler_name: Optional[str] = None
    assigned_to_name: Optional[str] = None
    has_required_evidence: bool
    deadline: Optional[datetime] = None
    warning_status: WarningStatus
    warning_status_name: str
    is_overdue: bool
    is_approaching: bool
    created_at: datetime
    version: int


class ContractReviewListResponse(BaseModel):
    items: List[ContractReviewListItem]
    total: int
    page: int
    page_size: int
    statistics: dict


class AssignRequest(BaseModel):
    contract_ids: List[int]
    assignee_id: int
    remarks: Optional[str] = None
    versions: Dict[str, int]


class ProcessRequest(BaseModel):
    action: str
    target_status: Optional[Status] = None
    target_stage: Optional[Stage] = None
    remarks: Optional[str] = None
    correction_content: Optional[str] = None
    evidence_complete: Optional[bool] = None
    assignee_id: Optional[int] = None
    version: int


class BatchProcessRequest(BaseModel):
    contract_ids: List[int]
    action: str
    target_status: Optional[Status] = None
    target_stage: Optional[Stage] = None
    remarks: Optional[str] = None
    correction_content: Optional[str] = None
    evidence_complete: Optional[bool] = None
    versions: dict


class BatchResultItem(BaseModel):
    contract_id: int
    contract_no: str
    contract_name: str
    success: bool
    error_code: Optional[str] = None
    error_message: Optional[str] = None


class BatchProcessResponse(BaseModel):
    results: List[BatchResultItem]
    success_count: int
    failed_count: int


class StatisticsResponse(BaseModel):
    total: int
    pending_assign: int
    assigned: int
    reviewed: int
    normal: int
    approaching: int
    overdue: int
    missing_evidence: int
    by_stage: dict
    by_handler: dict


class WarningQueueItem(BaseModel):
    id: int
    contract_no: str
    contract_name: str
    status_name: str
    current_stage_name: str
    deadline: datetime
    days_left: int
    warning_status: WarningStatus
    warning_status_name: str
    current_handler_name: Optional[str] = None
    responsible_person: str


class WarningQueueResponse(BaseModel):
    normal: List[WarningQueueItem]
    approaching: List[WarningQueueItem]
    overdue: List[WarningQueueItem]
    statistics: dict


class ErrorResponse(BaseModel):
    detail: str
    error_code: str
    contract_no: Optional[str] = None
    data: Optional[Any] = None


class UploadEvidenceRequest(BaseModel):
    evidence_type: EvidenceType
    file_name: str
    description: Optional[str] = None
    version: int
