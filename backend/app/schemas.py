import datetime
from typing import Optional, List, Any, Dict
import pydantic
from pydantic import BaseModel, Field

from .models import OrderStatus, RoleEnum, WarningLevel


class LoginReq(BaseModel):
    username: str
    password: str


class TokenResp(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserInfo"


class UserInfo(BaseModel):
    id: int
    username: str
    full_name: str
    role: RoleEnum
    department: str = ""
    phone: str = ""

    class Config:
        from_attributes = True


TokenResp.model_rebuild()


class UserBrief(BaseModel):
    id: int
    full_name: str
    role: RoleEnum

    class Config:
        from_attributes = True


# ========== Equipment ==========
class EquipmentBrief(BaseModel):
    id: int
    code: str
    name: str
    category: str
    model: str = ""
    location: str = ""
    status: str
    total_quantity: int
    available_quantity: int

    model_config = {"from_attributes": True}


class EquipmentDetail(EquipmentBrief):
    description: str = ""


# ========== Attachment ==========
class AttachmentResp(BaseModel):
    id: int
    file_name: str
    file_url: str
    file_type: str
    evidence_type: str
    uploaded_by: Optional[str] = None
    uploaded_at: datetime.datetime

    class Config:
        from_attributes = True


class AttachmentCreate(BaseModel):
    file_name: str
    file_url: str
    file_type: str = ""
    evidence_type: str = ""


# ========== Processing Record ==========
class ProcessingRecordResp(BaseModel):
    id: int
    action: str
    from_status: Optional[OrderStatus] = None
    to_status: Optional[OrderStatus] = None
    comment: str
    version: int
    processed_at: datetime.datetime
    operator: UserBrief
    evidence_required: bool
    evidence_provided: bool
    rectification_checked: bool
    previous_result_checked: bool

    class Config:
        from_attributes = True


# ========== Audit Note ==========
class AuditNoteResp(BaseModel):
    id: int
    note_type: str
    content: str
    detail: Dict[str, Any] = {}
    created_by: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True


# ========== Loss Record ==========
class LossRecordResp(BaseModel):
    id: int
    equipment_name: str
    loss_type: str
    loss_description: str
    loss_level: str
    quantity: int
    estimated_value: float
    handler_comment: str
    registered_by: Optional[str] = None
    registered_at: datetime.datetime

    class Config:
        from_attributes = True


class LossRecordCreate(BaseModel):
    equipment_name: str
    loss_type: str
    loss_description: str
    loss_level: str = "一般"
    quantity: int = 1
    estimated_value: float = 0.0
    handler_comment: str = ""


# ========== Reservation ==========
class ReservationResp(BaseModel):
    id: int
    equipment_id: int
    equipment_name: str = ""
    reserved_quantity: int
    reserve_start: datetime.datetime
    reserve_end: datetime.datetime
    actual_start: Optional[datetime.datetime] = None
    actual_end: Optional[datetime.datetime] = None
    remarks: str = ""

    model_config = {"from_attributes": True}

    @pydantic.model_validator(mode="before")
    @classmethod
    def _inject_name(cls, data):
        try:
            if isinstance(data, dict):
                if not data.get("equipment_name"):
                    eq = data.get("equipment")
                    if isinstance(eq, dict):
                        data["equipment_name"] = eq.get("name", "")
                    elif eq is None and data.get("order"):
                        od = data["order"]
                        data["equipment_name"] = (
                            od.get("equipment_name", "")
                            if isinstance(od, dict)
                            else getattr(od, "equipment_name", "")
                        )
                return data
            # ORM instance
            name = getattr(data, "equipment_name", "") or ""
            if not name:
                eq = getattr(data, "equipment", None)
                if eq is not None:
                    name = getattr(eq, "name", "") or ""
                if not name:
                    od = getattr(data, "order", None)
                    if od is not None:
                        name = getattr(od, "equipment_name", "") or ""
            return {
                "id": getattr(data, "id"),
                "equipment_id": getattr(data, "equipment_id"),
                "equipment_name": name,
                "reserved_quantity": getattr(data, "reserved_quantity"),
                "reserve_start": getattr(data, "reserve_start"),
                "reserve_end": getattr(data, "reserve_end"),
                "actual_start": getattr(data, "actual_start", None),
                "actual_end": getattr(data, "actual_end", None),
                "remarks": getattr(data, "remarks", ""),
            }
        except Exception:
            return data


# ========== Order ==========
class OrderListItem(BaseModel):
    id: int
    order_no: str
    title: str
    borrower_class: str
    borrower_name: str
    equipment_name: str
    quantity: int
    expected_start: datetime.datetime
    expected_end: datetime.datetime
    status: OrderStatus
    warning_level: WarningLevel
    version: int
    created_at: datetime.datetime
    updated_at: datetime.datetime
    created_by: UserBrief
    current_handler: Optional[UserBrief] = None
    can_handle: bool = False
    available_actions: List[str] = []

    class Config:
        from_attributes = True


class OrderDetail(OrderListItem):
    equipment_model: str = ""
    borrower_phone: str = ""
    purpose: str
    evidence_urls: List[str] = []
    rectification_reason: str = ""
    return_opinion: str = ""
    acceptance_comment: str = ""
    is_overdue_pushed: bool = False
    attachments: List[AttachmentResp] = []
    processing_records: List[ProcessingRecordResp] = []
    audit_notes: List[AuditNoteResp] = []
    reservations: List[ReservationResp] = []
    loss_records: List[LossRecordResp] = []


class OrderCreate(BaseModel):
    title: str
    borrower_class: str
    borrower_name: str
    borrower_phone: str = ""
    equipment_name: str
    equipment_model: str = ""
    quantity: int = 1
    expected_start: datetime.datetime
    expected_end: datetime.datetime
    purpose: str
    evidence_urls: List[str] = []
    attachments: List[AttachmentCreate] = []
    reservation_equipment_id: Optional[int] = None


class ProcessAction(str):
    pass


class OrderProcessReq(BaseModel):
    action: str
    version: int
    comment: str = ""
    rectification_reason: str = ""
    return_opinion: str = ""
    acceptance_comment: str = ""
    evidence_urls: List[str] = []
    attachments: List[AttachmentCreate] = []
    loss_records: List[LossRecordCreate] = []
    start_use: bool = False
    end_use: bool = False


class BatchProcessReq(BaseModel):
    action: str
    order_ids: List[int]
    version_map: Dict[int, int]
    comment: str = ""
    auto_push_overdue: bool = False


class BatchProcessResult(BaseModel):
    order_id: int
    order_no: str = ""
    success: bool
    message: str
    error_code: Optional[str] = None


# ========== Warning Queue ==========
class WarningQueueItem(BaseModel):
    id: int
    order_no: str
    title: str
    borrower_name: str
    equipment_name: str
    expected_start: datetime.datetime
    expected_end: datetime.datetime
    status: OrderStatus
    warning_level: WarningLevel
    days_left: int
    responsible_name: str
    responsible_role: str
    version: int
    is_overdue_pushed: bool


# ========== Stats ==========
class DashboardStats(BaseModel):
    total_count: int
    pending_count: int
    accepted_count: int
    passed_count: int
    overdue_count: int
    soon_count: int
    normal_count: int
    returned_count: int
