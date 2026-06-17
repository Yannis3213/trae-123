from datetime import date, datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    role: str
    role_display: str

    class Config:
        from_attributes = True


class LoginSchema(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    user: UserSchema
    message: str


class SettlementApplicationIn(BaseModel):
    application_no: str
    supplier_name: str
    travel_group_no: str = ''
    total_amount: float
    currency: str = 'CNY'
    settlement_type: str
    remark: str = ''
    due_date: Optional[date] = None


class SettlementApplicationOut(BaseModel):
    id: int
    application_no: str
    supplier_name: str
    travel_group_no: str
    total_amount: float
    currency: str
    settlement_type: str
    status: str
    status_display: str
    remark: str
    audit_remark: str
    created_by: Optional[str]
    guide_supervisor: Optional[str]
    operation_head: Optional[str]
    created_at: datetime
    updated_at: datetime
    due_date: Optional[date]
    version: int
    is_overdue: bool
    has_concurrency_conflict: bool

    class Config:
        from_attributes = True


class SettlementApplicationDetail(SettlementApplicationOut):
    supplier_settlement: Optional[dict] = None
    invoice_verification: Optional[dict] = None
    payment_request: Optional[dict] = None
    attachments: List[dict] = []
    operation_logs: List[dict] = []


class SettlementListResponse(BaseModel):
    items: List[SettlementApplicationOut]
    total: int
    page: int
    page_size: int
    stats: dict


class StatusUpdateSchema(BaseModel):
    status: str
    remark: str = ''
    version: int = 1


class BatchOperationSchema(BaseModel):
    ids: List[int]
    action: str
    remark: str = ''


class BatchOperationResult(BaseModel):
    success_count: int
    fail_count: int
    failed_items: List[dict] = []


class OperationLogSchema(BaseModel):
    id: int
    action: str
    action_display: str
    operator: Optional[str]
    operator_role: str
    remark: str
    old_status: str
    new_status: str
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentSchema(BaseModel):
    id: int
    file_name: str
    file_size: int
    file_type: str
    uploaded_by: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class SupplierSettlementSchema(BaseModel):
    id: int
    supplier_contact: str
    supplier_phone: str
    bank_name: str
    bank_account: str
    contract_no: str
    settlement_items: str
    verified: bool
    verified_by: Optional[str]
    verified_at: Optional[datetime]

    class Config:
        from_attributes = True


class SupplierSettlementUpdate(BaseModel):
    supplier_contact: str = ''
    supplier_phone: str = ''
    bank_name: str = ''
    bank_account: str = ''
    contract_no: str = ''
    settlement_items: str = ''


class InvoiceVerificationSchema(BaseModel):
    id: int
    invoice_no: str
    invoice_amount: Optional[float]
    invoice_date: Optional[date]
    invoice_type: str
    verified: bool
    verified_by: Optional[str]
    verified_at: Optional[datetime]
    mismatch_reason: str

    class Config:
        from_attributes = True


class InvoiceVerificationUpdate(BaseModel):
    invoice_no: str = ''
    invoice_amount: Optional[float] = None
    invoice_date: Optional[date] = None
    invoice_type: str = ''
    mismatch_reason: str = ''


class PaymentRequestSchema(BaseModel):
    id: int
    request_no: str
    payee_name: str
    payment_amount: Optional[float]
    payment_method: str
    payment_date: Optional[date]
    status: str
    evidence_complete: bool
    approved_by: Optional[str]
    approved_at: Optional[datetime]

    class Config:
        from_attributes = True


class PaymentRequestUpdate(BaseModel):
    request_no: str = ''
    payee_name: str = ''
    payment_amount: Optional[float] = None
    payment_method: str = ''
    payment_date: Optional[date] = None
    evidence_complete: bool = False


class BatchImportSchema(BaseModel):
    id: int
    import_no: str
    file_name: str
    total_count: int
    success_count: int
    fail_count: int
    status: str
    imported_by: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]
    remark: str

    class Config:
        from_attributes = True


class BatchImportDetailSchema(BaseModel):
    id: int
    row_number: int
    application_no: str
    success: bool
    fail_reason: str
    application_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True


class SupplementEntrySchema(BaseModel):
    """补录入口数据"""
    application_id: int
    entry_type: str
    remark: str = ''
