from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password = Column(String(100), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(String(50), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    operations = relationship("OperationLog", back_populates="operator")


class HerbAcceptance(Base):
    __tablename__ = "herb_acceptances"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    herb_name = Column(String(200), nullable=False)
    batch_no = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit = Column(String(20), default="kg")
    supplier = Column(String(200))
    incoming_date = Column(DateTime(timezone=True), nullable=False)
    expected_date = Column(DateTime(timezone=True))
    status = Column(String(50), default="待分派", nullable=False)
    current_role = Column(String(50), default="药材验收登记员", nullable=False)
    is_overdue = Column(Boolean, default=False)
    is_expiring = Column(Boolean, default=False)
    evidence_complete = Column(Boolean, default=True)
    abnormal_reason = Column(Text)
    correction_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    created_by = Column(String(100))

    operations = relationship("OperationLog", back_populates="acceptance", cascade="all, delete-orphan")
    corrections = relationship("CorrectionRecord", back_populates="acceptance", cascade="all, delete-orphan")
    evidence = relationship("EvidenceRecord", back_populates="acceptance", cascade="all, delete-orphan")


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, index=True)
    acceptance_id = Column(Integer, ForeignKey("herb_acceptances.id"), nullable=False)
    operator_id = Column(Integer, ForeignKey("users.id"))
    operator_name = Column(String(100), nullable=False)
    operator_role = Column(String(50), nullable=False)
    action = Column(String(100), nullable=False)
    from_status = Column(String(50))
    to_status = Column(String(50))
    remark = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    acceptance = relationship("HerbAcceptance", back_populates="operations")
    operator = relationship("User", back_populates="operations")


class CorrectionRecord(Base):
    __tablename__ = "correction_records"

    id = Column(Integer, primary_key=True, index=True)
    acceptance_id = Column(Integer, ForeignKey("herb_acceptances.id"), nullable=False)
    correction_reason = Column(Text, nullable=False)
    correction_content = Column(Text)
    corrector = Column(String(100), nullable=False)
    corrector_role = Column(String(50), nullable=False)
    is_resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    acceptance = relationship("HerbAcceptance", back_populates="corrections")


class EvidenceRecord(Base):
    __tablename__ = "evidence_records"

    id = Column(Integer, primary_key=True, index=True)
    acceptance_id = Column(Integer, ForeignKey("herb_acceptances.id"), nullable=False)
    evidence_type = Column(String(100), nullable=False)
    evidence_name = Column(String(200), nullable=False)
    uploader = Column(String(100))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    acceptance = relationship("HerbAcceptance", back_populates="evidence")
