from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class AttachmentBase(BaseModel):
    inspection_id: int
    file_name: str = Field(..., max_length=255)
    file_path: str = Field(..., max_length=500)
    file_type: Optional[str] = Field(None, max_length=50)
    file_size: Optional[int] = None
    content_type: Optional[str] = Field(None, max_length=100)
    uploader_id: int
    evidence_type: str = Field(..., max_length=20, description="登记证据/核验证据/复核证据")


class AttachmentCreate(AttachmentBase):
    pass


class AttachmentUpdate(BaseModel):
    file_name: Optional[str] = Field(None, max_length=255)
    evidence_type: Optional[str] = Field(None, max_length=20)


class AttachmentResponse(AttachmentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    uploaded_at: datetime


class AttachmentListResponse(BaseModel):
    total: int
    items: list[AttachmentResponse]
