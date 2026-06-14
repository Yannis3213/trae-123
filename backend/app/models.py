from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base
import enum


class RoleEnum(str, enum.Enum):
    FABRIC_REGISTRAR = "fabric_registrar"
    FABRIC_SUPERVISOR = "fabric_supervisor"
    FACTORY_REVIEWER = "factory_reviewer"


class OrderStatusEnum(str, enum.Enum):
    PENDING_VERIFICATION = "pending_verification"
    VERIFICATION_FAILED = "verification_failed"
    VERIFICATION_COMPLETED = "verification_completed"
    SUPPLEMENT_REQUIRED = "supplement_required"


class WarningLevelEnum(str, enum.Enum):
    NORMAL = "normal"
    APPROACHING = "approaching"
    OVERDUE = "overdue"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    name = Column(String(50), nullable=False)
    role = Column(Enum(RoleEnum), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class FabricPurchaseOrder(Base):
    __tablename__ = "fabric_purchase_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    fabric_name = Column(String(100), nullable=False)
    fabric_type = Column(String(50))
    quantity = Column(Integer, nullable=False)
    unit = Column(String(20), default="米")
    supplier = Column(String(100))
    expected_date = Column(DateTime)
    actual_date = Column(DateTime)
    status = Column(Enum(OrderStatusEnum), default=OrderStatusEnum.PENDING_VERIFICATION)
    version = Column(Integer, default=1)
    current_handler = Column(String(50))
    last_handler = Column(String(50))
    last_opinion = Column(Text)
    warning_level = Column(Enum(WarningLevelEnum), default=WarningLevelEnum.NORMAL)
    deadline = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(50))

    fabric_purchase_data = Column(Text)
    arrival_inspection_data = Column(Text)
    registration_data = Column(Text)

    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="order", cascade="all, delete-orphan")
    audit_remarks = relationship("AuditRemark", back_populates="order", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="order", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("fabric_purchase_orders.id"), nullable=False)
    file_name = Column(String(200), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    category = Column(String(50))
    uploaded_by = Column(String(50))
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("FabricPurchaseOrder", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("fabric_purchase_orders.id"), nullable=False)
    action = Column(String(50), nullable=False)
    handler = Column(String(50), nullable=False)
    handler_role = Column(String(50))
    from_status = Column(String(50))
    to_status = Column(String(50))
    opinion = Column(Text)
    remark = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("FabricPurchaseOrder", back_populates="processing_records")


class AuditRemark(Base):
    __tablename__ = "audit_remarks"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("fabric_purchase_orders.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_by = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("FabricPurchaseOrder", back_populates="audit_remarks")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("fabric_purchase_orders.id"), nullable=False)
    reason_type = Column(String(50), nullable=False)
    description = Column(Text, nullable=False)
    related_module = Column(String(50))
    created_by = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)
    resolved = Column(Integer, default=0)
    resolved_at = Column(DateTime)

    order = relationship("FabricPurchaseOrder", back_populates="exception_reasons")
