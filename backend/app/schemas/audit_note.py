from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class AuditNoteBase(BaseModel):
    inspection_id: int
    note_type: str = Field("normal", max_length=20)
    content: str
    operator_id: int


class AuditNoteCreate(BaseModel):
    inspection_id: int
    content: str
    is_internal: bool = False


class AuditNoteResponse(AuditNoteBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class AuditNoteListResponse(BaseModel):
    total: int
    items: list[AuditNoteResponse]
