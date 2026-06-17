import os
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, Boolean, ForeignKey, JSON, Float
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "main.db")
os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)

engine = create_engine(f"sqlite:///{DB_PATH}", echo=False, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    password = Column(String(100), nullable=False)
    role = Column(String(30), nullable=False)
    name = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)

    ROLE_RENTAL_SPECIALIST = "rental_specialist"
    ROLE_MAINTENANCE_COORDINATOR = "maintenance_coordinator"
    ROLE_STORE_MANAGER = "store_manager"

    ROLE_LABELS = {
        ROLE_RENTAL_SPECIALIST: "租务专员",
        ROLE_MAINTENANCE_COORDINATOR: "维修协调员",
        ROLE_STORE_MANAGER: "门店经理",
    }


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, nullable=False)
    filename = Column(String(200), nullable=False)
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    imported_by = Column(Integer, ForeignKey("users.id"))
    imported_at = Column(DateTime, default=datetime.now)
    status = Column(String(20), default="completed")
    errors = Column(JSON, default=list)


class WorkOrder(Base):
    __tablename__ = "work_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, nullable=False)
    apartment_no = Column(String(50), nullable=False)
    facility_type = Column(String(50), nullable=False)
    facility_name = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    priority = Column(String(20), nullable=False, default="medium")
    status = Column(String(30), nullable=False, default="pending_dispatch")
    reporter_id = Column(Integer, ForeignKey("users.id"))
    coordinator_id = Column(Integer, ForeignKey("users.id"))
    manager_id = Column(Integer, ForeignKey("users.id"))
    deadline = Column(DateTime)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    import_batch_id = Column(Integer, ForeignKey("import_batches.id"), nullable=True)
    source_type = Column(String(20), default="online")
    has_diff = Column(Boolean, default=False)
    current_queue = Column(String(30), default="rental")
    queue_owner = Column(String(30), nullable=True)

    STATUS_PENDING_DISPATCH = "pending_dispatch"
    STATUS_IN_PROGRESS = "in_progress"
    STATUS_CLOSED = "closed"

    STATUS_LABELS = {
        STATUS_PENDING_DISPATCH: "待派发",
        STATUS_IN_PROGRESS: "处理中",
        STATUS_CLOSED: "已关闭",
    }

    PRIORITY_LABELS = {
        "low": "低",
        "medium": "中",
        "high": "高",
        "urgent": "紧急",
    }

    QUEUE_LABELS = {
        "rental": "租务队列",
        "coordination": "协调队列",
        "management": "经理队列",
    }

    repair_report = relationship("RepairReport", back_populates="work_order", uselist=False, cascade="all, delete-orphan")
    master_acceptance = relationship("MasterAcceptance", back_populates="work_order", uselist=False, cascade="all, delete-orphan")
    acceptance_revisit = relationship("AcceptanceRevisit", back_populates="work_order", uselist=False, cascade="all, delete-orphan")
    audit_trails = relationship("AuditTrail", back_populates="work_order", cascade="all, delete-orphan")
    diffs = relationship("WorkOrderDiff", back_populates="work_order", cascade="all, delete-orphan")


class RepairReport(Base):
    __tablename__ = "repair_reports"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), unique=True, nullable=False)
    reporter_id = Column(Integer, ForeignKey("users.id"))
    report_time = Column(DateTime, default=datetime.now)
    facility_type = Column(String(50))
    facility_name = Column(String(100))
    fault_description = Column(Text)
    photos = Column(JSON, default=list)
    contact_name = Column(String(50))
    contact_phone = Column(String(30))
    exception_note = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

    work_order = relationship("WorkOrder", back_populates="repair_report")


class MasterAcceptance(Base):
    __tablename__ = "master_acceptances"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), unique=True, nullable=False)
    master_id = Column(Integer)
    master_name = Column(String(50))
    accept_time = Column(DateTime)
    arrival_time = Column(DateTime)
    diagnosis = Column(Text)
    repair_plan = Column(Text)
    photos_before = Column(JSON, default=list)
    parts_used = Column(JSON, default=list)
    is_complete = Column(Boolean, default=False)
    completion_note = Column(Text)
    exception_note = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

    work_order = relationship("WorkOrder", back_populates="master_acceptance")


class AcceptanceRevisit(Base):
    __tablename__ = "acceptance_revisits"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), unique=True, nullable=False)
    inspector_id = Column(Integer, ForeignKey("users.id"))
    revisit_time = Column(DateTime)
    result = Column(String(20), default="pending")
    photos_after = Column(JSON, default=list)
    tenant_signature = Column(String(100))
    revisit_note = Column(Text)
    feedback_score = Column(Integer)
    exception_note = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

    RESULT_LABELS = {
        "pending": "待处理",
        "pass": "通过",
        "fail": "不通过",
    }

    work_order = relationship("WorkOrder", back_populates="acceptance_revisit")


class AuditTrail(Base):
    __tablename__ = "audit_trails"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"))
    user_name = Column(String(50))
    action = Column(String(50), nullable=False)
    old_status = Column(String(30))
    new_status = Column(String(30))
    remark = Column(Text)
    created_at = Column(DateTime, default=datetime.now)

    work_order = relationship("WorkOrder", back_populates="audit_trails")


class WorkOrderDiff(Base):
    __tablename__ = "work_order_diffs"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    field_name = Column(String(100), nullable=False)
    field_label = Column(String(100))
    online_value = Column(Text)
    imported_value = Column(Text)
    resolved = Column(Boolean, default=False)
    resolved_by = Column(Integer, ForeignKey("users.id"))
    resolved_at = Column(DateTime)
    resolution = Column(String(50), default="pending")  # pending, keep_online, use_imported
    resolution_note = Column(Text)
    created_at = Column(DateTime, default=datetime.now)

    work_order = relationship("WorkOrder", back_populates="diffs")


def init_db():
    Base.metadata.create_all(bind=engine)


def get_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
