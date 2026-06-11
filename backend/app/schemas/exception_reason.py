from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class ExceptionReasonBase(BaseModel):
    inspection_id: int
    exception_type: str = Field(..., max_length=20, description="缺料/逾期/状态冲突/退回补正")
    description: str
    reported_by: int
    resolved: bool = False
    resolver_id: Optional[int] = None


class ExceptionReasonCreate(ExceptionReasonBase):
    pass


class ExceptionReasonUpdate(BaseModel):
    resolved: Optional[bool] = None
    resolver_id: Optional[int] = None


class ExceptionReasonResponse(ExceptionReasonBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    resolved_at: Optional[datetime] = None


class ExceptionReasonListResponse(BaseModel):
    total: int
    items: list[ExceptionReasonResponse]
