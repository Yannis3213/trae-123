from datetime import datetime, date
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    name: str
    role_label: str

    class Config:
        from_attributes = True


class WorkOrderDiffResponse(BaseModel):
    id: int
    field_name: str
    field_label: Optional[str]
    online_value: Optional[str]
    imported_value: Optional[str]
    resolved: bool = False
    resolved_by: Optional[int] = None
    resolved_by_name: Optional[str] = None
    resolution: str = "pending"
    resolution_note: Optional[str] = None

    class Config:
        from_attributes = True


class RepairReportResponse(BaseModel):
    id: Optional[int] = None
    work_order_id: Optional[int] = None
    reporter_id: Optional[int] = None
    report_time: Optional[datetime] = None
    facility_type: Optional[str] = None
    facility_name: Optional[str] = None
    fault_description: Optional[str] = None
    photos: Optional[List[str]] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    exception_note: Optional[str] = None

    class Config:
        from_attributes = True


class MasterAcceptanceResponse(BaseModel):
    id: Optional[int] = None
    work_order_id: Optional[int] = None
    master_id: Optional[int] = None
    master_name: Optional[str] = None
    accept_time: Optional[datetime] = None
    arrival_time: Optional[datetime] = None
    diagnosis: Optional[str] = None
    repair_plan: Optional[str] = None
    photos_before: Optional[List[str]] = None
    parts_used: Optional[List[Dict[str, Any]]] = None
    is_complete: Optional[bool] = None
    completion_note: Optional[str] = None
    exception_note: Optional[str] = None

    class Config:
        from_attributes = True


class AcceptanceRevisitResponse(BaseModel):
    id: Optional[int] = None
    work_order_id: Optional[int] = None
    inspector_id: Optional[int] = None
    revisit_time: Optional[datetime] = None
    result: Optional[str] = None
    photos_after: Optional[List[str]] = None
    tenant_signature: Optional[str] = None
    revisit_note: Optional[str] = None
    feedback_score: Optional[int] = None
    exception_note: Optional[str] = None

    class Config:
        from_attributes = True


class AuditTrailResponse(BaseModel):
    id: int
    work_order_id: int
    user_id: Optional[int] = None
    user_name: Optional[str] = None
    action: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class WorkOrderListItem(BaseModel):
    id: int
    order_no: str
    apartment_no: str
    facility_type: str
    facility_name: str
    description: str
    priority: str
    priority_label: str
    status: str
    status_label: str
    deadline: Optional[datetime] = None
    created_at: datetime
    current_queue: str
    queue_label: str
    queue_owner: Optional[str] = None
    source_type: str
    source_label: str = "线上录入"
    has_diff: bool
    coordinator_id: Optional[int] = None
    coordinator_name: Optional[str] = None
    reporter_id: Optional[int] = None
    reporter_name: Optional[str] = None
    manager_id: Optional[int] = None
    manager_name: Optional[str] = None
    responsible_id: Optional[int] = None
    responsible_name: Optional[str] = None
    responsible_role: Optional[str] = None
    report_incomplete: bool = False
    acceptance_incomplete: bool = False
    revisit_incomplete: bool = False


class AllowedActions(BaseModel):
    can_dispatch: bool = False
    can_submit_to_manager: bool = False
    can_close: bool = False
    can_revert: bool = False
    can_edit_report: bool = False
    can_edit_acceptance: bool = False
    can_edit_revisit: bool = False
    can_resolve_diff: bool = False


class WorkOrderDetailResponse(BaseModel):
    id: int
    order_no: str
    apartment_no: str
    facility_type: str
    facility_name: str
    description: str
    priority: str
    priority_label: str
    status: str
    status_label: str
    deadline: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    current_queue: str
    queue_label: str
    queue_owner: Optional[str] = None
    source_type: str
    source_label: str = "线上录入"
    has_diff: bool
    reporter_id: Optional[int] = None
    reporter_name: Optional[str] = None
    coordinator_id: Optional[int] = None
    coordinator_name: Optional[str] = None
    manager_id: Optional[int] = None
    manager_name: Optional[str] = None
    responsible_id: Optional[int] = None
    responsible_name: Optional[str] = None
    responsible_role: Optional[str] = None
    import_batch_no: Optional[str] = None
    imported_by_name: Optional[str] = None
    repair_report: Optional[RepairReportResponse] = None
    master_acceptance: Optional[MasterAcceptanceResponse] = None
    acceptance_revisit: Optional[AcceptanceRevisitResponse] = None
    audit_trails: List[AuditTrailResponse] = []
    diffs: List[WorkOrderDiffResponse] = []
    allowed_actions: Optional[AllowedActions] = None
    report_incomplete: bool = False
    acceptance_incomplete: bool = False
    revisit_incomplete: bool = False


class UpdateRepairReportRequest(BaseModel):
    facility_type: Optional[str] = None
    facility_name: Optional[str] = None
    fault_description: Optional[str] = None
    photos: Optional[List[str]] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    exception_note: Optional[str] = None


class UpdateMasterAcceptanceRequest(BaseModel):
    master_name: Optional[str] = None
    accept_time: Optional[datetime] = None
    arrival_time: Optional[datetime] = None
    diagnosis: Optional[str] = None
    repair_plan: Optional[str] = None
    photos_before: Optional[List[str]] = None
    parts_used: Optional[List[Dict[str, Any]]] = None
    is_complete: Optional[bool] = None
    completion_note: Optional[str] = None
    exception_note: Optional[str] = None


class UpdateAcceptanceRevisitRequest(BaseModel):
    revisit_time: Optional[datetime] = None
    result: Optional[str] = None
    photos_after: Optional[List[str]] = None
    tenant_signature: Optional[str] = None
    revisit_note: Optional[str] = None
    feedback_score: Optional[int] = None
    exception_note: Optional[str] = None


class WorkOrderTransitionRequest(BaseModel):
    target_status: str
    remark: Optional[str] = None


class ResolveDiffRequest(BaseModel):
    resolution: str  # keep_online, use_imported
    resolution_note: Optional[str] = None


class BatchImportResult(BaseModel):
    batch_no: str
    filename: str
    total_count: int
    success_count: int
    fail_count: int
    errors: List[str] = []
    imported_at: datetime
    imported_by: Optional[int] = None
    imported_by_name: Optional[str] = None


class StatsResponse(BaseModel):
    total: int = 0
    pending_dispatch: int = 0
    in_progress: int = 0
    closed: int = 0
    by_priority: Dict[str, int] = {}
    by_queue: Dict[str, int] = {}
    incomplete_acceptance: int = 0
    incomplete_revisit: int = 0
    incomplete_report: int = 0
    has_diff: int = 0
    by_status_label: Dict[str, int] = {}
    by_priority_label: Dict[str, int] = {}
    by_queue_label: Dict[str, int] = {}
