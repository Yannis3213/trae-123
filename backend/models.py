from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from database import Base


class ReviewStatus(str, enum.Enum):
    PENDING_CORRECTION = "待补正"
    UNDER_REVIEW = "复核中"
    COMPLETED = "办结"


class UrgencyStatus(str, enum.Enum):
    NORMAL = "正常"
    APPROACHING_DEADLINE = "临期"
    OVERDUE = "逾期"


class Role(str, enum.Enum):
    REGISTRAR = "素材审核登记员"
    SUPERVISOR = "素材审核主管"
    REVIEWER = "广告代理公司复核负责人"


class MaterialReviewOrder(Base):
    __tablename__ = "material_review_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True)
    title = Column(String(200))
    client_name = Column(String(100))
    ad_type = Column(String(50))
    status = Column(Enum(ReviewStatus), default=ReviewStatus.UNDER_REVIEW)
    evidence = Column(Text, default="")
    anomaly_reason = Column(Text, default="")
    deadline = Column(DateTime)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    audit_logs = relationship("AuditLog", back_populates="order", cascade="all, delete-orphan")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("material_review_orders.id"))
    action = Column(String(100))
    operator = Column(String(100))
    role = Column(String(50))
    detail = Column(Text, default="")
    previous_status = Column(String(50), default="")
    new_status = Column(String(50), default="")
    changed_fields = Column(Text, default="")
    created_at = Column(DateTime, server_default=func.now())

    order = relationship("MaterialReviewOrder", back_populates="audit_logs")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True)
    name = Column(String(100))
    role = Column(String(50))
    password = Column(String(50))
