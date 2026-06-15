from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean, Float
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    full_name = Column(String(100))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    is_active = Column(Boolean, default=True)

    processing_records = relationship("ProcessingRecord", back_populates="operator")
    audit_notes = relationship("AuditNote", back_populates="operator")


class TransferApplication(Base):
    __tablename__ = "transfer_applications"

    id = Column(Integer, primary_key=True, index=True)
    application_no = Column(String(50), unique=True, index=True, nullable=False)
    car_vin = Column(String(50), index=True)
    car_plate = Column(String(20))
    car_model = Column(String(100))
    seller_name = Column(String(100))
    seller_id_card = Column(String(30))
    buyer_name = Column(String(100))
    buyer_id_card = Column(String(30))
    transaction_amount = Column(Float)
    status = Column(String(20), default="待派发", nullable=False)
    current_handler = Column(String(50))
    current_handler_role = Column(String(20))
    version = Column(Integer, default=1, nullable=False)
    import_batch_no = Column(String(50), index=True)
    import_source = Column(String(50))
    offline_ledger_no = Column(String(50))
    has_transfer_documents = Column(Boolean, default=False)
    has_material_correction = Column(Boolean, default=False)
    has_completion_writeback = Column(Boolean, default=False)
    transfer_docs_evidence = Column(Text)
    correction_evidence = Column(Text)
    completion_evidence = Column(Text)
    exception_reason = Column(Text)
    is_overdue = Column(Boolean, default=False)
    deadline = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    updated_by = Column(String(50))

    attachments = relationship("Attachment", back_populates="application")
    processing_records = relationship("ProcessingRecord", back_populates="application")
    audit_notes = relationship("AuditNote", back_populates="application")
    exception_records = relationship("ExceptionRecord", back_populates="application")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("transfer_applications.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    module_type = Column(String(20), nullable=False)
    uploaded_by = Column(String(50))
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())
    evidence_hash = Column(String(255))

    application = relationship("TransferApplication", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("transfer_applications.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    operator_name = Column(String(100))
    operator_role = Column(String(20))
    action = Column(String(50), nullable=False)
    module = Column(String(20))
    from_status = Column(String(20))
    to_status = Column(String(20))
    old_handler = Column(String(50))
    new_handler = Column(String(50))
    version_before = Column(Integer)
    version_after = Column(Integer)
    remark = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    application = relationship("TransferApplication", back_populates="processing_records")
    operator = relationship("User", back_populates="processing_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("transfer_applications.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    operator_name = Column(String(100))
    note_type = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    application = relationship("TransferApplication", back_populates="audit_notes")
    operator = relationship("User", back_populates="audit_notes")


class ExceptionRecord(Base):
    __tablename__ = "exception_records"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("transfer_applications.id"), nullable=False)
    exception_type = Column(String(50), nullable=False)
    exception_code = Column(String(20))
    message = Column(Text, nullable=False)
    detail = Column(Text)
    batch_no = Column(String(50), index=True)
    resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime(timezone=True))
    resolved_by = Column(String(50))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    application = relationship("TransferApplication", back_populates="exception_records")


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, index=True, nullable=False)
    file_name = Column(String(255))
    import_source = Column(String(50))
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    imported_by = Column(String(50))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
