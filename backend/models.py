import enum
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, DateTime, Text, Enum, ForeignKey, Boolean,
    JSON
)
from sqlalchemy.orm import relationship
from database import Base


class BillStatus(str, enum.Enum):
    PENDING_CORRECTION = "pending_correction"
    PROCESSING = "processing"
    UNDER_REVIEW = "under_review"
    COMPLETED = "completed"
    REJECTED = "rejected"


class DueStatus(str, enum.Enum):
    NORMAL = "normal"
    APPROACHING = "approaching"
    OVERDUE = "overdue"


class BillType(str, enum.Enum):
    RENT = "rent"
    UTILITY = "utility"
    PENALTY = "penalty"
    OTHER = "other"


class Role(str, enum.Enum):
    RENTAL_SPECIALIST = "rental_specialist"
    MAINTENANCE_COORDINATOR = "maintenance_coordinator"
    STORE_MANAGER = "store_manager"


class RentBill(Base):
    __tablename__ = "rent_bills"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bill_no = Column(String(64), unique=True, nullable=False)
    tenant_name = Column(String(128), nullable=False)
    room_no = Column(String(64), nullable=False)
    bill_type = Column(Enum(BillType), nullable=False, default=BillType.RENT)
    amount = Column(Float, nullable=False, default=0.0)
    period_start = Column(String(32), nullable=False)
    period_end = Column(String(32), nullable=False)
    due_date = Column(String(32), nullable=False)
    status = Column(Enum(BillStatus), nullable=False, default=BillStatus.PENDING_CORRECTION)
    due_status = Column(Enum(DueStatus), nullable=False, default=DueStatus.NORMAL)
    current_handler = Column(String(64), nullable=True)
    current_handler_role = Column(Enum(Role), nullable=True)
    version = Column(Integer, nullable=False, default=1)
    evidence_contract = Column(Boolean, nullable=False, default=False)
    evidence_payment = Column(Boolean, nullable=False, default=False)
    evidence_receipt = Column(Boolean, nullable=False, default=False)
    evidence_identity = Column(Boolean, nullable=False, default=False)
    anomaly_reason = Column(Text, nullable=True)
    node_deadline = Column(DateTime, nullable=True)
    entered_status_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    timeout_responsible = Column(String(64), nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    attachments = relationship("Attachment", back_populates="bill", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="bill", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="bill", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bill_id = Column(Integer, ForeignKey("rent_bills.id"), nullable=False)
    filename = Column(String(256), nullable=False)
    file_type = Column(String(64), nullable=False)
    evidence_type = Column(String(64), nullable=True)
    uploaded_by = Column(String(64), nullable=True)
    uploaded_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    bill = relationship("RentBill", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bill_id = Column(Integer, ForeignKey("rent_bills.id"), nullable=False)
    handler_name = Column(String(64), nullable=False)
    handler_role = Column(Enum(Role), nullable=False)
    action = Column(String(64), nullable=False)
    from_status = Column(Enum(BillStatus), nullable=True)
    to_status = Column(Enum(BillStatus), nullable=True)
    remark = Column(Text, nullable=True)
    anomaly_reason = Column(Text, nullable=True)
    version_at_action = Column(Integer, nullable=False)
    node_deadline = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    bill = relationship("RentBill", back_populates="processing_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bill_id = Column(Integer, ForeignKey("rent_bills.id"), nullable=False)
    author_name = Column(String(64), nullable=False)
    author_role = Column(Enum(Role), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    bill = relationship("RentBill", back_populates="audit_notes")


class DemoUser(Base):
    __tablename__ = "demo_users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(64), unique=True, nullable=False)
    password = Column(String(128), nullable=False)
    display_name = Column(String(128), nullable=False)
    role = Column(Enum(Role), nullable=False)
