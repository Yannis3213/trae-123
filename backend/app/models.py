from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(String(50), nullable=False)
    department = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)

    audit_logs = relationship("AuditLog", back_populates="user")


class ProgressReport(Base):
    __tablename__ = "progress_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_no = Column(String(50), unique=True, index=True, nullable=False)
    project_name = Column(String(200), nullable=False)
    report_period = Column(String(50), nullable=False)
    construction_unit = Column(String(200))
    supervision_unit = Column(String(200))
    total_progress = Column(String(200))
    quality_status = Column(String(200))
    safety_status = Column(String(200))
    investment_status = Column(String(200))
    content = Column(Text)
    status = Column(String(50), default="pending_review", nullable=False)
    is_overdue = Column(Boolean, default=False)
    overdue_reason = Column(Text)
    anomaly_reason = Column(Text)
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    submitted_at = Column(DateTime)
    reviewed_at = Column(DateTime)
    reviewed_by = Column(Integer, ForeignKey("users.id"))
    review_comment = Column(Text)
    archived_at = Column(DateTime)
    archived_by = Column(Integer, ForeignKey("users.id"))
    archive_comment = Column(Text)
    business_line = Column(String(50), default="registration", nullable=False)

    attachments = relationship("Attachment", back_populates="report")
    audit_logs = relationship("AuditLog", back_populates="report")
    corrections = relationship("Correction", back_populates="report")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("progress_reports.id"))
    correction_id = Column(Integer, ForeignKey("corrections.id"))
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    uploaded_by = Column(Integer, ForeignKey("users.id"))
    stage = Column(String(50), default="registration")
    created_at = Column(DateTime, default=datetime.utcnow)

    report = relationship("ProgressReport", back_populates="attachments")
    correction = relationship("Correction", back_populates="attachments")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("progress_reports.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    action = Column(String(100), nullable=False)
    old_status = Column(String(50))
    new_status = Column(String(50))
    remark = Column(Text)
    ip_address = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)

    report = relationship("ProgressReport", back_populates="audit_logs")
    user = relationship("User", back_populates="audit_logs")


class Correction(Base):
    __tablename__ = "corrections"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("progress_reports.id"))
    correction_no = Column(String(50), nullable=False)
    reason = Column(Text, nullable=False)
    content = Column(Text)
    anomaly_reason = Column(Text)
    raised_by = Column(Integer, ForeignKey("users.id"))
    raised_at = Column(DateTime, default=datetime.utcnow)
    resolved_by = Column(Integer, ForeignKey("users.id"))
    resolved_at = Column(DateTime)
    resolved_content = Column(Text)
    status = Column(String(50), default="pending", nullable=False)
    stage = Column(String(50), nullable=False)

    report = relationship("ProgressReport", back_populates="corrections")
    attachments = relationship("Attachment", back_populates="correction")
