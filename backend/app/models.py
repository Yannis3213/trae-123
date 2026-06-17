from sqlalchemy import (
    Column, Integer, String, DateTime, Text, ForeignKey, Float, Boolean, JSON
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    real_name = Column(String(100), nullable=False)
    role = Column(String(30), nullable=False)
    phone = Column(String(20))
    department = Column(String(100))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    operations = relationship("OperationLog", back_populates="operator")


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, index=True, nullable=False)
    source = Column(String(50), nullable=False)
    import_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    duplicate_count = Column(Integer, default=0)
    difference_count = Column(Integer, default=0)
    file_name = Column(String(255))
    imported_by = Column(Integer, ForeignKey("users.id"))
    imported_at = Column(DateTime(timezone=True), server_default=func.now())
    remark = Column(Text)
    extra_data = Column(JSON)

    complaints = relationship("UpgradeComplaint", back_populates="batch")


class UpgradeComplaint(Base):
    __tablename__ = "upgrade_complaints"

    id = Column(Integer, primary_key=True, index=True)
    complaint_no = Column(String(50), unique=True, index=True, nullable=False)
    batch_id = Column(Integer, ForeignKey("import_batches.id"))

    source = Column(String(50), nullable=False)
    channel = Column(String(50))
    customer_name = Column(String(100), nullable=False)
    customer_phone = Column(String(20), nullable=False)
    id_card = Column(String(30))
    address = Column(String(255))

    complaint_type = Column(String(50))
    complaint_content = Column(Text)
    complaint_level = Column(String(20), default="普通")
    involved_product = Column(String(255))
    involved_amount = Column(Float, default=0)

    original_dept = Column(String(100))
    original_handler = Column(String(100))
    original_status = Column(String(30))

    status = Column(String(30), default="待提交", index=True)
    sub_status = Column(String(30))

    agent_submit_by = Column(Integer, ForeignKey("users.id"))
    agent_submit_at = Column(DateTime(timezone=True))
    agent_evidence = Column(JSON)
    agent_remark = Column(Text)

    supervisor_handle_by = Column(Integer, ForeignKey("users.id"))
    supervisor_handle_at = Column(DateTime(timezone=True))
    supervisor_result = Column(String(30))
    supervisor_evidence = Column(JSON)
    supervisor_remark = Column(Text)
    exception_reason = Column(Text)
    assigned_dept = Column(String(100))
    assigned_handler = Column(String(100))

    manager_confirm_by = Column(Integer, ForeignKey("users.id"))
    manager_confirm_at = Column(DateTime(timezone=True))
    manager_result = Column(String(30))
    manager_evidence = Column(JSON)
    manager_remark = Column(Text)
    compensation_amount = Column(Float, default=0)
    compensation_method = Column(String(50))

    is_duplicate = Column(Boolean, default=False)
    duplicate_of = Column(String(50))
    has_difference = Column(Boolean, default=False)
    difference_detail = Column(Text)
    resubmit_count = Column(Integer, default=0)
    last_status = Column(String(30))

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    batch = relationship("ImportBatch", back_populates="complaints")
    evidences = relationship("Evidence", back_populates="complaint")
    operations = relationship("OperationLog", back_populates="complaint")


class Evidence(Base):
    __tablename__ = "evidences"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("upgrade_complaints.id"))
    upload_by = Column(Integer, ForeignKey("users.id"))
    evidence_type = Column(String(50))
    file_name = Column(String(255))
    file_url = Column(String(500))
    description = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    complaint = relationship("UpgradeComplaint", back_populates="evidences")


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("upgrade_complaints.id"))
    operator_id = Column(Integer, ForeignKey("users.id"))
    operator_role = Column(String(30))
    action = Column(String(50), nullable=False)
    from_status = Column(String(30))
    to_status = Column(String(30))
    remark = Column(Text)
    exception_reason = Column(Text)
    evidence_ref = Column(JSON)
    extra_data = Column(JSON)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    complaint = relationship("UpgradeComplaint", back_populates="operations")
    operator = relationship("User", back_populates="operations")


class OfflineLedger(Base):
    __tablename__ = "offline_ledgers"

    id = Column(Integer, primary_key=True, index=True)
    complaint_no = Column(String(50), index=True, nullable=False)
    batch_no = Column(String(50), index=True)
    source = Column(String(50))
    original_content = Column(Text)

    has_difference = Column(Boolean, default=False)
    difference_fields = Column(JSON)
    difference_detail = Column(Text)

    is_duplicate = Column(Boolean, default=False)
    duplicate_of = Column(String(50))
    duplicate_check_fields = Column(JSON)

    intercept_reason = Column(String(255))
    import_status = Column(String(30), default="待处理")

    imported_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
