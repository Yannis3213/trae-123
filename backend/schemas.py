from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserInfo(BaseModel):
    id: int
    username: str
    role: str
    full_name: Optional[str] = None

    class Config:
        from_attributes = True


class TransferApplicationBase(BaseModel):
    application_no: str
    car_vin: Optional[str] = None
    car_plate: Optional[str] = None
    car_model: Optional[str] = None
    seller_name: Optional[str] = None
    seller_id_card: Optional[str] = None
    buyer_name: Optional[str] = None
    buyer_id_card: Optional[str] = None
    transaction_amount: Optional[float] = None
    import_batch_no: Optional[str] = None
    import_source: Optional[str] = None
    offline_ledger_no: Optional[str] = None
    deadline: Optional[datetime] = None


class TransferApplicationCreate(TransferApplicationBase):
    pass


class TransferApplicationUpdate(BaseModel):
    status: Optional[str] = None
    current_handler: Optional[str] = None
    version: Optional[int] = None
    has_transfer_documents: Optional[bool] = None
    has_material_correction: Optional[bool] = None
    has_completion_writeback: Optional[bool] = None
    transfer_docs_evidence: Optional[str] = None
    correction_evidence: Optional[str] = None
    completion_evidence: Optional[str] = None
    exception_reason: Optional[str] = None


class TransferApplicationResponse(TransferApplicationBase):
    id: int
    status: str
    current_handler: Optional[str] = None
    current_handler_role: Optional[str] = None
    version: int
    has_transfer_documents: bool
    has_material_correction: bool
    has_completion_writeback: bool
    transfer_docs_evidence: Optional[str] = None
    correction_evidence: Optional[str] = None
    completion_evidence: Optional[str] = None
    exception_reason: Optional[str] = None
    is_overdue: bool
    created_at: datetime
    updated_at: Optional[datetime] = None
    updated_by: Optional[str] = None

    class Config:
        from_attributes = True


class TransferApplicationListResponse(BaseModel):
    total: int
    items: List[TransferApplicationResponse]


class TransferDocSubmit(BaseModel):
    application_id: int
    version: int
    evidence: str
    remark: Optional[str] = None


class MaterialCorrectionSubmit(BaseModel):
    application_id: int
    version: int
    evidence: str
    correction_content: str
    remark: Optional[str] = None


class CompletionWritebackSubmit(BaseModel):
    application_id: int
    version: int
    evidence: str
    transfer_certificate_no: str
    remark: Optional[str] = None


class AssignmentRequest(BaseModel):
    application_id: int
    version: int
    handler_username: str


class BatchOperationItem(BaseModel):
    application_id: int
    version: int
    data: Optional[dict] = None


class BatchOperationResponseItem(BaseModel):
    application_id: int
    application_no: Optional[str] = None
    success: bool
    message: str
    detail: Optional[Any] = None


class BatchOperationResponse(BaseModel):
    batch_no: str
    total: int
    success_count: int
    fail_count: int
    results: List[BatchOperationResponseItem]


class ImportItem(BaseModel):
    application_no: str
    car_vin: Optional[str] = None
    car_plate: Optional[str] = None
    car_model: Optional[str] = None
    seller_name: Optional[str] = None
    seller_id_card: Optional[str] = None
    buyer_name: Optional[str] = None
    buyer_id_card: Optional[str] = None
    transaction_amount: Optional[float] = None
    offline_ledger_no: Optional[str] = None


class ProcessingRecordResponse(BaseModel):
    id: int
    application_id: int
    operator_name: Optional[str] = None
    operator_role: Optional[str] = None
    action: str
    module: Optional[str] = None
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    old_handler: Optional[str] = None
    new_handler: Optional[str] = None
    version_before: Optional[int] = None
    version_after: Optional[int] = None
    remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditNoteCreate(BaseModel):
    application_id: int
    note_type: str
    content: str


class AuditNoteResponse(BaseModel):
    id: int
    application_id: int
    operator_name: Optional[str] = None
    note_type: str
    content: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExceptionRecordResponse(BaseModel):
    id: int
    application_id: int
    exception_type: str
    exception_code: Optional[str] = None
    message: str
    detail: Optional[str] = None
    batch_no: Optional[str] = None
    resolved: bool
    created_at: datetime

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    total: int
    pending: int
    processing: int
    closed: int
    overdue: int
    missing_docs: int
    missing_correction: int
    missing_completion: int


class StatusHistoryResponse(BaseModel):
    from_status: str
    to_status: str
    operator: str
    timestamp: datetime
    remark: Optional[str] = None
