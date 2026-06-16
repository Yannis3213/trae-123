from datetime import date, datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserOut(BaseModel):
    id: int
    username: str
    first_name: str = ''
    last_name: str = ''
    role: str = ''
    role_display: str = ''

    class Config:
        from_attributes = True


class LoginIn(BaseModel):
    username: str
    password: str


class LoginOut(BaseModel):
    token: str
    user: UserOut


class AttachmentOut(BaseModel):
    id: int
    file_name: str
    file_path: str
    file_size: int = 0
    file_type: str = ''
    uploaded_by: Optional[str] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class LoadingConfirmationOut(BaseModel):
    id: int
    loading_date: Optional[date] = None
    loading_address: str = ''
    container_no: str = ''
    seal_no: str = ''
    driver_name: str = ''
    driver_phone: str = ''
    truck_plate: str = ''
    actual_qty: int = 0
    actual_weight: float = 0
    actual_volume: float = 0
    packing_list_attached: bool = False
    commercial_invoice_attached: bool = False
    confirmed: bool = False
    confirmed_by: Optional[str] = None
    confirmed_at: Optional[datetime] = None
    opinion: str = ''
    evidence: str = ''
    remark: str = ''

    class Config:
        from_attributes = True


class LoadingConfirmationIn(BaseModel):
    loading_date: Optional[date] = None
    loading_address: str = ''
    container_no: str = ''
    seal_no: str = ''
    driver_name: str = ''
    driver_phone: str = ''
    truck_plate: str = ''
    actual_qty: int = 0
    actual_weight: float = 0
    actual_volume: float = 0
    packing_list_attached: bool = False
    commercial_invoice_attached: bool = False


class BookingRegistrationOut(BaseModel):
    id: int
    so_no: str = ''
    carrier: str = ''
    booking_fee: float = 0
    ocean_freight: float = 0
    currency: str = 'USD'
    registered: bool = False
    registered_by: Optional[str] = None
    registered_at: Optional[datetime] = None
    opinion: str = ''
    evidence: str = ''
    remark: str = ''

    class Config:
        from_attributes = True


class BookingRegistrationIn(BaseModel):
    so_no: str = ''
    carrier: str = ''
    booking_fee: float = 0
    ocean_freight: float = 0
    currency: str = 'USD'


class OperationRecordOut(BaseModel):
    id: int
    action: str
    action_display: str
    operator: Optional[str] = None
    operator_role: str = ''
    operator_role_display: str = ''
    from_status: str = ''
    to_status: str = ''
    from_status_display: str = ''
    to_status_display: str = ''
    opinion: str = ''
    remark: str = ''
    evidence: str = ''
    exception_reason: str = ''
    created_at: datetime

    class Config:
        from_attributes = True


class BookingApplicationOut(BaseModel):
    id: int
    booking_no: str
    customer_name: str
    shipper: str = ''
    consignee: str = ''
    notify_party: str = ''
    pol: str = ''
    pod: str = ''
    final_dest: str = ''
    vessel: str = ''
    voyage: str = ''
    etd: Optional[date] = None
    eta: Optional[date] = None
    container_type: str = ''
    container_qty: int = 0
    cargo_desc: str = ''
    weight: float = 0
    volume: float = 0
    status: str
    status_display: str = ''
    version: int = 1
    sales_person: Optional[str] = None
    handler: Optional[str] = None
    last_handler: Optional[str] = None
    last_opinion: str = ''
    audit_remark: str = ''
    created_at: datetime
    updated_at: datetime
    synced_at: Optional[datetime] = None

    loading_confirmation: Optional[LoadingConfirmationOut] = None
    registration: Optional[BookingRegistrationOut] = None
    allowed_actions: List[str] = []

    class Config:
        from_attributes = True


class BookingApplicationIn(BaseModel):
    booking_no: str
    customer_name: str
    shipper: str = ''
    consignee: str = ''
    notify_party: str = ''
    pol: str = ''
    pod: str = ''
    final_dest: str = ''
    vessel: str = ''
    voyage: str = ''
    etd: Optional[date] = None
    eta: Optional[date] = None
    container_type: str = ''
    container_qty: int = 0
    cargo_desc: str = ''
    weight: float = 0
    volume: float = 0


class BookingListResponse(BaseModel):
    total: int
    items: List[BookingApplicationOut]


class BookingDetailOut(BookingApplicationOut):
    attachments: List[AttachmentOut] = []
    operation_records: List[OperationRecordOut] = []


class CorrectionIn(BaseModel):
    version: int = 1
    booking_data: BookingApplicationIn
    loading_data: Optional[LoadingConfirmationIn] = None
    opinion: str = ''
    remark: str = ''


class ReviewIn(BaseModel):
    version: int = 1
    passed: bool
    opinion: str = ''
    remark: str = ''
    evidence: str = ''


class HandleIn(BaseModel):
    version: int = 1
    action: str
    opinion: str = ''
    remark: str = ''
    evidence: str = ''


class LoadingConfirmIn(BaseModel):
    version: int = 1
    opinion: str = ''
    remark: str = ''
    evidence: str = ''


class RegistrationIn(BaseModel):
    version: int = 1
    so_no: str = ''
    carrier: str = ''
    booking_fee: float = 0
    ocean_freight: float = 0
    currency: str = 'USD'
    opinion: str = ''
    remark: str = ''
    evidence: str = ''


class BatchImportItemOut(BaseModel):
    id: int
    booking_no: str
    row_index: int
    raw_data: dict = {}
    result_type: str
    result_type_display: str = ''
    failure_reason: str = ''
    failure_reason_display: str = ''
    failure_detail: str = ''
    retry_count: int = 0

    class Config:
        from_attributes = True


class BatchImportOut(BaseModel):
    id: int
    import_no: str
    file_name: str
    total_count: int
    success_count: int
    fail_count: int
    imported_by: Optional[str] = None
    imported_at: datetime
    items: List[BatchImportItemOut] = []

    class Config:
        from_attributes = True


class BatchImportResult(BaseModel):
    import_id: int
    import_no: str
    total: int
    success: int
    failed: int
    new_count: int
    overwrite_count: int
    conflict_count: int
    items: List[BatchImportItemOut]


class BatchRetryIn(BaseModel):
    item_ids: List[int]


class StatisticsOut(BaseModel):
    pending_review: int
    review_passed: int
    synced: int
    needs_correction: int
    rejected: int
    total: int
