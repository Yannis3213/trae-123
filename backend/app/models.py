from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    real_name = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class BaggageEvent(Base):
    __tablename__ = "baggage_events"
    id = Column(Integer, primary_key=True, index=True)
    event_no = Column(String(50), unique=True, index=True, nullable=False)
    event_type = Column(String(20), nullable=False)
    passenger_name = Column(String(100), nullable=False)
    flight_no = Column(String(20), nullable=False)
    flight_date = Column(DateTime, nullable=False)
    baggage_tag = Column(String(20))
    baggage_description = Column(Text)
    responsible_person = Column(String(50))
    priority = Column(String(10), default="普通")
    deadline = Column(DateTime)
    current_handler = Column(String(50))
    current_handler_role = Column(String(20))
    status = Column(String(20), nullable=False, default="待核验")
    version = Column(Integer, default=1)
    abnormal_tags = Column(String(200))
    attachments = Column(Text)
    result = Column(Text)
    reject_reason = Column(Text)
    audit_remark = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    is_overdue = Column(Boolean, default=False)
    queue_type = Column(String(20), nullable=False)
    rollback_queue = Column(String(20))
    correction_handler = Column(String(50))
    correction_handler_role = Column(String(20))
    abnormal_reason = Column(String(50))

class AuditTrail(Base):
    __tablename__ = "audit_trails"
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("baggage_events.id"), nullable=False)
    event_no = Column(String(50), nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(20), nullable=False)
    action = Column(String(50), nullable=False)
    old_status = Column(String(20))
    new_status = Column(String(20))
    remark = Column(Text)
    timestamp = Column(DateTime, default=datetime.utcnow)
    baggage_event = relationship("BaggageEvent", backref="audit_trails")

class BatchResult(Base):
    __tablename__ = "batch_results"
    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), nullable=False)
    event_id = Column(Integer, ForeignKey("baggage_events.id"), nullable=False)
    event_no = Column(String(50), nullable=False)
    event_version = Column(Integer, nullable=False, default=1)
    success = Column(Boolean, nullable=False)
    fail_reason = Column(String(50))
    fail_detail = Column(Text)
    rollback_queue = Column(String(20))
    correction_handler = Column(String(50))
    correction_handler_role = Column(String(20))
    abnormal_reason = Column(String(50))
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(20), nullable=False)
    audit_remark = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
