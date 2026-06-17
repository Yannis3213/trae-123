from __future__ import annotations

from datetime import datetime
from enum import Enum as PyEnum

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey,
    Enum,
    Boolean,
)
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class OrderStatus(str, PyEnum):
    DRAFT = "草稿"
    PENDING_CORRECTION = "待补正"
    PENDING_PROCESS = "待办理"
    PENDING_REVIEW = "待复核"
    ARCHIVED = "已归档"
    RETURNED = "已退回"


class AfterSaleType(str, PyEnum):
    OUT_OF_STOCK_REPLACE = "缺货替换"
    REFUND = "退款申请"
    CUSTOMER_SERVICE_FOLLOWUP = "客服回访"


class UserRole(str, PyEnum):
    HEAD_OF_OPERATIONS = "团长运营"
    FULFILLMENT_SPECIALIST = "履约专员"
    CITY_MANAGER = "城市经理"
    AFTER_SALE_REGISTRAR = "售后登记员"
    AFTER_SALE_SUPERVISOR = "售后审核主管"
    PLATFORM_REVIEWER = "社区团购平台复核负责人"


class ExceptionType(str, PyEnum):
    MISSING_MATERIALS = "缺材料"
    OVERDUE = "逾期"
    RETURNED = "退回"
    CONFLICT = "并发冲突"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    name = Column(String(50), nullable=False)
    role = Column(Enum(UserRole), nullable=False)
    password = Column(String(100), nullable=False, default="123456")


class AfterSaleOrder(Base):
    __tablename__ = "after_sale_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, nullable=False)
    title = Column(String(200), nullable=False)
    type = Column(Enum(AfterSaleType), nullable=False)
    status = Column(Enum(OrderStatus), nullable=False, default=OrderStatus.DRAFT)
    community_name = Column(String(100), nullable=False)
    group_leader = Column(String(50), nullable=False)
    customer_name = Column(String(50), nullable=False)
    customer_phone = Column(String(20), nullable=False)
    amount = Column(String(20), default="0")
    description = Column(Text, default="")

    has_customer_service_evidence = Column(Boolean, default=False)
    customer_service_note = Column(Text, default="")
    missing_materials_reason = Column(Text, default="")

    current_handler = Column(String(50), default="")
    version = Column(Integer, default=1)

    created_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    deadline_at = Column(DateTime, nullable=True)

    fulfillment_verified = Column(Boolean, default=False)
    city_manager_confirmed = Column(Boolean, default=False)

    audit_trails = relationship("AuditTrail", back_populates="order", cascade="all, delete-orphan")


class AuditTrail(Base):
    __tablename__ = "audit_trails"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("after_sale_orders.id"), nullable=False)
    action = Column(String(100), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(Enum(UserRole), nullable=False)
    remark = Column(Text, default="")
    from_status = Column(Enum(OrderStatus), nullable=True)
    to_status = Column(Enum(OrderStatus), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("AfterSaleOrder", back_populates="audit_trails")
