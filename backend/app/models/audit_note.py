from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship

from app.core.database import Base


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    note_type = Column(String(20), nullable=False, comment="审核意见类型")
    content = Column(Text, nullable=False, comment="审核意见内容")
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False, comment="操作人ID")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    inspection = relationship("Inspection", back_populates="audit_notes")
    operator = relationship("User", foreign_keys=[operator_id])
