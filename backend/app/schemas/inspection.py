from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.attachment import AttachmentResponse
from app.schemas.processing_record import ProcessingRecordResponse
from app.schemas.audit_note import AuditNoteResponse
from app.schemas.exception_reason import ExceptionReasonResponse


class InspectionBase(BaseModel):
    inspection_no: str = Field(..., max_length=50)
    barn_no: str = Field(..., max_length=20)
    inspector_id: int
    inspector_name: str = Field(..., max_length=50)
    inspection_date: date
    due_date: date
    content: Optional[str] = None
    feed_check: Optional[str] = Field(None, max_length=200)
    water_check: Optional[str] = Field(None, max_length=200)
    health_check: Optional[str] = Field(None, max_length=200)
    environment_check: Optional[str] = Field(None, max_length=200)


class InspectionCreate(InspectionBase):
    pass


class InspectionUpdate(BaseModel):
    barn_no: Optional[str] = Field(None, max_length=20)
    inspection_date: Optional[date] = None
    due_date: Optional[date] = None
    content: Optional[str] = None
    feed_check: Optional[str] = Field(None, max_length=200)
    water_check: Optional[str] = Field(None, max_length=200)
    health_check: Optional[str] = Field(None, max_length=200)
    environment_check: Optional[str] = Field(None, max_length=200)
    version: int


class SubmitRequest(BaseModel):
    version: int


class VerifyRequest(BaseModel):
    result: str = Field(..., description="normal/lack_feed/overdue/returned")
    remark: Optional[str] = None
    abnormal_reason: Optional[str] = None
    abnormal_detail: Optional[str] = None
    version: int


class ReviewRequest(BaseModel):
    result: str = Field(..., description="normal/lack_feed/overdue/returned")
    remark: Optional[str] = None
    version: int


class ReturnRequest(BaseModel):
    remark: str
    abnormal_reason: Optional[str] = None
    version: int


class BatchVerifyRequest(BaseModel):
    ids: List[int]
    result: str
    remark: Optional[str] = None


class BatchReviewRequest(BaseModel):
    ids: List[int]
    result: str
    remark: Optional[str] = None


class BatchRequest(BaseModel):
    ids: List[int]
    remark: Optional[str] = None


class BatchResultItem(BaseModel):
    id: int
    inspection_no: Optional[str] = None
    success: bool
    message: Optional[str] = None
    error: Optional[str] = None


class BatchResponse(BaseModel):
    results: List[BatchResultItem]
    success_count: int
    failed_count: int


class InspectionListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    inspection_no: str
    barn_no: str
    inspector_id: int
    inspector_name: str
    inspection_date: date
    status: str
    result: Optional[str]
    version: int
    due_date: date
    vet_supervisor_id: Optional[int]
    vet_supervisor_name: Optional[str]
    farm_manager_id: Optional[int]
    farm_manager_name: Optional[str]
    current_handler_id: Optional[int]
    current_handler_name: Optional[str]
    current_handler_role: Optional[str]
    warning_status: str
    remaining_days: int
    attachments_count: int
    abnormal_reason: Optional[str]
    created_at: datetime
    updated_at: datetime
    submitted_at: Optional[datetime]


class InspectionDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    inspection_no: str
    barn_no: str
    inspector_id: int
    inspector_name: str
    inspection_date: date
    content: Optional[str]
    feed_check: Optional[str]
    water_check: Optional[str]
    health_check: Optional[str]
    environment_check: Optional[str]
    status: str
    result: Optional[str]
    version: int
    due_date: date
    vet_supervisor_id: Optional[int]
    vet_supervisor_name: Optional[str]
    farm_manager_id: Optional[int]
    farm_manager_name: Optional[str]
    current_handler_id: Optional[int]
    current_handler_name: Optional[str]
    current_handler_role: Optional[str]
    abnormal_reason: Optional[str]
    abnormal_detail: Optional[str]
    warning_status: str
    remaining_days: int
    created_at: datetime
    updated_at: datetime
    submitted_at: Optional[datetime]
    verified_at: Optional[datetime]
    reviewed_at: Optional[datetime]
    attachments: List[AttachmentResponse]
    processing_records: List[ProcessingRecordResponse]
    audit_notes: List[AuditNoteResponse]
    exception_reasons: List[ExceptionReasonResponse]


class PaginatedResponse(BaseModel):
    items: List[InspectionListItem]
    total: int
    page: int
    page_size: int
    total_pages: int
