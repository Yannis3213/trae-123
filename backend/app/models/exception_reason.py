from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship

from app.core.database import Base


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    exception_type = Column(String(20), nullable=False, comment="缺料/逾期/状态冲突/退回补正")
    description = Column(Text, nullable=False, comment="异常描述")
    reported_by = Column(Integer, ForeignKey("users.id"), nullable=False, comment="上报人ID")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    resolved = Column(Boolean, default=False, nullable=False, comment="是否已解决")
    resolved_at = Column(DateTime, nullable=True, comment="解决时间")
    resolver_id = Column(Integer, ForeignKey("users.id"), nullable=True, comment="解决人ID")

    inspection = relationship("Inspection", back_populates="exception_reasons")
    reporter = relationship("User", foreign_keys=[reported_by])
    resolver = relationship("User", foreign_keys=[resolver_id])
