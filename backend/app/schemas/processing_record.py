from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class ProcessingRecordBase(BaseModel):
    inspection_id: int
    handler_id: int
    handler_role: str = Field(..., max_length=20)
    action: str = Field(..., max_length=50)
    from_status: Optional[str] = Field(None, max_length=20)
    to_status: Optional[str] = Field(None, max_length=20)
    remark: Optional[str] = None
    version: int


class ProcessingRecordCreate(ProcessingRecordBase):
    pass


class ProcessingRecordResponse(ProcessingRecordBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    processed_at: datetime


class ProcessingRecordListResponse(BaseModel):
    total: int
    items: list[ProcessingRecordResponse]
