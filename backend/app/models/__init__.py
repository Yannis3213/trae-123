from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, Text, Float, ForeignKey
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    role = Column(String(20), nullable=False)
    name = Column(String(100), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class ClaimCase(Base):
    __tablename__ = "claim_cases"

    id = Column(Integer, primary_key=True, index=True)
    case_no = Column(String(50), unique=True, nullable=False)
    title = Column(String(200), nullable=False)
    customer_name = Column(String(100), nullable=False)
    insurance_type = Column(String(50), nullable=False)
    claim_amount = Column(Float, nullable=False)
    priority = Column(String(20), default="medium")
    deadline = Column(DateTime)
    status = Column(String(30), default="PENDING_SUPPLEMENT")
    current_handler = Column(String(50))
    registrar = Column(String(50), nullable=False)
    auditor = Column(String(50))
    reviewer = Column(String(50))
    version = Column(Integer, default=1)
    report_time = Column(DateTime)
    report_content = Column(Text)
    supplement_notes = Column(Text)
    payout_amount = Column(Float)
    payout_time = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    attachments = relationship("Attachment", back_populates="claim_case", cascade="all, delete-orphan")
    process_records = relationship("ProcessRecord", back_populates="claim_case", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="claim_case", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="claim_case", cascade="all, delete-orphan")


class BatchOperation(Base):
    __tablename__ = "batch_operations"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, nullable=False)
    action = Column(String(30), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(20), nullable=False)
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    remark = Column(Text)
    file_summary = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    attachments = relationship("Attachment", back_populates="batch")
    process_records = relationship("ProcessRecord", back_populates="batch")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("claim_cases.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("batch_operations.id"))
    file_name = Column(String(200), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    uploaded_by = Column(String(50), nullable=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    evidence_type = Column(String(20), nullable=False)

    claim_case = relationship("ClaimCase", back_populates="attachments")
    batch = relationship("BatchOperation", back_populates="attachments")


class ProcessRecord(Base):
    __tablename__ = "process_records"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("claim_cases.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("batch_operations.id"))
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(20), nullable=False)
    action = Column(String(50), nullable=False)
    from_status = Column(String(30))
    to_status = Column(String(30))
    remark = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    version = Column(Integer)

    claim_case = relationship("ClaimCase", back_populates="process_records")
    batch = relationship("BatchOperation", back_populates="process_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("claim_cases.id"), nullable=False)
    operator = Column(String(50), nullable=False)
    note = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    claim_case = relationship("ClaimCase", back_populates="audit_notes")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("claim_cases.id"), nullable=False)
    type = Column(String(30), nullable=False)
    reason = Column(Text, nullable=False)
    operator = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    claim_case = relationship("ClaimCase", back_populates="exception_reasons")
