from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    real_name = Column(String(50), nullable=False)
    role = Column(String(20), nullable=False)
    department = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)

    created_reports = relationship("TestReport", foreign_keys="TestReport.creator_id", back_populates="creator")
    assigned_reports = relationship("TestReport", foreign_keys="TestReport.current_handler_id", back_populates="current_handler")
    traces = relationship("ProcessTrace", back_populates="operator")


class TestReport(Base):
    __tablename__ = "test_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_no = Column(String(50), unique=True, index=True, nullable=False)
    project_name = Column(String(200), nullable=False)
    sample_no = Column(String(50))
    test_type = Column(String(50), nullable=False)
    test_items = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="待派发")
    priority = Column(String(10), default="normal")
    deadline = Column(DateTime)
    is_overdue = Column(Boolean, default=False)
    is_near_deadline = Column(Boolean, default=False)
    evidence_missing = Column(Boolean, default=False)
    has_correction = Column(Boolean, default=False)
    correction_count = Column(Integer, default=0)
    last_submit_hash = Column(String(64))
    fail_reason = Column(Text)
    test_data = Column(Text)
    review_data = Column(Text)
    final_evidence = Column(Text)
    remarks = Column(Text)

    creator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    current_handler_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    creator = relationship("User", foreign_keys=[creator_id], back_populates="created_reports")
    current_handler = relationship("User", foreign_keys=[current_handler_id], back_populates="assigned_reports")
    attachments = relationship("Attachment", back_populates="report", cascade="all, delete-orphan")
    traces = relationship("ProcessTrace", back_populates="report", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("test_reports.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    uploaded_by = Column(Integer, ForeignKey("users.id"))
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    description = Column(String(500))

    report = relationship("TestReport", back_populates="attachments")


class ProcessTrace(Base):
    __tablename__ = "process_traces"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("test_reports.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(50), nullable=False)
    from_status = Column(String(20))
    to_status = Column(String(20))
    stage = Column(String(20))
    remarks = Column(Text)
    fail_reason = Column(Text)
    correction_content = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    report = relationship("TestReport", back_populates="traces")
    operator = relationship("User", back_populates="traces")
