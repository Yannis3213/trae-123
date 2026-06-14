from enum import Enum as PyEnum
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Enum, DateTime, ForeignKey, Text, Boolean, JSON
)
from sqlalchemy.orm import relationship
from app.database import Base


class Role(PyEnum):
    REGISTRAR = "registrar"
    AUDITOR = "auditor"
    REVIEWER = "reviewer"
    PM_ASSISTANT = "pm_assistant"
    DEV_LEAD = "dev_lead"
    DELIVERY_MGR = "delivery_mgr"


class Status(PyEnum):
    PENDING_CORRECTION = "pending_correction"
    REVIEWING = "reviewing"
    COMPLETED = "completed"


class Priority(PyEnum):
    NORMAL = "normal"
    URGENT = "urgent"
    EXTRA_URGENT = "extra_urgent"


class ConflictType(PyEnum):
    DUPLICATE = "duplicate"
    CONFLICT = "conflict"
    OVERWRITE = "overwrite"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(200), nullable=False)
    role = Column(Enum(Role), nullable=False)
    is_active = Column(Integer, default=1)

    created_applications = relationship(
        "ReleaseApplication", back_populates="creator",
        foreign_keys="ReleaseApplication.creator_id"
    )
    operated_records = relationship(
        "ProcessRecord", back_populates="operator",
        foreign_keys="ProcessRecord.operator_id"
    )
    audit_logs = relationship(
        "AuditLog", back_populates="operator",
        foreign_keys="AuditLog.operator_id"
    )
    uploaded_attachments = relationship(
        "Attachment", back_populates="uploader",
        foreign_keys="Attachment.uploaded_by"
    )


class ReleaseApplication(Base):
    __tablename__ = "release_applications"

    id = Column(Integer, primary_key=True, index=True)
    apply_no = Column(String(50), unique=True, index=True, nullable=False)
    project_code = Column(String(50), index=True, nullable=False)
    project_name = Column(String(200), nullable=False)
    contractor = Column(String(200))
    project_manager = Column(String(100))
    dev_lead_id = Column(Integer, ForeignKey("users.id"))
    delivery_mgr_id = Column(Integer, ForeignKey("users.id"))
    description = Column(Text)
    status = Column(Enum(Status), default=Status.REVIEWING, nullable=False)
    priority = Column(Enum(Priority), default=Priority.NORMAL)
    version_no = Column(String(100))
    plan_release_time = Column(DateTime(timezone=True))
    actual_release_time = Column(DateTime(timezone=True))
    version_release = Column(JSON, default=dict)
    rollback_plan = Column(JSON, default=dict)
    review_summary = Column(JSON, default=dict)
    import_version = Column(Integer, default=1, nullable=False)
    current_handler_id = Column(Integer, ForeignKey("users.id"))
    required_attachments = Column(JSON, default=list)
    apply_date = Column(DateTime, default=datetime.utcnow)
    deadline = Column(DateTime)
    is_timeout = Column(Boolean, default=False)
    batch_import_id = Column(Integer, ForeignKey("batch_import_batches.id"))
    creator_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    creator = relationship(
        "User", back_populates="created_applications",
        foreign_keys=[creator_id]
    )
    current_handler = relationship(
        "User", foreign_keys=[current_handler_id]
    )
    dev_lead = relationship(
        "User", foreign_keys=[dev_lead_id]
    )
    delivery_mgr = relationship(
        "User", foreign_keys=[delivery_mgr_id]
    )
    batch_import = relationship(
        "BatchImportBatch", foreign_keys=[batch_import_id]
    )
    process_records = relationship(
        "ProcessRecord", back_populates="application",
        cascade="all, delete-orphan"
    )
    attachments = relationship(
        "Attachment", back_populates="application",
        cascade="all, delete-orphan"
    )
    audit_logs = relationship(
        "AuditLog", back_populates="application",
        cascade="all, delete-orphan"
    )


class ProcessRecord(Base):
    __tablename__ = "process_records"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("release_applications.id"), nullable=False)
    from_status = Column(Enum(Status))
    to_status = Column(Enum(Status), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    remark = Column(Text)
    fail_reason = Column(Text)
    operated_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    batch_process_id = Column(Integer, ForeignKey("batch_process_batches.id"))

    application = relationship("ReleaseApplication", back_populates="process_records")
    operator = relationship("User", back_populates="operated_records")
    batch_process = relationship("BatchProcessBatch", back_populates="process_records")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("release_applications.id"), nullable=False)
    attachment_type = Column(String(100))
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer)
    uploaded_by = Column(Integer, ForeignKey("users.id"))
    uploaded_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    application = relationship("ReleaseApplication", back_populates="attachments")
    uploader = relationship("User", back_populates="uploaded_attachments")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("release_applications.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    from_status = Column(Enum(Status))
    to_status = Column(Enum(Status))
    remark = Column(Text)
    fail_reason = Column(Text)
    is_success = Column(Boolean, default=True)
    operated_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    ip_address = Column(String(50))
    user_agent = Column(String(500))

    application = relationship("ReleaseApplication", back_populates="audit_logs")
    operator = relationship("User", back_populates="audit_logs")


class BatchImportBatch(Base):
    __tablename__ = "batch_import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, index=True, nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_name = Column(String(255))
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    duplicate_count = Column(Integer, default=0)
    conflict_count = Column(Integer, default=0)
    overwrite_count = Column(Integer, default=0)
    imported_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    items = relationship(
        "BatchImportItem", back_populates="batch",
        cascade="all, delete-orphan"
    )
    applications = relationship(
        "ReleaseApplication", back_populates="batch_import",
        foreign_keys="ReleaseApplication.batch_import_id"
    )
    operator = relationship("User")


class BatchImportItem(Base):
    __tablename__ = "batch_import_items"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batch_import_batches.id"), nullable=False)
    row_no = Column(Integer, nullable=False)
    apply_no = Column(String(50))
    is_success = Column(Boolean, default=False)
    conflict_type = Column(Enum(ConflictType))
    fail_reason = Column(Text)
    application_id = Column(Integer, ForeignKey("release_applications.id"))

    batch = relationship("BatchImportBatch", back_populates="items")
    application = relationship("ReleaseApplication")


class BatchProcessBatch(Base):
    __tablename__ = "batch_process_batches"

    id = Column(Integer, primary_key=True, index=True)
    operator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    remark = Column(Text)
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    processed_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    items = relationship(
        "BatchProcessItem", back_populates="batch",
        cascade="all, delete-orphan"
    )
    process_records = relationship(
        "ProcessRecord", back_populates="batch_process"
    )
    operator = relationship("User")


class BatchProcessItem(Base):
    __tablename__ = "batch_process_items"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batch_process_batches.id"), nullable=False)
    application_id = Column(Integer, ForeignKey("release_applications.id"), nullable=False)
    is_success = Column(Boolean, default=False)
    from_status = Column(Enum(Status))
    to_status = Column(Enum(Status))
    fail_reason = Column(Text)

    batch = relationship("BatchProcessBatch", back_populates="items")
    application = relationship("ReleaseApplication")
