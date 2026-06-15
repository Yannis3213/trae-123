from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime, Text, UniqueConstraint
from sqlalchemy.sql import func

from app.db.database import Base


class OfflineLedger(Base):
    __tablename__ = "offline_ledgers"

    id = Column(Integer, primary_key=True, index=True)
    ledger_no = Column(String(50), unique=True, index=True, nullable=False)
    batch_no = Column(String(50), index=True)
    bill_no = Column(String(50), index=True)
    
    park_name = Column(String(100))
    enterprise_name = Column(String(100))
    energy_type = Column(String(30))
    billing_period = Column(String(20))
    
    last_reading = Column(Float, default=0)
    current_reading = Column(Float, default=0)
    consumption = Column(Float, default=0)
    total_amount = Column(Float, default=0)
    
    source_type = Column(String(50))
    source_note = Column(Text)
    
    has_diff = Column(Boolean, default=False)
    diff_field = Column(String(100))
    diff_value = Column(Text)
    
    imported_at = Column(DateTime(timezone=True), server_default=func.now())
    data_time = Column(DateTime)
    
    __table_args__ = (
        UniqueConstraint('ledger_no', name='uq_ledger_no'),
    )
