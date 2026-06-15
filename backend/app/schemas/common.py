from datetime import datetime, timezone
from typing import Generic, TypeVar, Optional, List, Any
from pydantic import BaseModel, Field, field_validator


T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    code: int = Field(default=200)
    message: str = Field(default="ok")
    data: T = None
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class PaginationParams(BaseModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class FilterParams(BaseModel):
    status: Optional[str] = None
    energy_type: Optional[str] = None
    park_name: Optional[str] = None
    enterprise_name: Optional[str] = None
    billing_period: Optional[str] = None
    current_module: Optional[str] = None
    bill_no: Optional[str] = None
    batch_no: Optional[str] = None
    is_overdue: Optional[bool] = None
    has_conflict: Optional[bool] = None
    current_handler: Optional[str] = None
    keyword: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None


class AttachmentResponse(BaseModel):
    id: int
    bill_id: int
    file_name: str
    file_path: str
    file_size: Optional[int] = None
    file_type: Optional[str] = None
    evidence_type: Optional[str] = None
    uploader: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordResponse(BaseModel):
    id: int
    bill_id: int
    operation_type: str
    operation_type_name: Optional[str] = None
    operator: str
    operator_role: Optional[str] = None
    operator_role_name: Optional[str] = None
    previous_status: Optional[str] = None
    previous_status_name: Optional[str] = None
    current_status: str
    current_status_name: Optional[str] = None
    processing_opinion: Optional[str] = None
    audit_remark: Optional[str] = None
    exception_reason: Optional[str] = None
    deadline: Optional[datetime] = None
    responsible_person: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogResponse(BaseModel):
    id: int
    bill_id: Optional[int] = None
    batch_no: Optional[str] = None
    operation_type: str
    operation_type_name: Optional[str] = None
    operator: str
    operator_role: Optional[str] = None
    operator_role_name: Optional[str] = None
    previous_status: Optional[str] = None
    previous_status_name: Optional[str] = None
    current_status: Optional[str] = None
    current_status_name: Optional[str] = None
    previous_handler: Optional[str] = None
    current_handler: Optional[str] = None
    bill_version: Optional[int] = None
    change_content: Optional[str] = None
    failure_reason: Optional[str] = None
    audit_remark: Optional[str] = None
    ip_address: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ImportBatchResponse(BaseModel):
    id: int
    batch_no: str
    import_source: Optional[str] = None
    file_name: Optional[str] = None
    total_count: int
    success_count: int
    failed_count: int
    conflict_count: int
    import_time: datetime
    importer: Optional[str] = None
    error_details: Optional[str] = None
    conflict_details: Optional[str] = None
    data_time: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class OfflineLedgerResponse(BaseModel):
    id: int
    ledger_no: str
    batch_no: Optional[str] = None
    bill_no: Optional[str] = None
    park_name: Optional[str] = None
    enterprise_name: Optional[str] = None
    energy_type: Optional[str] = None
    energy_type_name: Optional[str] = None
    billing_period: Optional[str] = None
    last_reading: Optional[float] = None
    current_reading: Optional[float] = None
    consumption: Optional[float] = None
    total_amount: Optional[float] = None
    source_type: Optional[str] = None
    source_note: Optional[str] = None
    has_diff: bool
    diff_field: Optional[str] = None
    diff_value: Optional[str] = None
    imported_at: datetime
    data_time: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuditLogListResponse(BaseModel):
    items: List[AuditLogResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class ProcessingRecordListResponse(BaseModel):
    items: List[ProcessingRecordResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class ExportResponse(BaseModel):
    filename: str
    download_url: str
    total_count: int
    data_time: datetime
    filters: Optional[str] = None
    exporter: Optional[str] = None


class QueueStatistics(BaseModel):
    total: int
    pending_assign: int
    transferred: int
    visited: int
    overdue: int
    conflict: int
    my_todo: int = 0
    my_processing: int = 0
    reviewed: int = 0
    approved: int = 0
    materials_missing: int = 0


class QueueTabItem(BaseModel):
    tab_key: str
    tab_label: str
    count: int


class QueueResponse(BaseModel):
    items: List[Any]
    total: int
    page: int
    page_size: int
    total_pages: int
    active_tab: str
    tabs: List[QueueTabItem]
    statistics: QueueStatistics
