from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    name = Column(String(50), nullable=False)
    role = Column(String(30), nullable=False)
    department = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)


class MedicalRecord(Base):
    __tablename__ = "medical_records"

    id = Column(Integer, primary_key=True, index=True)
    record_no = Column(String(50), unique=True, index=True, nullable=False)
    patient_name = Column(String(50), nullable=False)
    gender = Column(String(10))
    age = Column(Integer)
    department = Column(String(100), nullable=False)
    admitting_diagnosis = Column(String(200))
    discharge_diagnosis = Column(String(200))
    admission_date = Column(DateTime)
    discharge_date = Column(DateTime)
    attending_doctor = Column(String(50))

    status = Column(String(30), nullable=False, default="DRAFT")
    current_handler = Column(String(50))
    version = Column(Integer, default=1)

    qc_deadline = Column(DateTime)
    rectification_deadline = Column(DateTime)

    qc_opinion = Column(Text)
    qc_doctor = Column(String(50))
    qc_time = Column(DateTime)

    rectification_notice = Column(Text)
    notice_time = Column(DateTime)

    rectification_content = Column(Text)
    rectification_submit_time = Column(DateTime)
    rectification_department = Column(String(50))

    review_opinion = Column(Text)
    reviewer = Column(String(50))
    review_time = Column(DateTime)
    is_filed = Column(Boolean, default=False)
    filed_time = Column(DateTime)

    last_reject_reason = Column(Text)
    reject_count = Column(Integer, default=0)

    created_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    attachments = relationship("Attachment", back_populates="record", cascade="all, delete-orphan", order_by="Attachment.created_at.desc()")
    process_logs = relationship("ProcessLog", back_populates="record", cascade="all, delete-orphan", order_by="ProcessLog.created_at.desc()")
    audit_logs = relationship("AuditLog", back_populates="record", cascade="all, delete-orphan", order_by="AuditLog.created_at.desc()")
    exceptions = relationship("ExceptionRecord", back_populates="record", cascade="all, delete-orphan", order_by="ExceptionRecord.created_at.desc()")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    record_id = Column(Integer, ForeignKey("medical_records.id"), nullable=False)
    file_name = Column(String(200), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    category = Column(String(50))
    uploaded_by = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)

    record = relationship("MedicalRecord", back_populates="attachments")


class ProcessLog(Base):
    __tablename__ = "process_logs"

    id = Column(Integer, primary_key=True, index=True)
    record_id = Column(Integer, ForeignKey("medical_records.id"), nullable=False)
    action = Column(String(50), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(30))
    from_status = Column(String(30))
    to_status = Column(String(30))
    remark = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    record = relationship("MedicalRecord", back_populates="process_logs")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    record_id = Column(Integer, ForeignKey("medical_records.id"), nullable=False)
    operation = Column(String(50), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(30))
    before_status = Column(String(30))
    after_status = Column(String(30))
    before_version = Column(Integer)
    after_version = Column(Integer)
    fail_reason = Column(Text)
    ip_address = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)

    record = relationship("MedicalRecord", back_populates="audit_logs")


class ExceptionRecord(Base):
    __tablename__ = "exception_records"

    id = Column(Integer, primary_key=True, index=True)
    record_id = Column(Integer, ForeignKey("medical_records.id"), nullable=False)
    exception_type = Column(String(50), nullable=False)
    description = Column(Text, nullable=False)
    responsible_person = Column(String(50))
    is_resolved = Column(Boolean, default=False)
    resolved_by = Column(String(50))
    resolved_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)

    record = relationship("MedicalRecord", back_populates="exceptions")
