from datetime import datetime
from typing import Optional, List, Dict, Any, Generic, TypeVar, Literal
from pydantic import BaseModel, Field, ConfigDict
from camel_converter import to_camel


def alias_generator(s: str) -> str:
    return to_camel(s)


class BaseSchema(BaseModel):
    model_config = ConfigDict(
        alias_generator=alias_generator,
        populate_by_name=True,
        from_attributes=True,
    )


T = TypeVar("T")


class PaginatedResponse(BaseSchema, Generic[T]):
    items: List[T]
    total: int
    page: int = 1
    page_size: int = 20


class UserLogin(BaseSchema):
    username: str
    password: str


class UserResponse(BaseSchema):
    id: int
    username: str
    real_name: str
    role: str
    phone: Optional[str] = None
    department: Optional[str] = None
    created_at: Optional[datetime] = None


class Token(BaseSchema):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TokenData(BaseSchema):
    user_id: Optional[int] = None
    username: Optional[str] = None
    role: Optional[str] = None
    exp: Optional[int] = None


class EvidenceCreate(BaseSchema):
    evidence_type: Optional[str] = None
    file_name: Optional[str] = None
    file_url: Optional[str] = None
    description: Optional[str] = None


class EvidenceResponse(BaseSchema):
    id: int
    complaint_id: int
    upload_by: Optional[int] = None
    evidence_type: Optional[str] = None
    file_name: Optional[str] = None
    file_url: Optional[str] = None
    description: Optional[str] = None
    created_at: Optional[datetime] = None


class OfflineLedgerCreate(BaseSchema):
    complaint_no: str
    batch_no: Optional[str] = None
    source: Optional[str] = None
    original_content: Optional[str] = None
    has_difference: bool = False
    difference_fields: Optional[Dict[str, Any]] = None
    difference_detail: Optional[str] = None
    is_duplicate: bool = False
    duplicate_of: Optional[str] = None
    duplicate_check_fields: Optional[Dict[str, Any]] = None
    intercept_reason: Optional[str] = None
    import_status: str = "待处理"


class OfflineLedgerResponse(BaseSchema):
    id: int
    complaint_no: str
    batch_no: Optional[str] = None
    source: Optional[str] = None
    original_content: Optional[str] = None
    has_difference: bool = False
    difference_fields: Optional[Dict[str, Any]] = None
    difference_detail: Optional[str] = None
    is_duplicate: bool = False
    duplicate_of: Optional[str] = None
    duplicate_check_fields: Optional[Dict[str, Any]] = None
    intercept_reason: Optional[str] = None
    import_status: str = "待处理"
    created_at: Optional[datetime] = None
    original_parsed: Dict[str, Any] = Field(default_factory=dict)
    related_complaint_status: Optional[str] = None
    related_complaint_id: Optional[int] = None


class OperationLogCreate(BaseSchema):
    complaint_id: Optional[int] = None
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    remark: Optional[str] = None
    exception_reason: Optional[str] = None
    evidence_ref: Optional[List[Dict[str, Any]]] = None
    extra_data: Optional[Dict[str, Any]] = None


class OperationLogResponse(BaseSchema):
    id: int
    complaint_id: Optional[int] = None
    operator_id: Optional[int] = None
    operator_role: Optional[str] = None
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    remark: Optional[str] = None
    exception_reason: Optional[str] = None
    evidence_ref: Optional[List[Dict[str, Any]]] = None
    extra_data: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    operator_name: Optional[str] = None


class ImportBatchCreate(BaseSchema):
    source: str
    file_name: Optional[str] = None
    remark: Optional[str] = None
    records: List[Dict[str, Any]] = Field(default_factory=list)


class ImportBatchResponse(BaseSchema):
    id: int
    batch_no: str
    source: str
    import_count: int = 0
    success_count: int = 0
    fail_count: int = 0
    duplicate_count: int = 0
    difference_count: int = 0
    file_name: Optional[str] = None
    imported_by: Optional[int] = None
    imported_at: Optional[datetime] = None
    remark: Optional[str] = None
    extra_data: Optional[Dict[str, Any]] = None
    imported_by_name: Optional[str] = None


class ImportBatchDetailResponse(ImportBatchResponse):
    duplicate_items: List[Dict[str, Any]] = Field(default_factory=list)
    difference_items: List[Dict[str, Any]] = Field(default_factory=list)
    intercepted_items: List[Dict[str, Any]] = Field(default_factory=list)


class UpgradeComplaintCreate(BaseSchema):
    complaint_no: Optional[str] = None
    batch_id: Optional[int] = None
    source: str = "线下导入"
    channel: Optional[str] = None
    customer_name: str
    customer_phone: str
    id_card: Optional[str] = None
    address: Optional[str] = None
    complaint_type: Optional[str] = None
    complaint_content: Optional[str] = None
    complaint_level: str = "普通"
    involved_product: Optional[str] = None
    involved_amount: float = 0
    original_dept: Optional[str] = None
    original_handler: Optional[str] = None
    original_status: Optional[str] = None


