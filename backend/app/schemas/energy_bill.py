from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, field_validator


class EnergyBillBase(BaseModel):
    park_name: str = Field(..., max_length=100)
    building_no: Optional[str] = Field(None, max_length=50)
    floor_no: Optional[str] = Field(None, max_length=50)
    room_no: Optional[str] = Field(None, max_length=50)
    enterprise_name: str = Field(..., max_length=100)
    energy_type: str = Field(..., max_length=30)
    billing_period: str = Field(..., max_length=20)
    bill_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    last_reading: float = Field(default=0.0, ge=0)
    current_reading: float = Field(default=0.0, ge=0)
    consumption: float = Field(default=0.0, ge=0)
    unit_price: float = Field(default=0.0, ge=0)
    total_amount: float = Field(default=0.0, ge=0)
    penalty_amount: float = Field(default=0.0, ge=0)
    meter_no: Optional[str] = Field(None, max_length=50)
    meter_location: Optional[str] = Field(None, max_length=200)
    reader_name: Optional[str] = Field(None, max_length=50)
    reading_date: Optional[datetime] = None
    batch_no: Optional[str] = None
    import_source: Optional[str] = None


class EnergyBillCreate(EnergyBillBase):
    bill_no: str = Field(..., max_length=50)


class EnergyBillUpdate(EnergyBillBase):
    bill_no: Optional[str] = None
    status: Optional[str] = None
    version: Optional[int] = None


class EnergyBillProcessRequest(BaseModel):
    bill_id: int
    target_status: str
    bill_version: int
    responsible_person: str
    deadline: datetime
    processing_opinion: str
    audit_remark: Optional[str] = None
    exception_reason: Optional[str] = None
    evidence: Optional[Dict[str, Any]] = None
    transfer_to: Optional[str] = None

    @field_validator("processing_opinion")
    def opinion_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError("处理意见不能为空")
        return v

    @field_validator("responsible_person")
    def responsible_person_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError("责任人不能为空")
        return v


class BatchProcessItem(BaseModel):
    bill_id: int
    bill_no: str
    target_status: str
    bill_version: int
    evidence: Optional[Dict[str, Any]] = None


class BatchProcessRequest(BaseModel):
    items: List[BatchProcessItem]
    processing_opinion: str
    audit_remark: Optional[str] = None
    responsible_person: str
    deadline: datetime

    @field_validator("processing_opinion")
    def opinion_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError("处理意见不能为空")
        return v

    @field_validator("responsible_person")
    def responsible_person_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError("责任人不能为空")
        return v


class BatchProcessItemResult(BaseModel):
    bill_id: int
    bill_no: str
    success: bool
    previous_status: Optional[str] = None
    current_status: Optional[str] = None
    reason: Optional[str] = None
    error_code: Optional[str] = None


class BatchProcessResult(BaseModel):
    batch_no: str
    total_count: int
    success_count: int
    failed_count: int
    items: List[BatchProcessItemResult]
    process_time: datetime
    operator: str


class EnergyBillResponse(BaseModel):
    id: int
    bill_no: str
    batch_no: Optional[str] = None
    import_source: Optional[str] = None
    
    park_name: str
    building_no: Optional[str] = None
    floor_no: Optional[str] = None
    room_no: Optional[str] = None
    enterprise_name: str
    
    energy_type: str
    energy_type_name: Optional[str] = None
    billing_period: str
    bill_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    
    last_reading: Optional[float] = None
    current_reading: Optional[float] = None
    consumption: Optional[float] = None
    unit_price: Optional[float] = None
    total_amount: Optional[float] = None
    penalty_amount: Optional[float] = None
    paid_amount: Optional[float] = None
    
    meter_no: Optional[str] = None
    meter_location: Optional[str] = None
    reader_name: Optional[str] = None
    reading_date: Optional[datetime] = None
    
    status: str
    status_name: Optional[str] = None
    current_module: str
    current_module_name: Optional[str] = None
    
    current_handler: Optional[str] = None
    assignee: Optional[str] = None
    assigned_at: Optional[datetime] = None
    processed_at: Optional[datetime] = None
    
    version: int
    is_overdue: bool
    has_conflict: bool
    conflict_note: Optional[str] = None
    
    processing_opinion: Optional[str] = None
    audit_remark: Optional[str] = None
    exception_reason: Optional[str] = None
    
    created_by: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    updated_by: Optional[str] = None
    
    attachments: List[Any] = Field(default_factory=list)
    processing_records: List[Any] = Field(default_factory=list)
    audit_logs: List[Any] = Field(default_factory=list)

    class Config:
        from_attributes = True


class EnergyBillListResponse(BaseModel):
    items: List[EnergyBillResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
    statistics: Dict[str, Any] = Field(default_factory=dict)
