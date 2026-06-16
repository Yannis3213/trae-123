from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List, Dict, Any


class UserBase(BaseModel):
    username: str
    real_name: str
    role: str
    department: Optional[str] = None


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class AttachmentBase(BaseModel):
    file_name: str
    file_path: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    description: Optional[str] = None


class AttachmentCreate(AttachmentBase):
    pass


class AttachmentResponse(AttachmentBase):
    id: int
    report_id: int
    uploaded_by: Optional[int] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class ProcessTraceBase(BaseModel):
    action: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    stage: Optional[str] = None
    remarks: Optional[str] = None
    fail_reason: Optional[str] = None
    correction_content: Optional[str] = None


class ProcessTraceCreate(ProcessTraceBase):
    report_id: int


class ProcessTraceResponse(ProcessTraceBase):
    id: int
    operator_id: int
    operator_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class TestReportBase(BaseModel):
    report_no: str
    project_name: str
    sample_no: Optional[str] = None
    test_type: str
    test_items: str
    priority: Optional[str] = "normal"
    deadline: Optional[datetime] = None
    remarks: Optional[str] = None


class TestReportCreate(TestReportBase):
    test_data: Optional[str] = None


class TestReportUpdate(BaseModel):
    project_name: Optional[str] = None
    sample_no: Optional[str] = None
    test_type: Optional[str] = None
    test_items: Optional[str] = None
    priority: Optional[str] = None
    deadline: Optional[datetime] = None
    remarks: Optional[str] = None
    test_data: Optional[str] = None
    review_data: Optional[str] = None
    final_evidence: Optional[str] = None


class TestReportResponse(TestReportBase):
    id: int
    status: str
    is_overdue: bool
    is_near_deadline: bool
    evidence_missing: bool
    has_correction: bool
    correction_count: int
    fail_reason: Optional[str] = None
    test_data: Optional[str] = None
    review_data: Optional[str] = None
    final_evidence: Optional[str] = None
    creator_id: int
    creator_name: Optional[str] = None
    current_handler_id: Optional[int] = None
    current_handler_name: Optional[str] = None
    current_stage: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    attachments: List[AttachmentResponse] = []
    traces: List[ProcessTraceResponse] = []

    class Config:
        from_attributes = True


class TestReportListResponse(BaseModel):
    id: int
    report_no: str
    project_name: str
    sample_no: Optional[str] = None
    test_type: str
    status: str
    priority: str
    is_overdue: bool
    is_near_deadline: bool
    evidence_missing: bool
    has_correction: bool
    correction_count: int
    deadline: Optional[datetime] = None
    creator_name: Optional[str] = None
    current_handler_name: Optional[str] = None
    current_stage: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StatusTransitionRequest(BaseModel):
    action: str
    to_status: str
    stage: Optional[str] = None
    remarks: Optional[str] = None
    fail_reason: Optional[str] = None
    correction_content: Optional[str] = None
    test_data: Optional[str] = None
    review_data: Optional[str] = None
    final_evidence: Optional[str] = None
    submit_hash: Optional[str] = None


class BatchOperationRequest(BaseModel):
    report_ids: List[int]
    action: str
    to_status: str
    remarks: Optional[str] = None


class ReportListResponse(BaseModel):
    pending: List[TestReportListResponse]
    processing: List[TestReportListResponse]
    closed: List[TestReportListResponse]
    statistics: Dict[str, Any]


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ApiResponse(BaseModel):
    success: bool
    message: str
    data: Optional[Any] = None
    error_code: Optional[str] = None


class FilterParams(BaseModel):
    status: Optional[str] = None
    test_type: Optional[str] = None
    priority: Optional[str] = None
    is_overdue: Optional[bool] = None
    evidence_missing: Optional[bool] = None
    has_correction: Optional[bool] = None
    creator_id: Optional[int] = None
    current_handler_id: Optional[int] = None
    keyword: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
