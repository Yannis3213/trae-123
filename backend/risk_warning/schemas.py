from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class AttachmentSchema(BaseModel):
    id: int
    file_name: str
    file_type: str
    file_size: int
    uploaded_by_role: str
    uploaded_by_name: str
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    action: str
    operator_role: str
    operator_name: str
    comment: str
    from_status: str
    to_status: str
    from_queue: str
    to_queue: str
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    note: str
    author_role: str
    author_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    reason_type: str
    description: str
    resolved: bool
    resolved_at: Optional[datetime] = None
    created_by_role: str
    created_by_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class RiskWarningSchema(BaseModel):
    id: int
    warning_no: str
    batch_no: str
    source: str
    source_display: str
    customer_name: str
    warning_type: str
    warning_level: str
    status: str
    status_display: str
    current_queue: str
    current_queue_display: str
    evidence: str
    exception_reason: str
    is_overdue: bool
    has_material_missing: bool
    has_status_conflict: bool
    is_returned: bool
    deadline: Optional[datetime] = None
    created_by_role: str
    created_by_name: str
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    closed_by: str

    class Config:
        from_attributes = True


class RiskWarningDetailSchema(RiskWarningSchema):
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []


class RiskWarningCreateSchema(BaseModel):
    customer_name: str
    warning_type: str
    warning_level: str = 'medium'
    evidence: str = ''
    batch_no: str = ''
    source: str = 'manual'


class RiskWarningUpdateSchema(BaseModel):
    customer_name: Optional[str] = None
    warning_type: Optional[str] = None
    warning_level: Optional[str] = None
    evidence: Optional[str] = None
    exception_reason: Optional[str] = None


class DispatchSchema(BaseModel):
    queue: str
    comment: str = ''


class ProcessSchema(BaseModel):
    action: str
    comment: str = ''
    target_queue: Optional[str] = None
    target_status: Optional[str] = None
    resolved_exception_ids: List[int] = []


class ReturnSchema(BaseModel):
    reason: str
    comment: str = ''


class AuditNoteCreateSchema(BaseModel):
    note: str


class ExceptionReasonCreateSchema(BaseModel):
    reason_type: str
    description: str


class RoleInfoSchema(BaseModel):
    role: str
    role_name: str
    name: str


class StatusCountSchema(BaseModel):
    pending_dispatch: int
    processing: int
    closed: int


class QueueCountSchema(BaseModel):
    customer_ops: int
    risk_control: int
    funds_manager: int


class BatchImportRecordSchema(BaseModel):
    id: int
    batch_no: str
    source: str
    source_display: str
    total_count: int
    success_count: int
    failed_count: int
    duplicate_count: int
    variance_count: int
    imported_by_role: str
    imported_by_name: str
    imported_at: datetime
    original_file_name: str
    status: str

    class Config:
        from_attributes = True


class BatchDetailSchema(BaseModel):
    id: int
    batch_import_id: int
    line_no: int
    row_data: dict
    status: str
    status_display: str
    risk_warning_id: Optional[int] = None
    risk_warning_no: Optional[str] = None
    error_message: str
    processed_by_role: str
    processed_by_name: str
    processed_at: Optional[datetime] = None
    has_variance: bool
    has_duplicate: bool
    created_at: datetime

    class Config:
        from_attributes = True


class BatchDetailWithRelatedSchema(BatchDetailSchema):
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []


class VarianceRecordSchema(BaseModel):
    id: int
    batch_import_id: int
    batch_detail_id: int
    variance_type: str
    variance_type_display: str
    field_name: str
    old_value: str
    new_value: str
    description: str
    risk_warning_id: int
    risk_warning_no: str
    resolved: bool
    resolution: str
    resolution_display: str
    resolved_by_role: str
    resolved_by_name: str
    resolved_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class VarianceRecordWithRelatedSchema(VarianceRecordSchema):
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []


class DuplicateRecordSchema(BaseModel):
    id: int
    batch_import_id: int
    batch_detail_id: int
    duplicate_rule: str
    duplicate_rule_display: str
    duplicate_field: str
    existing_risk_warning_id: int
    existing_risk_warning_no: str
    existing_customer_name: str
    incoming_customer_name: str
    incoming_warning_type: str
    incoming_evidence: str
    disposition: str
    disposition_display: str
    disposed_by_role: str
    disposed_by_name: str
    disposed_at: Optional[datetime] = None
    new_risk_warning_id: Optional[int] = None
    new_risk_warning_no: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class DuplicateRecordWithRelatedSchema(DuplicateRecordSchema):
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []


class BatchImportDetailSchema(BatchImportRecordSchema):
    details: List[BatchDetailSchema] = []
    variances: List[VarianceRecordSchema] = []
    duplicates: List[DuplicateRecordSchema] = []


class DispositionSchema(BaseModel):
    action: str
    comment: str = ''


class BatchLedgerStatsSchema(BaseModel):
    total_batches: int
    total_records: int
    success_count: int
    failed_count: int
    duplicate_count: int
    variance_count: int
    pending_disposition_count: int
