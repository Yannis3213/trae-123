from datetime import date, datetime
from typing import Optional, Any
from pydantic import BaseModel, Field, ConfigDict


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    full_name: str
    role: str
    phone: Optional[str] = None
    department: Optional[str] = None


class LoginRequest(BaseModel):
    username: str


class LoginResponse(BaseModel):
    user: UserOut


class AppointmentData(BaseModel):
    appointment_date: Optional[date] = None
    appointment_time: Optional[str] = None
    appointment_equipment: Optional[str] = None
    appointment_workers: Optional[int] = 0
    appointment_notes: Optional[str] = None


class WarehousingData(BaseModel):
    grade_superior: Optional[float] = 0.0
    grade_normal: Optional[float] = 0.0
    grade_inferior: Optional[float] = 0.0
    warehouse_no: Optional[str] = None
    warehousing_notes: Optional[str] = None


class HandoverData(BaseModel):
    buyer_name: Optional[str] = None
    sale_weight: Optional[float] = 0.0
    sale_unit_price: Optional[float] = 0.0
    handover_notes: Optional[str] = None


class HarvestRecordCreate(BaseModel):
    title: str
    crop_type: str
    field_name: str
    acreage: float = 0.0
    priority: str = "中"
    deadline: date
    field_manager: int
    appointment: Optional[AppointmentData] = None


class HarvestRecordUpdate(BaseModel):
    title: Optional[str] = None
    crop_type: Optional[str] = None
    field_name: Optional[str] = None
    acreage: Optional[float] = None
    priority: Optional[str] = None
    deadline: Optional[date] = None
    agri_tech: Optional[int] = None
    director: Optional[int] = None
    appointment: Optional[AppointmentData] = None
    warehousing: Optional[WarehousingData] = None
    handover: Optional[HandoverData] = None
    evidence_urls: Optional[list[str]] = None


class HarvestRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    record_no: str
    title: str
    crop_type: str
    field_name: str
    acreage: float
    priority: str
    field_manager: int
    agri_tech: Optional[int] = None
    director: Optional[int] = None
    current_role: str
    status: str
    deadline: date
    created_at: datetime
    updated_at: datetime

    appointment_booked: bool
    appointment_verified: bool
    warehousing_completed: bool
    warehousing_verified: bool
    handover_completed: bool
    handover_verified: bool

    appointment_date: Optional[date] = None
    appointment_time: Optional[str] = None
    appointment_equipment: Optional[str] = None
    appointment_workers: int = 0
    appointment_notes: Optional[str] = None

    grade_superior: float = 0.0
    grade_normal: float = 0.0
    grade_inferior: float = 0.0
    warehouse_no: Optional[str] = None
    warehousing_notes: Optional[str] = None

    buyer_name: Optional[str] = None
    sale_weight: float = 0.0
    sale_unit_price: float = 0.0
    handover_notes: Optional[str] = None

    evidence_urls: list[str] = []


class HarvestRecordDetail(HarvestRecordOut):
    field_manager_user: Optional[UserOut] = None
    agri_tech_user: Optional[UserOut] = None
    director_user: Optional[UserOut] = None


class OperationLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    harvest_record_id: int
    operator_id: Optional[int] = None
    operator_name: str
    operator_role: str
    action: str
    description: Optional[str] = None
    evidence_urls: list[str] = []
    resolution: Optional[str] = None
    exception_resolved_count: int = 0
    created_at: datetime


class ExceptionLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    harvest_record_id: int
    reporter_id: Optional[int] = None
    reporter_name: str
    reporter_role: str
    reason: str
    stage: str
    evidence_urls: list[str] = []
    resolved: bool
    resolved_by: Optional[str] = None
    resolved_at: Optional[datetime] = None
    resolution: Optional[str] = None
    created_at: datetime


class ProcessRequest(BaseModel):
    action: str
    role: str
    operator_id: int
    appointment: Optional[AppointmentData] = None
    warehousing: Optional[WarehousingData] = None
    handover: Optional[HandoverData] = None
    evidence_urls: Optional[list[str]] = None
    exception_reason: Optional[str] = None
    exception_stage: Optional[str] = None
    resolution: Optional[str] = None
    notes: Optional[str] = None


class BulkProcessRequest(BaseModel):
    ids: list[int]
    action: str
    role: str
    operator_id: int
    evidence_urls: Optional[list[str]] = None
    notes: Optional[str] = None
    resolution: Optional[str] = None


class FilterParams(BaseModel):
    responsible: Optional[int] = None
    priority: Optional[str] = None
    deadline_from: Optional[date] = None
    deadline_to: Optional[date] = None
    status: Optional[str] = None
    keyword: Optional[str] = None
    role: Optional[str] = None


class StatisticsOut(BaseModel):
    total: int = 0
    pending: int = 0
    exception: int = 0
    completed: int = 0
    overdue: int = 0
    upcoming: int = 0
    by_priority: dict[str, int] = {}
    by_crop: dict[str, int] = {}
    by_status: dict[str, int] = {}
