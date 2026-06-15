from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    name = Column(String(100), nullable=False)
    role = Column(String(50), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    audit_logs = relationship("AuditLog", back_populates="operator")


class InspectionOrder(Base):
    __tablename__ = "inspection_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    equipment_name = Column(String(200), nullable=False)
    equipment_code = Column(String(50), nullable=False)
    location = Column(String(200), nullable=False)
    inspection_date = Column(DateTime, nullable=False)
    inspector = Column(String(100), nullable=False)
    status = Column(String(50), nullable=False, default="待补正")
    current_handler = Column(String(50), nullable=False)
    anomaly_type = Column(String(100))
    anomaly_description = Column(Text)
    material_status = Column(String(50), default="正常")
    deadline = Column(DateTime)
    version = Column(Integer, default=1, nullable=False)
    created_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    import_batch_no = Column(String(50))
    import_source = Column(String(200))
    is_deleted = Column(Boolean, default=False)

    attachments = relationship("Attachment", back_populates="order")
    processing_records = relationship("ProcessingRecord", back_populates="order")
    audit_logs = relationship("AuditLog", back_populates="order")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("inspection_orders.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)
    file_path = Column(String(500), nullable=False)
    evidence_type = Column(String(100), nullable=False)
    uploaded_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("InspectionOrder", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("inspection_orders.id"), nullable=False)
    from_status = Column(String(50), nullable=False)
    to_status = Column(String(50), nullable=False)
    action = Column(String(50), nullable=False)
    handler = Column(String(50), nullable=False)
    remark = Column(Text)
    anomaly_reason = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("InspectionOrder", back_populates="processing_records")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("inspection_orders.id"))
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    operator_name = Column(String(100), nullable=False)
    operator_role = Column(String(50), nullable=False)
    action = Column(String(100), nullable=False)
    ip_address = Column(String(50))
    user_agent = Column(String(500))
    detail = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("InspectionOrder", back_populates="audit_logs")
    operator = relationship("User", back_populates="audit_logs")


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, nullable=False)
    source = Column(String(200), nullable=False)
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    difference_detail = Column(Text)
    imported_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class BatchOperation(Base):
    __tablename__ = "batch_operations"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), nullable=False)
    order_id = Column(Integer, ForeignKey("inspection_orders.id"), nullable=False)
    order_no = Column(String(50), nullable=False)
    action = Column(String(50), nullable=False)
    success = Column(Boolean, default=False)
    result_message = Column(Text)
    operator = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
