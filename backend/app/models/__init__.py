from sqlalchemy import (
    Column, Integer, String, DateTime, Boolean, ForeignKey, Text,
    Date, Time, JSON, Float, BigInteger
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from datetime import datetime, date

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    real_name = Column(String(50), nullable=False)
    role = Column(String(30), nullable=False)

    department = Column(String(100))
    phone = Column(String(20))
    email = Column(String(100))

    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    created_appointments = relationship(
        "VisitorAppointment",
        foreign_keys="VisitorAppointment.created_by",
        back_populates="creator_user"
    )
    handled_records = relationship(
        "ProcessingRecord",
        foreign_keys="ProcessingRecord.handler_id",
        back_populates="handler"
    )


class VisitorAppointment(Base):
    __tablename__ = "visitor_appointments"

    id = Column(Integer, primary_key=True, index=True)
    appointment_no = Column(String(50), unique=True, nullable=False, index=True)
    batch_no = Column(String(50), index=True)
    import_source = Column(String(50))

    visitor_name = Column(String(50), nullable=False)
    visitor_phone = Column(String(20), nullable=False)
    visitor_id_card = Column(String(30))
    visitor_company = Column(String(100))

    host_department = Column(String(100), nullable=False)
    host_name = Column(String(50), nullable=False)
    host_phone = Column(String(20))

    visit_date = Column(Date, nullable=False)
    visit_start_time = Column(Time, nullable=False)
    visit_end_time = Column(Time, nullable=False)
    visit_reason = Column(String(255), nullable=False)

    visit_area = Column(String(100))
    visitor_count = Column(Integer, default=1)
    vehicle_info = Column(String(100))
    carry_items = Column(String(255))

    status = Column(String(30), nullable=False, default="DRAFT", index=True)
    version = Column(Integer, default=1, nullable=False)
    is_overdue = Column(Boolean, default=False)

    reception_confirm_status = Column(String(30), default="PENDING")
    departure_archive_status = Column(String(30), default="PENDING")

    deadline = Column(DateTime)
    current_handler_role = Column(String(30))
    current_handler_id = Column(Integer)

    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    creator_user = relationship(
        "User",
        foreign_keys=[created_by],
        back_populates="created_appointments"
    )
    attachments = relationship("Attachment", back_populates="appointment", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="appointment", cascade="all, delete-orphan")
    audit_remarks = relationship("AuditRemark", back_populates="appointment", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="appointment", cascade="all, delete-orphan")
    ledger_records = relationship("VisitorLedger", back_populates="appointment")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    appointment_id = Column(Integer, ForeignKey("visitor_appointments.id"), nullable=False)

    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(BigInteger)
    evidence_type = Column(String(50), nullable=False)

    uploader_id = Column(Integer, ForeignKey("users.id"))
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())

    is_required = Column(Boolean, default=True)
    is_valid = Column(Boolean, default=True)

    appointment = relationship("VisitorAppointment", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    appointment_id = Column(Integer, ForeignKey("visitor_appointments.id"), nullable=False)

    operation = Column(String(50), nullable=False)
    from_status = Column(String(30))
    to_status = Column(String(30))
    handler_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    handler_role = Column(String(30), nullable=False)
    handler_name = Column(String(50), nullable=False)

    remark = Column(Text)
    evidence = Column(JSON)
    version = Column(Integer, default=1)

    batch_no = Column(String(50), index=True)
    import_source = Column(String(50))
    batch_diff = Column(Text)
    failure_reason = Column(Text)
    is_batch = Column(Boolean, default=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    appointment = relationship("VisitorAppointment", back_populates="processing_records")
    handler = relationship("User", foreign_keys=[handler_id], back_populates="handled_records")


class AuditRemark(Base):
    __tablename__ = "audit_remarks"

    id = Column(Integer, primary_key=True, index=True)
    appointment_id = Column(Integer, ForeignKey("visitor_appointments.id"), nullable=False)

    remark = Column(Text, nullable=False)
    status_label = Column(String(30), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"))
    operator_name = Column(String(50))
    operator_role = Column(String(30))

    batch_no = Column(String(50), index=True)
    import_source = Column(String(50))
    batch_diff = Column(Text)
    failure_reason = Column(Text)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    appointment = relationship("VisitorAppointment", back_populates="audit_remarks")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True)
    appointment_id = Column(Integer, ForeignKey("visitor_appointments.id"), nullable=False)

    exception_type = Column(String(50), nullable=False)
    reason = Column(Text, nullable=False)
    correction_advice = Column(Text)
    requester_role = Column(String(30))

    reporter_id = Column(Integer, ForeignKey("users.id"))
    reporter_name = Column(String(50))
    reporter_role = Column(String(30))

    is_resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime(timezone=True))
    resolved_by = Column(Integer)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    appointment = relationship("VisitorAppointment", back_populates="exception_reasons")


class BatchImportRecord(Base):
    __tablename__ = "batch_import_records"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, nullable=False, index=True)
    import_source = Column(String(50), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_hash = Column(String(64))

    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)

    import_result = Column(JSON)

    importer_id = Column(Integer, ForeignKey("users.id"))
    importer_name = Column(String(50))
    importer_role = Column(String(30))

    created_at = Column(DateTime(timezone=True), server_default=func.now())


class VisitorLedger(Base):
    __tablename__ = "visitor_ledgers"

    id = Column(Integer, primary_key=True, index=True)
    appointment_id = Column(Integer, ForeignKey("visitor_appointments.id"), nullable=False)
    appointment_no = Column(String(50), nullable=False, index=True)

    visitor_name = Column(String(50), nullable=False)
    visitor_phone = Column(String(20), nullable=False)
    host_department = Column(String(100))
    visit_date = Column(Date)
    visit_start_time = Column(Time)
    visit_end_time = Column(Time)
    visit_reason = Column(String(255))

    final_status = Column(String(30))
    processing_result = Column(String(255))
    reception_confirm_status = Column(String(30))
    departure_archive_status = Column(String(30))

    batch_no = Column(String(50), index=True)
    import_source = Column(String(50))
    batch_diff = Column(Text)
    failure_reason = Column(Text)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    appointment = relationship("VisitorAppointment", back_populates="ledger_records")
