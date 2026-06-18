from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Enum, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base
import enum


class RoleEnum(str, enum.Enum):
    WINDOW_STAFF = "window_staff"
    METER_SUPERVISOR = "meter_supervisor"
    BUSINESS_MANAGER = "business_manager"


class OrderStatusEnum(str, enum.Enum):
    DRAFT = "draft"
    PENDING_DISPATCH = "pending_dispatch"
    DISPATCHED = "dispatched"
    REPAIRING = "repairing"
    REPAIR_COMPLETED = "repair_completed"
    VISIT_COMPLETED = "visit_completed"
    PENDING_REVIEW = "pending_review"
    RETURNED = "returned"
    ARCHIVED = "archived"


class PriorityEnum(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class WarningLevelEnum(str, enum.Enum):
    NORMAL = "normal"
    APPROACHING = "approaching"
    OVERDUE = "overdue"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=False)
    hashed_password = Column(String(200), nullable=False)
    role = Column(Enum(RoleEnum), nullable=False)
    phone = Column(String(20))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    created_orders = relationship(
        "RepairOrder",
        foreign_keys="RepairOrder.created_by_id",
        back_populates="created_by"
    )
    assigned_orders = relationship(
        "RepairOrder",
        foreign_keys="RepairOrder.assigned_to_id",
        back_populates="assigned_to"
    )
    operations = relationship("OperationLog", back_populates="operator")


class RepairOrder(Base):
    __tablename__ = "repair_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(30), unique=True, index=True, nullable=False)

    status = Column(Enum(OrderStatusEnum), default=OrderStatusEnum.DRAFT, nullable=False)
    priority = Column(Enum(PriorityEnum), default=PriorityEnum.MEDIUM, nullable=False)
    warning_level = Column(Enum(WarningLevelEnum), default=WarningLevelEnum.NORMAL)

    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    assigned_to_id = Column(Integer, ForeignKey("users.id"))

    deadline = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    archived_at = Column(DateTime(timezone=True))

    report_source = Column(String(50))
    user_name = Column(String(100), nullable=False)
    user_phone = Column(String(20), nullable=False)
    user_address = Column(String(300), nullable=False)
    leak_type = Column(String(100))
    leak_location = Column(String(300))
    report_desc = Column(Text)
    report_time = Column(DateTime(timezone=True))

    dispatch_note = Column(Text)
    dispatched_at = Column(DateTime(timezone=True))
    repair_team = Column(String(100))
    repair_start_time = Column(DateTime(timezone=True))
    repair_end_time = Column(DateTime(timezone=True))
    repair_result = Column(Text)
    repair_materials = Column(Text)
    repair_cost = Column(String(50))

    visit_result = Column(String(100))
    visit_remark = Column(Text)
    visited_at = Column(DateTime(timezone=True))
    user_satisfaction = Column(Integer)

    review_note = Column(Text)
    reviewed_at = Column(DateTime(timezone=True))

    abnormal_reason = Column(Text)
    return_reason = Column(Text)

    version = Column(Integer, default=1, nullable=False)

    created_by = relationship(
        "User",
        foreign_keys=[created_by_id],
        back_populates="created_orders"
    )
    assigned_to = relationship(
        "User",
        foreign_keys=[assigned_to_id],
        back_populates="assigned_orders"
    )
    evidences = relationship("Evidence", back_populates="order", cascade="all, delete-orphan")
    operation_logs = relationship("OperationLog", back_populates="order", cascade="all, delete-orphan")


class Evidence(Base):
    __tablename__ = "evidences"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("repair_orders.id"), nullable=False)
    evidence_type = Column(String(50), nullable=False)
    file_name = Column(String(200), nullable=False)
    file_path = Column(String(500))
    file_url = Column(String(500))
    description = Column(Text)
    uploaded_by = Column(Integer, ForeignKey("users.id"))
    stage = Column(String(50))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("RepairOrder", back_populates="evidences")


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("repair_orders.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    operation = Column(String(100), nullable=False)
    stage = Column(String(50))
    old_status = Column(String(50))
    new_status = Column(String(50))
    detail = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("RepairOrder", back_populates="operation_logs")
    operator = relationship("User", back_populates="operations")
