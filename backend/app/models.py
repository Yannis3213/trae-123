from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, index=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    full_name = Column(String(64), nullable=False)
    role = Column(String(32), nullable=False)
    queue_role = Column(String(32), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    dispatches = relationship("DispatchOrder", back_populates="handler_user")
    audit_logs = relationship("AuditLog", back_populates="user")


class DispatchOrder(Base):
    __tablename__ = "dispatch_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(64), unique=True, index=True, nullable=False)
    student_name = Column(String(64), nullable=False)
    student_id = Column(String(32), nullable=False)
    school_name = Column(String(128), nullable=False)
    major = Column(String(64), nullable=False)
    enterprise_name = Column(String(128), nullable=False)
    position_name = Column(String(64), nullable=False)
    internship_start = Column(String(32))
    internship_end = Column(String(32))
    return_visit_evidence = Column(Text)
    return_visit_evaluation = Column(Text)
    abnormal_reason = Column(Text)

    status = Column(String(32), nullable=False, default="pending_sign")
    main_status = Column(String(32), nullable=False, default="enterprise_internship")
    current_step = Column(String(32), nullable=False, default="correct")

    version = Column(Integer, default=1)
    handler_id = Column(Integer, ForeignKey("users.id"))
    handler_user = relationship("User", back_populates="dispatches")

    batch_id = Column(Integer, ForeignKey("batches.id"))
    batch = relationship("Batch", back_populates="dispatches")

    source = Column(String(64), default="manual")
    is_duplicate = Column(Boolean, default=False)
    diff_note = Column(Text)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    audit_logs = relationship("AuditLog", back_populates="dispatch")


class Batch(Base):
    __tablename__ = "batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(64), unique=True, index=True, nullable=False)
    batch_name = Column(String(128), nullable=False)
    source = Column(String(64), default="import")
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    duplicate_count = Column(Integer, default=0)
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    remark = Column(Text)

    dispatches = relationship("DispatchOrder", back_populates="batch")
    import_records = relationship("BatchImportRecord", back_populates="batch")


class BatchImportRecord(Base):
    __tablename__ = "batch_import_records"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id"))
    batch = relationship("Batch", back_populates="import_records")
    row_index = Column(Integer)
    raw_data = Column(Text)
    status = Column(String(32))
    error_message = Column(Text)
    order_no = Column(String(64))
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    dispatch_id = Column(Integer, ForeignKey("dispatch_orders.id"))
    dispatch = relationship("DispatchOrder", back_populates="audit_logs")
    user_id = Column(Integer, ForeignKey("users.id"))
    user = relationship("User", back_populates="audit_logs")
    action = Column(String(64), nullable=False)
    action_label = Column(String(128))
    previous_status = Column(String(32))
    new_status = Column(String(32))
    previous_main_status = Column(String(32))
    new_main_status = Column(String(32))
    remark = Column(Text)
    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)
