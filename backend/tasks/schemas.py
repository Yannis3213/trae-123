from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    role: str
    role_label: str = ''
    phone: Optional[str] = None
    first_name: Optional[str] = None

    class Config:
        from_attributes = True


class LoginSchema(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    user: UserSchema
    token: str


class AttachmentSchema(BaseModel):
    id: int
    file_name: str
    file_path: str
    file_type: str
    stage: str
    uploaded_by_id: Optional[int] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessingRecordSchema(BaseModel):
    id: int
    action: str
    action_label: str = ''
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    from_stage: Optional[str] = None
    to_stage: Optional[str] = None
    operator_id: Optional[int] = None
    operator_name: str = ''
    operator_role: Optional[str] = None
    operator_role_label: str = ''
    remark: Optional[str] = None
    previous_handler_result: Optional[str] = None
    processed_at: datetime

    class Config:
        from_attributes = True


class AuditNoteSchema(BaseModel):
    id: int
    content: str
    operator_id: Optional[int] = None
    operator_name: str = ''
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionReasonSchema(BaseModel):
    id: int
    reason_type: str
    description: str
    correct_reason: Optional[str] = None
    return_opinion: Optional[str] = None
    previous_handler_result: Optional[str] = None
    operator_id: Optional[int] = None
    operator_name: str = ''
    created_at: datetime

    class Config:
        from_attributes = True


class DiffFieldSchema(BaseModel):
    field: str
    label: str
    imported_value: Any
    online_value: Any


class FishingTaskSchema(BaseModel):
    id: int
    task_no: str
    pond_no: str
    fish_species: str
    plan_weight: Optional[Decimal] = None
    actual_weight: Optional[Decimal] = None
    plan_date: date
    actual_date: Optional[date] = None
    operator: Optional[str] = None
    status: str
    status_label: str = ''
    stage: str
    stage_label: str = ''
    source: str
    source_label: str = ''
    sorting_weight: Optional[Decimal] = None
    sorting_date: Optional[date] = None
    sorting_operator: Optional[str] = None
    sales_weight: Optional[Decimal] = None
    sales_date: Optional[date] = None
    sales_operator: Optional[str] = None
    buyer_name: Optional[str] = None
    created_by_id: Optional[int] = None
    created_by_name: str = ''
    created_at: datetime
    updated_at: datetime
    attachments: List[AttachmentSchema] = []
    processing_records: List[ProcessingRecordSchema] = []
    audit_notes: List[AuditNoteSchema] = []
    exception_reasons: List[ExceptionReasonSchema] = []
    diff_fields: List[DiffFieldSchema] = []
    has_diff: bool = False

    class Config:
        from_attributes = True


class FishingTaskCreateSchema(BaseModel):
    pond_no: str
    fish_species: str
    plan_weight: Decimal
    plan_date: date
    operator: Optional[str] = None
    source: str = 'online'


class FishingTaskUpdateSchema(BaseModel):
    pond_no: Optional[str] = None
    fish_species: Optional[str] = None
    plan_weight: Optional[Decimal] = None
    actual_weight: Optional[Decimal] = None
    plan_date: Optional[date] = None
    actual_date: Optional[date] = None
    operator: Optional[str] = None
    sorting_weight: Optional[Decimal] = None
    sorting_date: Optional[date] = None
    sorting_operator: Optional[str] = None
    sales_weight: Optional[Decimal] = None
    sales_date: Optional[date] = None
    sales_operator: Optional[str] = None
    buyer_name: Optional[str] = None


class FishingTaskListResponse(BaseModel):
    items: List[FishingTaskSchema]
    total: int


class VerifySchema(BaseModel):
    task_ids: List[int]
    passed: bool
    remark: Optional[str] = None


class ReturnSchema(BaseModel):
    task_id: int
    return_opinion: str
    previous_handler_result: str


class CorrectSchema(BaseModel):
    task_id: int
    correct_reason: str
    previous_handler_result: str
    task_data: FishingTaskUpdateSchema


class ResubmitSchema(BaseModel):
    task_id: int
    correct_reason: str
    return_opinion: str
    previous_handler_result: str


class ConfirmSchema(BaseModel):
    task_id: int
    remark: Optional[str] = None


class BatchImportItem(BaseModel):
    task_no: str
    pond_no: str
    fish_species: str
    plan_weight: Decimal
    plan_date: date
    operator: Optional[str] = None


class BatchImportResponse(BaseModel):
    success_count: int
    failed_count: int
    success_items: List[FishingTaskSchema] = []
    failed_items: List[Dict[str, Any]] = []


class StatisticsSchema(BaseModel):
    total: int = 0
    pending_verify: int = 0
    verify_failed: int = 0
    verify_completed: int = 0
    booking: int = 0
    sorting: int = 0
    sales: int = 0


class NotificationSchema(BaseModel):
    id: int
    title: str
    content: str
    is_read: bool
    task_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


class StageUpdateSchema(BaseModel):
    task_id: int
    stage: str
    actual_weight: Optional[Decimal] = None
    actual_date: Optional[date] = None
    sorting_weight: Optional[Decimal] = None
    sorting_date: Optional[date] = None
    sorting_operator: Optional[str] = None
    sales_weight: Optional[Decimal] = None
    sales_date: Optional[date] = None
    sales_operator: Optional[str] = None
    buyer_name: Optional[str] = None
    operator: Optional[str] = None
