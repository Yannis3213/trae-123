from datetime import datetime, date
from typing import Optional, List, Dict, Any, Union
from pydantic import BaseModel, Field, ConfigDict, field_validator
from pydantic.alias_generators import to_camel


class BaseSchema(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True
    )


class LoginRequest(BaseSchema):
    username: str = Field(..., description="用户名")
    password: str = Field(..., description="密码")


class UserInfo(BaseSchema):
    id: int
    username: str
    real_name: str
    role: str
    role_name: str
    department: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None


class TokenResponse(BaseSchema):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserInfo


class VisitorAppointmentCreate(BaseSchema):
    visitor_name: str
    visitor_phone: Optional[str] = None
    visitor_id_card: Optional[str] = None
    visitor_company: Optional[str] = None
    visitor_count: int = Field(default=1, ge=1)
    host_department: str
    host_name: str
    host_phone: Optional[str] = None
    visit_date: date
    visit_start_time: str = Field(..., description="访问开始时间 HH:MM")
    visit_end_time: str = Field(..., description="访问结束时间 HH:MM")
    visit_reason: str
    expected_arrival_time: Optional[str] = None
    visit_area: Optional[str] = None
    remark: Optional[str] = None
    batch_no: Optional[str] = None
    import_source: Optional[str] = None
    batch_diff: Optional[str] = None


class VisitorAppointmentUpdate(BaseSchema):
    visitor_name: Optional[str] = None
    visitor_phone: Optional[str] = None
    visitor_id_card: Optional[str] = None
    visitor_company: Optional[str] = None
    visitor_count: Optional[int] = Field(default=None, ge=1)
    host_department: Optional[str] = None
    host_name: Optional[str] = None
    host_phone: Optional[str] = None
    visit_date: Optional[date] = None
    visit_start_time: Optional[str] = None
    visit_end_time: Optional[str] = None
    visit_reason: Optional[str] = None
    expected_arrival_time: Optional[str] = None
    visit_area: Optional[str] = None
    remark: Optional[str] = None
    version: Optional[int] = None


class StateTransitionRequest(BaseSchema):
    target_status: str
    operation: Optional[str] = None
    version: Optional[int] = None
    remark: Optional[str] = None
    evidence_types: Optional[List[str]] = None
    evidence: Optional[Dict[str, Any]] = None


class BatchProcessRequest(BaseSchema):
    appointment_ids: List[int]
    target_status: str
    operation: Optional[str] = None
    remark: Optional[str] = None
    evidence_types: Optional[List[str]] = None
    evidence: Optional[Dict[str, Any]] = None


class BatchItemResult(BaseSchema):
    appointment_id: int
    appointment_no: Optional[str] = None
    success: bool
    message: str
    exception_type: Optional[str] = None
    detail: Optional[Dict[str, Any]] = None


class BatchProcessResponse(BaseSchema):
    success: bool
    total_count: int
    success_count: int
    failed_count: int
    results: List[BatchItemResult]


class BatchImportResponse(BaseSchema):
    success: bool
    batch_no: Optional[str] = None
    file_name: Optional[str] = None
    total_count: int = 0
    success_count: int = 0
    failed_count: int = 0
    message: Optional[str] = None
    results: Optional[List[BatchItemResult]] = None


class AuditRemarkRequest(BaseSchema):
    remark: str
    status_label: str


class StatisticsResponse(BaseSchema):
    total: int = 0
    draft: int = 0
    pending_review: int = 0
    under_review: int = 0
    pending_final_review: int = 0
    approved: int = 0
    rejected: int = 0
    returned_for_correction: int = 0
    departure_archived: int = 0
    overdue: int = 0
    is_overdue: int = 0


class AttachmentSchema(BaseSchema):
    id: Optional[int] = None
    file_name: str
    file_path: str
    file_type: str
    file_size: Optional[int] = None
    evidence_type: str
    uploader_id: Optional[int] = None
    uploader_name: Optional[str] = None
    created_at: Optional[datetime] = None


class ProcessingRecordSchema(BaseSchema):
    id: Optional[int] = None
    operation: str
    from_status: Optional[str] = None
    to_status: str
    handler_id: Optional[int] = None
    handler_name: str
    handler_role: str
    remark: Optional[str] = None
    created_at: Optional[datetime] = None
    evidence: Optional[Dict[str, Any]] = None
    visible_to: Optional[List[str]] = None


class AuditRemarkSchema(BaseSchema):
    id: Optional[int] = None
    remark: str
    status_label: str
    operator_id: Optional[int] = None
    operator_name: str
    operator_role: str
    created_at: Optional[datetime] = None


class ExceptionReasonSchema(BaseSchema):
    id: Optional[int] = None
    exception_type: str
    reason: str
    correction_advice: Optional[str] = None
    reporter_id: Optional[int] = None
    reporter_name: Optional[str] = None
    reporter_role: Optional[str] = None
    created_at: Optional[datetime] = None


class VisitorAppointmentDetail(BaseSchema):
    id: int
    appointment_no: str
    status: str
    status_name: str
    version: int
    current_handler_role: Optional[str] = None
    deadline: Optional[datetime] = None
    overdue: bool = False
    created_at: datetime
    updated_at: datetime
    visitor_name: str
    visitor_phone: Optional[str] = None
    visitor_id_card: Optional[str] = None
    visitor_company: Optional[str] = None
    visitor_count: int = 1
    host_department: str
    host_name: str
    host_phone: Optional[str] = None
    visit_date: date
    visit_reason: str
    expected_arrival_time: Optional[str] = None
    visit_area: Optional[str] = None
    remark: Optional[str] = None
    batch_no: Optional[str] = None
    import_source: Optional[str] = None
    batch_diff: Optional[str] = None
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_remarks: List[AuditRemarkSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []
    reception_confirm_status: Optional[str] = None
    departure_archive_status: Optional[str] = None


class VisitorLedgerSchema(BaseSchema):
    id: Optional[int] = None
    appointment_id: int
    appointment_no: str
    final_status: str
    processing_result: Optional[str] = None
    visitor_name: str
    visitor_phone: Optional[str] = None
    visitor_id_card: Optional[str] = None
    visitor_company: Optional[str] = None
    visitor_count: int = 1
    host_department: str
    host_name: str
    visit_date: date
    visit_reason: str
    batch_no: Optional[str] = None
    import_source: Optional[str] = None
    batch_diff: Optional[str] = None
    reception_confirm_status: Optional[str] = None
    departure_archive_status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class PaginatedResponse(BaseSchema):
    items: List[Any]
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 0
