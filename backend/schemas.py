from typing import Optional, List, Any, Dict
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=100)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Dict[str, Any]
    current_role: str


class ApiResponse(BaseModel):
    code: int = 0
    message: str = "success"
    data: Optional[Any] = None
    current_role: Optional[str] = None


class ManuscriptCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=500)
    author: str = Field(..., min_length=2, max_length=100)
    category: str = Field(..., min_length=2, max_length=100)
    word_count: int = Field(..., ge=0)
    deadline: Optional[str] = None
    submission_date: Optional[str] = None
    exception_reason: Optional[str] = Field(None, max_length=2000)


class ManuscriptCorrect(BaseModel):
    evidence: str = Field(..., min_length=1, max_length=2000)
    remark: Optional[str] = Field(None, max_length=2000)
    exception_reason: Optional[str] = Field(None, max_length=2000)
    expected_version: int = Field(..., ge=1)


class ManuscriptProcess(BaseModel):
    evidence: str = Field(..., min_length=1, max_length=2000)
    remark: Optional[str] = Field(None, max_length=2000)
    pass_decision: bool = True
    exception_reason: Optional[str] = Field(None, max_length=2000)
    expected_version: int = Field(..., ge=1)


class ManuscriptReview(BaseModel):
    evidence: str = Field(..., min_length=1, max_length=2000)
    remark: Optional[str] = Field(None, max_length=2000)
    pass_decision: bool = True
    exception_reason: Optional[str] = Field(None, max_length=2000)
    expected_version: int = Field(..., ge=1)


class BatchOperationItem(BaseModel):
    id: int
    expected_version: int
    evidence: Optional[str] = Field(None, max_length=2000)
    remark: Optional[str] = Field(None, max_length=2000)
    exception_reason: Optional[str] = Field(None, max_length=2000)


class BatchOperationRequest(BaseModel):
    items: List[BatchOperationItem]
    action: str = Field(..., pattern="^(correct|process|review)$")


class BatchResult(BaseModel):
    total: int
    success_count: int
    failed_count: int
    success_ids: List[int]
    failed_items: List[Dict[str, Any]]
