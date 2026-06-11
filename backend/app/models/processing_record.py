from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship

from app.core.database import Base


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    handler_id = Column(Integer, ForeignKey("users.id"), nullable=False, comment="处理人ID")
    handler_role = Column(String(20), nullable=False, comment="处理人角色")
    action = Column(String(50), nullable=False, comment="操作动作")
    from_status = Column(String(20), nullable=True, comment="原状态")
    to_status = Column(String(20), nullable=True, comment="目标状态")
    remark = Column(Text, nullable=True, comment="处理意见")
    processed_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    version = Column(Integer, nullable=False, comment="处理时的版本号")

    inspection = relationship("Inspection", back_populates="processing_records")
    handler = relationship("User", foreign_keys=[handler_id])
