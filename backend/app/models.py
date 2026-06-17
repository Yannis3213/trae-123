from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password = Column(String)
    role = Column(String)
    name = Column(String)


class TestDriveApplication(Base):
    __tablename__ = "test_drive_applications"

    id = Column(String, primary_key=True, index=True)
    customer_name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    id_card = Column(String, nullable=False)
    car_model = Column(String, nullable=False)
    test_drive_date = Column(String, nullable=False)
    test_drive_time = Column(String, nullable=False)
    status = Column(String, nullable=False, default="pending_review")
    created_by = Column(String, nullable=False)
    created_at = Column(String, default=lambda: datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.now().isoformat())
    version = Column(Integer, default=1)
    exception_reason = Column(String, nullable=True)
    rectification_note = Column(String, nullable=True)

    evidences = relationship("Evidence", back_populates="application", cascade="all, delete-orphan")
    process_records = relationship("ProcessRecord", back_populates="application", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="application", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="application", cascade="all, delete-orphan")


class Evidence(Base):
    __tablename__ = "evidences"

    id = Column(String, primary_key=True, index=True)
    application_id = Column(String, ForeignKey("test_drive_applications.id"))
    type = Column(String, nullable=False)
    name = Column(String, nullable=False)
    url = Column(String, nullable=False)
    uploaded_at = Column(String, default=lambda: datetime.now().isoformat())

    application = relationship("TestDriveApplication", back_populates="evidences")


class ProcessRecord(Base):
    __tablename__ = "process_records"

    id = Column(String, primary_key=True, index=True)
    application_id = Column(String, ForeignKey("test_drive_applications.id"))
    operator = Column(String, nullable=False)
    operator_role = Column(String, nullable=False)
    action = Column(String, nullable=False)
    from_status = Column(String, nullable=True)
    to_status = Column(String, nullable=True)
    remark = Column(Text, nullable=True)
    created_at = Column(String, default=lambda: datetime.now().isoformat())

    application = relationship("TestDriveApplication", back_populates="process_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(String, primary_key=True, index=True)
    application_id = Column(String, ForeignKey("test_drive_applications.id"))
    author = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(String, default=lambda: datetime.now().isoformat())

    application = relationship("TestDriveApplication", back_populates="audit_notes")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(String, primary_key=True, index=True)
    application_id = Column(String, ForeignKey("test_drive_applications.id"))
    reason_code = Column(String, nullable=False)
    reason_detail = Column(Text, nullable=False)
    reported_by = Column(String, nullable=False)
    created_at = Column(String, default=lambda: datetime.now().isoformat())

    application = relationship("TestDriveApplication", back_populates="exception_reasons")
