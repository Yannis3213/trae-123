from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Enum
from sqlalchemy.orm import relationship
from database import Base
import enum
from datetime import datetime


class RoleEnum(str, enum.Enum):
    SERVICE_ADVISOR = "service_advisor"
    TECHNICIAN = "technician"
    SERVICE_MANAGER = "service_manager"


class WorkOrderStatus(str, enum.Enum):
    DRAFT = "草稿"
    PENDING_REVIEW = "待复核"
    ARCHIVED = "已归档"


class PriorityEnum(str, enum.Enum):
    LOW = "低"
    MEDIUM = "中"
    HIGH = "高"
    URGENT = "紧急"


class AbnormalType(str, enum.Enum):
    NORMAL = "顺利办结"
    MATERIAL_SHORTAGE = "缺料"
    OVERTIME = "超时"
    RETURN_FOR_CORRECTION = "退回补正"
    STATUS_CONFLICT = "状态冲突"


class AppealStatus(str, enum.Enum):
    SUBMITTED = "提交"
    ACCEPTED = "受理"
    REJECTED = "驳回补正"
    RESUBMITTED = "再次提交"
    RESOLVED = "已解决"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(Enum(RoleEnum), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    work_orders_created = relationship("WorkOrder", foreign_keys="WorkOrder.created_by_id", back_populates="created_by")
    work_orders_assigned = relationship("WorkOrder", foreign_keys="WorkOrder.assigned_to_id", back_populates="assigned_to")
    operations = relationship("OperationLog", back_populates="user")
    appeals = relationship("Appeal", back_populates="user")


class WorkOrder(Base):
    __tablename__ = "work_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    status = Column(Enum(WorkOrderStatus), default=WorkOrderStatus.DRAFT, nullable=False)
    priority = Column(Enum(PriorityEnum), default=PriorityEnum.MEDIUM, nullable=False)
    abnormal_type = Column(Enum(AbnormalType), default=AbnormalType.NORMAL, nullable=False)
    abnormal_reason = Column(Text)
    plate_number = Column(String(20), nullable=False)
    vehicle_model = Column(String(100), nullable=False)
    customer_name = Column(String(100), nullable=False)
    customer_phone = Column(String(20), nullable=False)
    mileage = Column(Integer)

    appointment_time = Column(DateTime)
    actual_arrival_time = Column(DateTime)
    assigned_time = Column(DateTime)
    repair_start_time = Column(DateTime)
    repair_end_time = Column(DateTime)
    delivery_time = Column(DateTime)
    follow_up_time = Column(DateTime)
    deadline = Column(DateTime, nullable=False)

    fault_description = Column(Text)
    repair_content = Column(Text)
    parts_used = Column(Text)
    labor_hours = Column(Integer, default=0)
    evidence = Column(Text)
    review_comment = Column(Text)
    follow_up_result = Column(Text)

    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    assigned_to_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    created_by = relationship("User", foreign_keys=[created_by_id], back_populates="work_orders_created")
    assigned_to = relationship("User", foreign_keys=[assigned_to_id], back_populates="work_orders_assigned")
    operations = relationship("OperationLog", back_populates="work_order", cascade="all, delete-orphan")
    appeals = relationship("Appeal", back_populates="work_order", cascade="all, delete-orphan")


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    old_status = Column(String(50))
    new_status = Column(String(50))
    details = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    work_order = relationship("WorkOrder", back_populates="operations")
    user = relationship("User", back_populates="operations")


class Appeal(Base):
    __tablename__ = "appeals"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(Enum(AppealStatus), default=AppealStatus.SUBMITTED, nullable=False)
    appeal_type = Column(Enum(AbnormalType), nullable=False)
    reason = Column(Text, nullable=False)
    handler_comment = Column(Text)
    correction_content = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    work_order = relationship("WorkOrder", back_populates="appeals")
    user = relationship("User", back_populates="appeals")
