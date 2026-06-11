from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Date
from sqlalchemy.orm import relationship

from app.core.database import Base


class Inspection(Base):
    __tablename__ = "inspections"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    plan_no = Column(String(50), unique=True, index=True, nullable=False, comment="巡检单号")
    barn_no = Column(String(50), nullable=False, index=True, comment="畜舍编号")
    title = Column(String(200), nullable=False, comment="巡检标题")
    description = Column(Text, nullable=True, comment="巡检描述")
    status = Column(String(20), nullable=False, default="draft", comment="draft/pending_verify/verifying/pending_review/archived/returned")
    result = Column(String(20), nullable=True, comment="normal/short_feed/overdue/returned")
    version = Column(Integer, default=1, nullable=False)
    due_date = Column(Date, nullable=False, comment="截止日期")
    actual_date = Column(Date, nullable=True, comment="实际处理日期")

    feeder_id = Column(Integer, ForeignKey("users.id"), nullable=False, comment="饲养员ID")
    feeder_name = Column(String(100), nullable=False, comment="饲养员姓名")
    vet_supervisor_id = Column(Integer, ForeignKey("users.id"), nullable=True, comment="兽医主管ID")
    vet_supervisor_name = Column(String(100), nullable=True, comment="兽医主管姓名")
    farm_manager_id = Column(Integer, ForeignKey("users.id"), nullable=True, comment="场长ID")
    farm_manager_name = Column(String(100), nullable=True, comment="场长姓名")

    current_handler_id = Column(Integer, ForeignKey("users.id"), nullable=True, comment="当前处理人ID")
    current_handler_name = Column(String(100), nullable=True, comment="当前处理人姓名")
    current_handler_role = Column(String(20), nullable=True, comment="当前处理人角色")

    abnormal_reason = Column(Text, nullable=True, comment="异常原因")
    abnormal_detail = Column(Text, nullable=True, comment="异常详情")

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    submitted_at = Column(DateTime, nullable=True, comment="提交时间")
    verified_at = Column(DateTime, nullable=True, comment="核验完成时间")
    reviewed_at = Column(DateTime, nullable=True, comment="复核完成时间")

    feeder = relationship("User", foreign_keys=[feeder_id], backref="inspections_as_feeder")
    vet_supervisor = relationship("User", foreign_keys=[vet_supervisor_id], backref="inspections_as_vet")
    farm_manager = relationship("User", foreign_keys=[farm_manager_id], backref="inspections_as_manager")
    current_handler = relationship("User", foreign_keys=[current_handler_id], backref="inspections_as_handler")

    attachments = relationship("Attachment", back_populates="inspection", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="inspection", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="inspection", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="inspection", cascade="all, delete-orphan")
