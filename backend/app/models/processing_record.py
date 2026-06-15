from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship

from app.db.database import Base


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    bill_id = Column(Integer, ForeignKey("energy_bills.id"), nullable=False)
    operation_type = Column(String(30), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(50))
    
    previous_status = Column(String(30))
    current_status = Column(String(30), nullable=False)
    
    processing_opinion = Column(Text)
    audit_remark = Column(Text)
    exception_reason = Column(Text)
    
    deadline = Column(DateTime)
    responsible_person = Column(String(50))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    bill = relationship("EnergyBill", back_populates="processing_records")
