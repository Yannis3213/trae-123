from sqlalchemy import Column, String, Integer, Float, DateTime, Boolean, Text, ForeignKey, CheckConstraint, Index, create_engine
from sqlalchemy.orm import declarative_base, relationship
from datetime import datetime
import uuid

Base = declarative_base()


def gen_id():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=gen_id)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)
    display_name = Column(String, nullable=False)

    orders = relationship("GroupOrder", back_populates="creator", foreign_keys="GroupOrder.created_by")
    corrections = relationship("Correction", back_populates="corrector", foreign_keys="Correction.corrected_by")
    process_records = relationship("ProcessRecord", back_populates="actor_user", foreign_keys="ProcessRecord.actor")
    attachments = relationship("Attachment", back_populates="uploader", foreign_keys="Attachment.uploaded_by")
    audit_notes = relationship("AuditNote", back_populates="author", foreign_keys="AuditNote.created_by")
    exception_reasons = relationship("ExceptionReason", back_populates="creator", foreign_keys="ExceptionReason.created_by")


class GroupOrder(Base):
    __tablename__ = "group_orders"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'approved', 'synced')", name="ck_orders_status"),
        Index("idx_orders_status", "status"),
        Index("idx_orders_created_by", "created_by"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_no = Column(String, unique=True, nullable=False)
    product_name = Column(String, nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Float, nullable=False)
    total_amount = Column(Float, nullable=False)
    community_name = Column(String, nullable=False)
    leader_name = Column(String, nullable=False)
    leader_phone = Column(String, nullable=False)
    status = Column(String, nullable=False, default="pending")
    created_by = Column(String, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    has_correction = Column(Boolean, nullable=False, default=False)

    creator = relationship("User", back_populates="orders", foreign_keys=[created_by])
    corrections = relationship("Correction", back_populates="order", cascade="all, delete-orphan")
    process_records = relationship("ProcessRecord", back_populates="order", cascade="all, delete-orphan")
    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="order", cascade="all, delete-orphan")
    exception_reasons = relationship("ExceptionReason", back_populates="order", cascade="all, delete-orphan")


class Correction(Base):
    __tablename__ = "corrections"
    __table_args__ = (
        Index("idx_corrections_order_id", "order_id"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_id = Column(String, ForeignKey("group_orders.id"), nullable=False)
    field_name = Column(String, nullable=False)
    original_value = Column(String, nullable=False)
    corrected_value = Column(String, nullable=False)
    corrected_by = Column(String, ForeignKey("users.id"), nullable=False)
    corrected_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    reason = Column(String, nullable=False)

    order = relationship("GroupOrder", back_populates="corrections")
    corrector = relationship("User", back_populates="corrections", foreign_keys=[corrected_by])


class ProcessRecord(Base):
    __tablename__ = "process_records"
    __table_args__ = (
        Index("idx_process_records_order_id", "order_id"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_id = Column(String, ForeignKey("group_orders.id"), nullable=False)
    action = Column(String, nullable=False)
    actor = Column(String, ForeignKey("users.id"), nullable=False)
    actor_role = Column(String, nullable=False)
    performed_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    remark = Column(String)

    order = relationship("GroupOrder", back_populates="process_records")
    actor_user = relationship("User", back_populates="process_records", foreign_keys=[actor])


class Attachment(Base):
    __tablename__ = "attachments"
    __table_args__ = (
        Index("idx_attachments_order_id", "order_id"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_id = Column(String, ForeignKey("group_orders.id"), nullable=False)
    file_name = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    uploaded_by = Column(String, ForeignKey("users.id"), nullable=False)
    uploaded_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    order = relationship("GroupOrder", back_populates="attachments")
    uploader = relationship("User", back_populates="attachments", foreign_keys=[uploaded_by])


class AuditNote(Base):
    __tablename__ = "audit_notes"
    __table_args__ = (
        Index("idx_audit_notes_order_id", "order_id"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_id = Column(String, ForeignKey("group_orders.id"), nullable=False)
    content = Column(String, nullable=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    order = relationship("GroupOrder", back_populates="audit_notes")
    author = relationship("User", back_populates="audit_notes", foreign_keys=[created_by])


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"
    __table_args__ = (
        CheckConstraint("reason_type IN ('missing_evidence', 'overdue', 'returned_correction', 'status_conflict')", name="ck_exception_type"),
        Index("idx_exception_reasons_order_id", "order_id"),
    )

    id = Column(String, primary_key=True, default=gen_id)
    order_id = Column(String, ForeignKey("group_orders.id"), nullable=False)
    reason_type = Column(String, nullable=False)
    description = Column(String, nullable=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    order = relationship("GroupOrder", back_populates="exception_reasons")
    creator = relationship("User", back_populates="exception_reasons", foreign_keys=[created_by])
