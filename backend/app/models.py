from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    Date,
    ForeignKey,
    Boolean,
    JSON,
    Float,
)
from sqlalchemy.orm import relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    full_name = Column(String(100), nullable=False)
    role = Column(String(30), nullable=False, index=True)
    phone = Column(String(20))
    department = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)

    harvest_records = relationship("HarvestRecord", back_populates="field_manager_user", foreign_keys="HarvestRecord.field_manager")
    handled_records = relationship("HarvestRecord", back_populates="agri_tech_user", foreign_keys="HarvestRecord.agri_tech")
    confirmed_records = relationship("HarvestRecord", back_populates="director_user", foreign_keys="HarvestRecord.director")


class HarvestRecord(Base):
    __tablename__ = "harvest_records"

    id = Column(Integer, primary_key=True, index=True)
    record_no = Column(String(50), unique=True, nullable=False, index=True)
    title = Column(String(200), nullable=False)
    crop_type = Column(String(100), nullable=False)
    field_name = Column(String(100), nullable=False)
    acreage = Column(Float, default=0.0)
    priority = Column(String(20), default="中", index=True)

    field_manager = Column(Integer, ForeignKey("users.id"), nullable=False)
    agri_tech = Column(Integer, ForeignKey("users.id"))
    director = Column(Integer, ForeignKey("users.id"))

    current_role = Column(String(30), default="田间管理员", index=True)
    status = Column(String(30), default="待签收", index=True)
    deadline = Column(Date, index=True)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    appointment_booked = Column(Boolean, default=False)
    appointment_verified = Column(Boolean, default=False)
    warehousing_completed = Column(Boolean, default=False)
    warehousing_verified = Column(Boolean, default=False)
    handover_completed = Column(Boolean, default=False)
    handover_verified = Column(Boolean, default=False)

    appointment_date = Column(Date)
    appointment_time = Column(String(50))
    appointment_equipment = Column(String(200))
    appointment_workers = Column(Integer, default=0)
    appointment_notes = Column(Text)

    grade_superior = Column(Float, default=0.0)
    grade_normal = Column(Float, default=0.0)
    grade_inferior = Column(Float, default=0.0)
    warehouse_no = Column(String(50))
    warehousing_notes = Column(Text)

    buyer_name = Column(String(100))
    sale_weight = Column(Float, default=0.0)
    sale_unit_price = Column(Float, default=0.0)
    handover_notes = Column(Text)

    evidence_urls = Column(JSON, default=list)

    field_manager_user = relationship("User", foreign_keys=[field_manager], back_populates="harvest_records")
    agri_tech_user = relationship("User", foreign_keys=[agri_tech], back_populates="handled_records")
    director_user = relationship("User", foreign_keys=[director], back_populates="confirmed_records")
    operation_logs = relationship("OperationLog", back_populates="harvest_record", cascade="all, delete-orphan")
    exception_logs = relationship("ExceptionLog", back_populates="harvest_record", cascade="all, delete-orphan")


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, index=True)
    harvest_record_id = Column(Integer, ForeignKey("harvest_records.id"), nullable=False, index=True)
    operator_id = Column(Integer, ForeignKey("users.id"))
    operator_name = Column(String(100), nullable=False)
    operator_role = Column(String(30), nullable=False)
    action = Column(String(50), nullable=False)
    description = Column(Text)
    evidence_urls = Column(JSON, default=list)
    resolution = Column(Text)
    exception_resolved_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    harvest_record = relationship("HarvestRecord", back_populates="operation_logs")


class ExceptionLog(Base):
    __tablename__ = "exception_logs"

    id = Column(Integer, primary_key=True, index=True)
    harvest_record_id = Column(Integer, ForeignKey("harvest_records.id"), nullable=False, index=True)
    reporter_id = Column(Integer, ForeignKey("users.id"))
    reporter_name = Column(String(100), nullable=False)
    reporter_role = Column(String(30), nullable=False)
    reason = Column(Text, nullable=False)
    stage = Column(String(50), nullable=False)
    evidence_urls = Column(JSON, default=list)
    resolved = Column(Boolean, default=False)
    resolved_by = Column(String(100))
    resolved_at = Column(DateTime)
    resolution = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    harvest_record = relationship("HarvestRecord", back_populates="exception_logs")
