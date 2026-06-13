from datetime import datetime
from typing import List, Optional, Any, Dict
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    name: str
    role: str

    class Config:
        from_attributes = True


class LoginSchema(BaseModel):
    username: str


class AttachmentSchema(BaseModel):
    id: int
    deviation_order_id: int
    file_name: str
    file_type: Optional[str] = None
    category: str
    upload_by: str
    upload_at: datetime
    file_size: int

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    deviation_order_id: int
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    operator: str
    operator_role: str
    remark: Optional[str] = None
    version_before: Optional[int] = None
    version_after: Optional[int] = None
    original_handler: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    deviation_order_id: int
    note_type: str
    content: str
    operator: str
    operator_role: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    code: str
    name: str
    description: Optional[str] = None
    category: str

    class Config:
        from_attributes = True


class DeviationOrderBase(BaseModel):
    customer_name: str
    electricity_account: str
    deviation_amount: float
    deviation_rate: float
    warning_level: str
    warning_date: datetime
    import_batch_no: Optional[str] = None
    import_source: Optional[str] = None
    ledger_ref: Optional[str] = None
    difference_detail: Optional[str] = None


class DeviationOrderCreate(DeviationOrderBase):
    pass


class DeviationOrderUpdate(BaseModel):
    warning_material_complete: Optional[bool] = None
    review_deadline: Optional[datetime] = None
    review_completed: Optional[bool] = None
    review_note: Optional[str] = None
    compensation_evidence_complete: Optional[bool] = None
    compensation_amount: Optional[float] = None
    compensation_note: Optional[str] = None
    exception_reason: Optional[str] = None
    exception_type: Optional[str] = None
    version: int


class DeviationOrderSchema(DeviationOrderBase):
    id: int
    order_no: str
    status: str
    current_handler: Optional[str] = None
    current_handler_role: Optional[str] = None
    version: int
    warning_material_complete: bool
    review_deadline: Optional[datetime] = None
    review_completed: bool
    review_note: Optional[str] = None
    compensation_evidence_complete: bool
    compensation_amount: Optional[float] = None
    compensation_note: Optional[str] = None
    exception_reason: Optional[str] = None
    exception_type: Optional[str] = None
    created_by: str
    created_by_role: str
    created_at: datetime
    updated_at: datetime
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []

    class Config:
        from_attributes = True


class ExceptionCleanupSummary(BaseModel):
    had_exception: bool
    old_exception_type: Optional[str] = None
    old_exception_reason: Optional[str] = None
    cleared: bool = False
    new_exception_reason: Optional[str] = None


class OperationResultSchema(BaseModel):
    order: DeviationOrderSchema
    operation: str
    handler: Optional[str] = None
    handler_role: Optional[str] = None
    version: int
    exception_cleanup: Optional[ExceptionCleanupSummary] = None


class DeviationOrderListSchema(BaseModel):
    id: int
    order_no: str
    status: str
    current_handler: Optional[str] = None
    current_handler_role: Optional[str] = None
    customer_name: str
    electricity_account: str
    deviation_amount: float
    deviation_rate: float
    warning_level: str
    warning_date: datetime
    version: int
    exception_type: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    items: List[DeviationOrderListSchema]


class AssignSchema(BaseModel):
    handler_username: str
    version: int
    remark: Optional[str] = None


class ProcessSchema(BaseModel):
    action: str
    version: int
    remark: Optional[str] = None
    warning_material_complete: Optional[bool] = None
    review_completed: Optional[bool] = None
    review_note: Optional[str] = None
    compensation_evidence_complete: Optional[bool] = None
    compensation_amount: Optional[float] = None
    compensation_note: Optional[str] = None
    exception_reason: Optional[str] = None
    exception_type: Optional[str] = None


class BatchProcessSchema(BaseModel):
    order_ids: List[int]
    action: str
    remark: Optional[str] = None
    warning_material_complete: Optional[bool] = None
    review_completed: Optional[bool] = None
    review_note: Optional[str] = None
    compensation_evidence_complete: Optional[bool] = None
    compensation_amount: Optional[float] = None
    compensation_note: Optional[str] = None


class BatchResultItemSchema(BaseModel):
    order_id: int
    order_no: str
    success: bool
    reason: Optional[str] = None


class BatchProcessResponse(BaseModel):
    batch_id: str
    total: int
    success_count: int
    fail_count: int
    results: List[BatchResultItemSchema]


class StatisticsSchema(BaseModel):
    total: int
    pending: int
    processing: int
    completed: int
    exception: int
