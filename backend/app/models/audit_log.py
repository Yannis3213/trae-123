from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship

from app.db.database import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    bill_id = Column(Integer, ForeignKey("energy_bills.id"))
    batch_no = Column(String(50), index=True)
    
    operation_type = Column(String(30), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(50))
    
    previous_status = Column(String(30))
    current_status = Column(String(30))
    
    previous_handler = Column(String(50))
    current_handler = Column(String(50))
    
    bill_version = Column(Integer)
    
    change_content = Column(Text)
    failure_reason = Column(Text)
    audit_remark = Column(Text)
    
    ip_address = Column(String(50))
    user_agent = Column(String(500))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    bill = relationship("EnergyBill", back_populates="audit_logs")
