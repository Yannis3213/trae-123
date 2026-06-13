from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Enum, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from database import Base


class UserRole(str, enum.Enum):
    REGISTRAR = "registrar"
    REVIEWER = "reviewer"
    DIRECTOR = "director"


class PurchaseOrderStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING_ACCEPT = "pending_accept"
    ACCEPTED = "accepted"
    PURCHASING = "purchasing"
    DELIVERED = "delivered"
    INSPECTION_PASSED = "inspection_passed"
    SHELVED = "shelved"
    ARCHIVED = "archived"
    REJECTED = "rejected"
    RETURNED_FOR_CORRECTION = "returned_for_correction"


class Priority(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(Enum(UserRole), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    handling_records = relationship("HandlingRecord", back_populates="handler")
    audit_notes = relationship("AuditNote", back_populates="author")


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    status = Column(Enum(PurchaseOrderStatus), default=PurchaseOrderStatus.DRAFT, nullable=False)
    priority = Column(Enum(Priority), default=Priority.MEDIUM, nullable=False)
    current_handler_id = Column(Integer, ForeignKey("users.id"))
    responsible_person_id = Column(Integer, ForeignKey("users.id"))
    deadline = Column(DateTime(timezone=True))
    version = Column(Integer, default=1, nullable=False)
    book_count = Column(Integer, default=0)
    total_amount = Column(Integer, default=0)
    supplier = Column(String(255))
    has_attachment = Column(Boolean, default=False)
    has_evidence = Column(Boolean, default=False)
    exception_tag = Column(String(100))
    return_reason = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    inspection_result = Column(Text)
    shelf_result = Column(Text)

    current_handler = relationship("User", foreign_keys=[current_handler_id])
    responsible_person = relationship("User", foreign_keys=[responsible_person_id])
    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    handling_records = relationship("HandlingRecord", back_populates="order", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="order", cascade="all, delete-orphan")
    exception_records = relationship("ExceptionRecord", back_populates="order", cascade="all, delete-orphan")
    books = relationship("OrderBook", back_populates="order", cascade="all, delete-orphan")


class OrderBook(Base):
    __tablename__ = "order_books"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    isbn = Column(String(20))
    book_title = Column(String(255), nullable=False)
    author = Column(String(255))
    publisher = Column(String(255))
    quantity = Column(Integer, default=1)
    unit_price = Column(Integer, default=0)

    order = relationship("PurchaseOrder", back_populates="books")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer)
    uploaded_by = Column(Integer, ForeignKey("users.id"))
    upload_time = Column(DateTime(timezone=True), server_default=func.now())
    evidence_type = Column(String(50))

    order = relationship("PurchaseOrder", back_populates="attachments")


class HandlingRecord(Base):
    __tablename__ = "handling_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    handler_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    from_status = Column(Enum(PurchaseOrderStatus))
    to_status = Column(Enum(PurchaseOrderStatus))
    result = Column(String(50))
    notes = Column(Text)
    return_reason = Column(Text)
    version_before = Column(Integer)
    version_after = Column(Integer)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("PurchaseOrder", back_populates="handling_records")
    handler = relationship("User", back_populates="handling_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("PurchaseOrder", back_populates="audit_notes")
    author = relationship("User", back_populates="audit_notes")


class ExceptionRecord(Base):
    __tablename__ = "exception_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    exception_type = Column(String(100), nullable=False)
    reason = Column(Text, nullable=False)
    reported_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime(timezone=True))

    order = relationship("PurchaseOrder", back_populates="exception_records")
