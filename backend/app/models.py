from datetime import datetime, date
from enum import Enum as PyEnum
from sqlalchemy import Column, Integer, String, DateTime, Date, ForeignKey, Text, Boolean, Enum, Float
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.sql import func

Base = declarative_base()


class Role(str, PyEnum):
    WAREHOUSE_KEEPER = "warehouse_keeper"
    TEMP_CONTROL_SUPERVISOR = "temp_control_supervisor"
    WAREHOUSE_MANAGER = "warehouse_manager"


class OrderStatus(str, PyEnum):
    PENDING_ASSIGNMENT = "待派发"
    PROCESSING = "处理中"
    CLOSED = "已关闭"


class Priority(str, PyEnum):
    HIGH = "高"
    MEDIUM = "中"
    LOW = "低"


class WarningLevel(str, PyEnum):
    NORMAL = "正常"
    NEAR_EXPIRY = "临期"
    OVERDUE = "逾期"


class ProcessingNode(str, PyEnum):
    OUTBOUND_REVIEW = "出库复核"
    LOADING_HANDOVER = "装车交接"
    RECEIPT_WRITEBACK = "签收回写"


class ExceptionTag(str, PyEnum):
    MISSING_DOCUMENTS = "缺材料"
    OVERDUE = "超时逾期"
    RETURN_CORRECTION = "退回补正"
    STATUS_CONFLICT = "状态冲突"
    TEMPERATURE_ABNORMAL = "温控异常"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(Enum(Role), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ColdChainOutboundOrder(Base):
    __tablename__ = "cold_chain_outbound_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    customer_name = Column(String(100), nullable=False)
    product_name = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=False)
    temperature_requirement = Column(String(50), nullable=False)
    priority = Column(Enum(Priority), default=Priority.MEDIUM)
    status = Column(Enum(OrderStatus), default=OrderStatus.PENDING_ASSIGNMENT)
    current_node = Column(Enum(ProcessingNode), default=ProcessingNode.OUTBOUND_REVIEW)

    responsible_person = Column(String(100), nullable=False)
    current_handler = Column(String(100))
    deadline = Column(Date, nullable=False)

    exception_tag = Column(Enum(ExceptionTag))
    exception_reason = Column(Text)

    version = Column(Integer, default=1, nullable=False)
    created_by = Column(String(100), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="order", cascade="all, delete-orphan")
    audit_remarks = relationship("AuditRemark", back_populates="order", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="order", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("cold_chain_outbound_orders.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    uploaded_by = Column(String(100), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())
    is_required = Column(Boolean, default=False)
    node = Column(Enum(ProcessingNode), nullable=False)

    order = relationship("ColdChainOutboundOrder", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("cold_chain_outbound_orders.id"), nullable=False)
    node = Column(Enum(ProcessingNode), nullable=False)
    action = Column(String(50), nullable=False)
    from_status = Column(Enum(OrderStatus))
    to_status = Column(Enum(OrderStatus))
    handler = Column(String(100), nullable=False)
    handler_role = Column(Enum(Role), nullable=False)
    result = Column(Text)
    return_reason = Column(Text)
    processing_result = Column(Text)
    exception_tag = Column(Enum(ExceptionTag))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("ColdChainOutboundOrder", back_populates="processing_records")


class AuditRemark(Base):
    __tablename__ = "audit_remarks"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("cold_chain_outbound_orders.id"), nullable=False)
    remark = Column(Text, nullable=False)
    created_by = Column(String(100), nullable=False)
    created_by_role = Column(Enum(Role))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("ColdChainOutboundOrder", back_populates="audit_remarks")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("cold_chain_outbound_orders.id"), nullable=False)
    exception_tag = Column(Enum(ExceptionTag), nullable=False)
    reason = Column(Text, nullable=False)
    node = Column(Enum(ProcessingNode), nullable=False)
    reported_by = Column(String(100), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime(timezone=True))
    resolved_by = Column(String(100))
    correction_note = Column(Text)

    order = relationship("ColdChainOutboundOrder", back_populates="exception_reasons")
