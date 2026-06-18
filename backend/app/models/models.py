from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    password = Column(String(128), nullable=False)
    full_name = Column(String(64), nullable=False)
    role = Column(String(32), nullable=False)
    department = Column(String(128), default="")
    created_at = Column(DateTime, default=datetime.now)


class VerificationOrder(Base):
    __tablename__ = "verification_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(32), unique=True, nullable=False, index=True)
    client_name = Column(String(64), nullable=False)
    client_account = Column(String(32), nullable=False)
    exception_type = Column(String(64), nullable=False)
    exception_reason = Column(Text, default="")
    status = Column(String(32), nullable=False, default="待派发")
    evidence = Column(Text, default="")
    registrar_remark = Column(Text, default="")
    supervisor_remark = Column(Text, default="")
    manager_remark = Column(Text, default="")

    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    registrar_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    supervisor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    manager_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    current_handler_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.now)
    deadline_at = Column(DateTime, nullable=False)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

    creator = relationship("User", foreign_keys=[created_by])
    registrar = relationship("User", foreign_keys=[registrar_id])
    supervisor = relationship("User", foreign_keys=[supervisor_id])
    manager = relationship("User", foreign_keys=[manager_id])
    current_handler = relationship("User", foreign_keys=[current_handler_id])

    audit_logs = relationship("AuditLog", back_populates="order", cascade="all, delete-orphan")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("verification_orders.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    operator_name = Column(String(64), default="")
    operator_role = Column(String(32), default="")
    action = Column(String(64), nullable=False)
    from_status = Column(String(32), default="")
    to_status = Column(String(32), default="")
    remark = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.now)

    order = relationship("VerificationOrder", back_populates="audit_logs")
    operator = relationship("User", foreign_keys=[operator_id])