class UpgradeComplaintUpdate(BaseSchema):
    channel: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    id_card: Optional[str] = None
    address: Optional[str] = None
    complaint_type: Optional[str] = None
    complaint_content: Optional[str] = None
    complaint_level: Optional[str] = None
    involved_product: Optional[str] = None
    involved_amount: Optional[float] = None
    original_dept: Optional[str] = None
    original_handler: Optional[str] = None
    original_status: Optional[str] = None


class UpgradeComplaintResponse(BaseSchema):
    id: int
    complaint_no: str
    batch_id: Optional[int] = None
    source: str
    channel: Optional[str] = None
    customer_name: str
    customer_phone: str
    id_card: Optional[str] = None
    address: Optional[str] = None
    complaint_type: Optional[str] = None
    complaint_content: Optional[str] = None
    complaint_level: str = "普通"
    involved_product: Optional[str] = None
    involved_amount: float = 0
    original_dept: Optional[str] = None
    original_handler: Optional[str] = None
    original_status: Optional[str] = None
    status: str
    sub_status: Optional[str] = None
    agent_submit_by: Optional[int] = None
    agent_submit_at: Optional[datetime] = None
    agent_evidence: Optional[List[Dict[str, Any]]] = None
    agent_remark: Optional[str] = None
    supervisor_handle_by: Optional[int] = None
    supervisor_handle_at: Optional[datetime] = None
    supervisor_result: Optional[str] = None
    supervisor_evidence: Optional[List[Dict[str, Any]]] = None
    supervisor_remark: Optional[str] = None
    exception_reason: Optional[str] = None
    assigned_dept: Optional[str] = None
    assigned_handler: Optional[str] = None
    manager_confirm_by: Optional[int] = None
    manager_confirm_at: Optional[datetime] = None
    manager_result: Optional[str] = None
    manager_evidence: Optional[List[Dict[str, Any]]] = None
    manager_remark: Optional[str] = None
    compensation_amount: float = 0
    compensation_method: Optional[str] = None
    is_duplicate: bool = False
    duplicate_of: Optional[str] = None
    has_difference: bool = False
    difference_detail: Optional[str] = None
    resubmit_count: int = 0
    last_status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    batch_no: Optional[str] = None
    evidences: List[EvidenceResponse] = Field(default_factory=list)
    operations: List[OperationLogResponse] = Field(default_factory=list)


class ComplaintListGroupedResponse(BaseSchema):
    pending_submit: List[UpgradeComplaintResponse] = Field(alias="pendingSubmit", default_factory=list)
    returned: List[UpgradeComplaintResponse] = Field(default_factory=list)
    resubmitted: List[UpgradeComplaintResponse] = Field(default_factory=list)
    pending_quality: List[UpgradeComplaintResponse] = Field(alias="pendingQuality", default_factory=list)
    pending_review: List[UpgradeComplaintResponse] = Field(alias="pendingReview", default_factory=list)
    supervisor_returned: List[UpgradeComplaintResponse] = Field(alias="supervisorReturned", default_factory=list)
    completed: List[UpgradeComplaintResponse] = Field(default_factory=list)
    all_items: List[UpgradeComplaintResponse] = Field(alias="allItems", default_factory=list)
    total: int = 0


class UpgradePayload(BaseSchema):
    evidences: List[EvidenceCreate] = Field(default_factory=list)
    remark: Optional[str] = None


class TransferPayload(BaseSchema):
    assigned_dept: Optional[str] = None
    assigned_handler: Optional[str] = None
    exception_reason: Optional[str] = None
    result: str = "转派处理"
    evidences: List[EvidenceCreate] = Field(default_factory=list)
    remark: Optional[str] = None


class ConfirmPayload(BaseSchema):
    result: str = "赔付通过"
    compensation_amount: float = 0
    compensation_method: Optional[str] = None
    evidences: List[EvidenceCreate] = Field(default_factory=list)
    remark: Optional[str] = None


class RejectPayload(BaseSchema):
    remark: Optional[str] = None
    evidences: List[EvidenceCreate] = Field(default_factory=list)


class ResubmitPayload(BaseSchema):
    remark: Optional[str] = None
    evidences: List[EvidenceCreate] = Field(default_factory=list)


class BatchActionRequest(BaseSchema):
    ids: List[int]
    payload: Optional[Dict[str, Any]] = None


class StatItem(BaseSchema):
    label: str
    value: int
    key: str


class RoleStats(BaseSchema):
    role: str
    total: int = 0
    pending: int = 0
    completed: int = 0
    returned: int = 0
    items: List[StatItem] = Field(default_factory=list)


class StatResponse(BaseSchema):
    agent: RoleStats
    supervisor: RoleStats
    manager: RoleStats
    overall: Dict[str, Any] = Field(default_factory=dict)


class BatchResultItem(BaseSchema):
    id: int
    complaint_no: Optional[str] = None
    success: bool
    reason: Optional[str] = None
    new_status: Optional[str] = None


class BatchActionResponse(BaseSchema):
    action: str
    success_count: int
    fail_count: int
    total: int
    items: List[BatchResultItem]


class SwitchRolePayload(BaseSchema):
    target_role: Literal["agent", "supervisor", "manager"]


class AvailableRoleItem(BaseSchema):
    id: int
    username: str
    real_name: str
    role: str
    available: bool = True
