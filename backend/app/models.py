import datetime
from enum import Enum as PyEnum
from sqlalchemy import (
    Column, Integer, String, Text, DateTime, ForeignKey, Boolean, Enum, Float, JSON
)
from sqlalchemy.orm import relationship
from .database import Base


class RoleEnum(PyEnum):
    RECRUITER = "招生顾问"
    ACADEMIC_DIRECTOR = "教务主管"
    SCHOOL_LEADER = "校务负责人"


class OrderStatus(PyEnum):
    DRAFT = "草稿"
    PENDING_ACCEPT = "待接单"
    ACCEPTED = "已接单"
    IN_USE = "使用中"
    PENDING_ACCEPTANCE = "待验收"
    ACCEPTANCE_PASSED = "验收通过"
    RETURNED = "已退回"
    REJECTED = "已拒绝"
    CANCELLED = "已取消"
    OVERDUE = "已逾期"


class WarningLevel(PyEnum):
    NORMAL = "正常"
    SOON = "临期"
    OVERDUE = "逾期"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    password_hash = Column(String(256), nullable=False)
    full_name = Column(String(64), nullable=False)
    role = Column(Enum(RoleEnum), nullable=False, index=True)
    department = Column(String(128), default="")
    phone = Column(String(32), default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.now)

    created_orders = relationship("EquipmentBorrowOrder",
                                  foreign_keys="EquipmentBorrowOrder.created_by_id",
                                  back_populates="created_by")
    processing_records = relationship("ProcessingRecord", back_populates="operator")


class Equipment(Base):
    __tablename__ = "equipments"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(128), nullable=False)
    category = Column(String(64), nullable=False, index=True)
    model = Column(String(128), default="")
    location = Column(String(128), default="")
    status = Column(String(32), default="空闲")
    total_quantity = Column(Integer, default=1)
    available_quantity = Column(Integer, default=1)
    description = Column(Text, default="")
    purchase_date = Column(DateTime)
    created_at = Column(DateTime, default=datetime.datetime.now)

    reservations = relationship("Reservation", back_populates="equipment")


class Reservation(Base):
    __tablename__ = "reservations"

    id = Column(Integer, primary_key=True, index=True)
    equipment_id = Column(Integer, ForeignKey("equipments.id"), nullable=False)
    order_id = Column(Integer, ForeignKey("borrow_orders.id"), nullable=False, index=True)
    reserved_quantity = Column(Integer, default=1)
    reserve_start = Column(DateTime, nullable=False)
    reserve_end = Column(DateTime, nullable=False)
    actual_start = Column(DateTime)
    actual_end = Column(DateTime)
    remarks = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.datetime.now)

    equipment = relationship("Equipment", back_populates="reservations")
    order = relationship("EquipmentBorrowOrder", back_populates="reservations")


class EquipmentBorrowOrder(Base):
    __tablename__ = "borrow_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(64), unique=True, nullable=False, index=True)
    title = Column(String(256), nullable=False)
    borrower_class = Column(String(128), nullable=False)
    borrower_name = Column(String(64), nullable=False)
    borrower_phone = Column(String(32), default="")
    equipment_name = Column(String(128), nullable=False)
    equipment_model = Column(String(128), default="")
    quantity = Column(Integer, default=1)
    expected_start = Column(DateTime, nullable=False)
    expected_end = Column(DateTime, nullable=False)
    purpose = Column(Text, nullable=False)
    evidence_urls = Column(JSON, default=list)
    status = Column(Enum(OrderStatus), nullable=False, default=OrderStatus.PENDING_ACCEPT, index=True)
    version = Column(Integer, default=1, nullable=False)

    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    current_handler_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.datetime.now, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.now, onupdate=datetime.datetime.now)

    rectification_reason = Column(Text, default="")
    return_opinion = Column(Text, default="")
    acceptance_comment = Column(Text, default="")
    warning_level = Column(Enum(WarningLevel), default=WarningLevel.NORMAL, index=True)
    is_overdue_pushed = Column(Boolean, default=False)

    created_by = relationship("User", foreign_keys=[created_by_id],
                              back_populates="created_orders")
    current_handler = relationship("User", foreign_keys=[current_handler_id])
    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="order", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="order", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="order", cascade="all, delete-orphan")
    loss_records = relationship("LossRecord", back_populates="order", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("borrow_orders.id"), nullable=False, index=True)
    file_name = Column(String(256), nullable=False)
    file_path = Column(String(512), default="")
    file_url = Column(String(512), default="")
    file_type = Column(String(32), default="")
    file_size = Column(Integer, default=0)
    uploaded_by_id = Column(Integer, ForeignKey("users.id"))
    uploaded_at = Column(DateTime, default=datetime.datetime.now)
    evidence_type = Column(String(64), default="")

    order = relationship("EquipmentBorrowOrder", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("borrow_orders.id"), nullable=False, index=True)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(64), nullable=False, index=True)
    from_status = Column(Enum(OrderStatus))
    to_status = Column(Enum(OrderStatus))
    comment = Column(Text, default="")
    version = Column(Integer, default=1)
    processed_at = Column(DateTime, default=datetime.datetime.now, index=True)
    evidence_required = Column(Boolean, default=False)
    evidence_provided = Column(Boolean, default=True)
    rectification_checked = Column(Boolean, default=False)
    previous_result_checked = Column(Boolean, default=False)

    order = relationship("EquipmentBorrowOrder", back_populates="processing_records")
    operator = relationship("User", back_populates="processing_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("borrow_orders.id"), nullable=False, index=True)
    note_type = Column(String(64), nullable=False, index=True)
    content = Column(Text, nullable=False)
    detail = Column(JSON, default=dict)
    created_by = Column(String(128), default="系统")
    created_at = Column(DateTime, default=datetime.datetime.now, index=True)

    order = relationship("EquipmentBorrowOrder", back_populates="audit_notes")


class LossRecord(Base):
    __tablename__ = "loss_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("borrow_orders.id"), nullable=False, index=True)
    equipment_name = Column(String(128), nullable=False)
    loss_type = Column(String(64), nullable=False)
    loss_description = Column(Text, nullable=False)
    loss_level = Column(String(32), default="一般")
    quantity = Column(Integer, default=1)
    estimated_value = Column(Float, default=0.0)
    handler_comment = Column(Text, default="")
    registered_by_id = Column(Integer, ForeignKey("users.id"))
    registered_at = Column(DateTime, default=datetime.datetime.now)

    order = relationship("EquipmentBorrowOrder", back_populates="loss_records")
