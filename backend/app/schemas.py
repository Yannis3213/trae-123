from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class UserLogin(BaseModel):
    username: str
    password: str

class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    real_name: str
    class Config:
        from_attributes = True

class BaggageEventBase(BaseModel):
    event_type: str
    passenger_name: str
    flight_no: str
    flight_date: datetime
    baggage_tag: Optional[str] = None
    baggage_description: Optional[str] = None
    responsible_person: Optional[str] = None
    priority: str = "普通"
    deadline: Optional[datetime] = None
    abnormal_tags: Optional[str] = None

class BaggageEventCreate(BaggageEventBase):
    pass

class BaggageEventUpdate(BaseModel):
    result: Optional[str] = None
    reject_reason: Optional[str] = None
    audit_remark: Optional[str] = None
    attachments: Optional[str] = None
    abnormal_tags: Optional[str] = None

class BaggageEventResponse(BaseModel):
    id: int
    event_no: str
    event_type: str
    passenger_name: str
    flight_no: str
    flight_date: datetime
    baggage_tag: Optional[str] = None
    baggage_description: Optional[str] = None
    responsible_person: Optional[str] = None
    priority: str
    deadline: Optional[datetime] = None
    current_handler: Optional[str] = None
    current_handler_role: Optional[str] = None
    status: str
    version: int
    abnormal_tags: Optional[str] = None
    attachments: Optional[str] = None
    result: Optional[str] = None
    reject_reason: Optional[str] = None
    audit_remark: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    is_overdue: bool
    queue_type: str
    rollback_queue: Optional[str] = None
    correction_handler: Optional[str] = None
    correction_handler_role: Optional[str] = None
    abnormal_reason: Optional[str] = None
    class Config:
        from_attributes = True

class AuditTrailResponse(BaseModel):
    id: int
    event_id: int
    event_no: str
    operator: str
    operator_role: str
    action: str
    old_status: Optional[str] = None
    new_status: Optional[str] = None
    remark: Optional[str] = None
    timestamp: datetime
    class Config:
        from_attributes = True

class BatchProcessItem(BaseModel):
    event_id: int
    version: int

class BatchProcessRequest(BaseModel):
    items: List[BatchProcessItem]
    action: str
    remark: Optional[str] = None

class BatchResultItem(BaseModel):
    event_id: int
    event_no: str
    event_version: int
    success: bool
    fail_reason: Optional[str] = None
    fail_detail: Optional[str] = None
    rollback_queue: Optional[str] = None
    correction_handler: Optional[str] = None
    correction_handler_role: Optional[str] = None
    abnormal_reason: Optional[str] = None
    audit_remark: Optional[str] = None

class BatchProcessResponse(BaseModel):
    batch_no: str
    total_count: int
    success_count: int
    fail_count: int
    results: List[BatchResultItem]

class BatchResultResponse(BaseModel):
    id: int
    batch_no: str
    event_id: int
    event_no: str
    event_version: int
    success: bool
    fail_reason: Optional[str] = None
    fail_detail: Optional[str] = None
    rollback_queue: Optional[str] = None
    correction_handler: Optional[str] = None
    correction_handler_role: Optional[str] = None
    abnormal_reason: Optional[str] = None
    operator: str
    operator_role: str
    audit_remark: Optional[str] = None
    created_at: datetime
    class Config:
        from_attributes = True

class BatchHistoryItem(BaseModel):
    batch_no: str
    operator: str
    operator_role: str
    action: str
    total_count: int
    success_count: int
    fail_count: int
    created_at: datetime
    audit_remark: Optional[str] = None

class StatusUpdateRequest(BaseModel):
    status: str
    version: int
    remark: Optional[str] = None
    reject_reason: Optional[str] = None
    result: Optional[str] = None
