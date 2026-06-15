from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime, Text, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship

from app.db.database import Base


class EnergyBill(Base):
    __tablename__ = "energy_bills"

    id = Column(Integer, primary_key=True, index=True)
    bill_no = Column(String(50), unique=True, index=True, nullable=False)
    batch_no = Column(String(50), index=True)
    import_source = Column(String(100))
    
    park_name = Column(String(100), nullable=False)
    building_no = Column(String(50))
    floor_no = Column(String(50))
    room_no = Column(String(50))
    enterprise_name = Column(String(100), nullable=False)
    
    energy_type = Column(String(30), nullable=False)
    billing_period = Column(String(20), nullable=False)
    bill_date = Column(DateTime)
    due_date = Column(DateTime)
    
    last_reading = Column(Float, default=0)
    current_reading = Column(Float, default=0)
    consumption = Column(Float, default=0)
    unit_price = Column(Float, default=0)
    total_amount = Column(Float, default=0)
    penalty_amount = Column(Float, default=0)
    paid_amount = Column(Float, default=0)
    
    meter_no = Column(String(50))
    meter_location = Column(String(200))
    reader_name = Column(String(50))
    reading_date = Column(DateTime)
    
    status = Column(String(30), nullable=False, default="pending_assign")
    current_module = Column(String(30), default="meter_reading")
    
    current_handler = Column(String(50))
    assignee = Column(String(50))
    assigned_at = Column(DateTime)
    processed_at = Column(DateTime)
    
    version = Column(Integer, default=1)
    is_overdue = Column(Boolean, default=False)
    has_conflict = Column(Boolean, default=False)
    conflict_note = Column(Text)
    
    processing_opinion = Column(Text)
    audit_remark = Column(Text)
    exception_reason = Column(Text)
    
    created_by = Column(String(50))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    updated_by = Column(String(50))
    
    attachments = relationship("Attachment", back_populates="bill", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="bill", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="bill", cascade="all, delete-orphan")
    
    __table_args__ = (
        UniqueConstraint('bill_no', name='uq_bill_no'),
    )
