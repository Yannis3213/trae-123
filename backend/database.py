from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, ForeignKey, Enum, Boolean, Float
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime
import enum
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "data", "warehouse.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class OrderStatus(str, enum.Enum):
    PENDING_ASSIGN = "待分派"
    TRANSFERRED = "已转办"
    VISITED = "已回访"


class OrderType(str, enum.Enum):
    NORMAL = "正常"
    MISSING_MATERIALS = "缺材料"
    OVERDUE = "逾期"
    RETURN_FOR_CORRECTION = "退回补正"
    STATUS_CONFLICT = "状态冲突"


class Role(str, enum.Enum):
    WAREHOUSE_KEEPER = "库管员"
    WAREHOUSE_MANAGER = "仓储主管"
    OPERATION_MANAGER = "运营经理"


class ImportStatus(str, enum.Enum):
    SUCCESS = "成功"
    FAILED = "失败"
    PARTIAL = "部分成功"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    real_name = Column(String(100), nullable=False)
    role = Column(Enum(Role), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    processing_orders = relationship("ReturnOrder", foreign_keys="ReturnOrder.current_handler_id", back_populates="current_handler")


class ReturnOrder(Base):
    __tablename__ = "return_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, nullable=False, index=True)
    order_type = Column(Enum(OrderType), nullable=False, default=OrderType.NORMAL)
    status = Column(Enum(OrderStatus), nullable=False, default=OrderStatus.PENDING_ASSIGN)
    version = Column(Integer, nullable=False, default=1)

    customer_name = Column(String(200), nullable=False)
    product_name = Column(String(200), nullable=False)
    product_sku = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=False)
    return_reason = Column(Text, nullable=True)

    warehouse_entry_evidence = Column(Text, nullable=True)
    quality_evidence = Column(Text, nullable=True)
    location_evidence = Column(Text, nullable=True)
    location_code = Column(String(100), nullable=True)
    quality_result = Column(String(200), nullable=True)

    current_handler_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    corrected_from_import_detail_id = Column(
        Integer,
        ForeignKey("import_details.id"),
        nullable=True,
        unique=True
    )

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    current_handler = relationship("User", foreign_keys=[current_handler_id], back_populates="processing_orders")
    tracks = relationship("ProcessingTrack", back_populates="order", cascade="all, delete-orphan")
    attachments = relationship("Attachment", back_populates="order", cascade="all, delete-orphan")
    import_record = relationship("ImportDetail", foreign_keys="ImportDetail.order_id", back_populates="order", uselist=False)
    corrected_from = relationship("ImportDetail", foreign_keys=[corrected_from_import_detail_id], back_populates="corrected_orders")


class ProcessingTrack(Base):
    __tablename__ = "processing_tracks"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("return_orders.id"), nullable=False)
    from_status = Column(Enum(OrderStatus), nullable=True)
    to_status = Column(Enum(OrderStatus), nullable=False)
    handler_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    handler_name = Column(String(100), nullable=False)
    handler_role = Column(Enum(Role), nullable=False)
    action = Column(String(100), nullable=False)
    comment = Column(Text, nullable=True)
    processed_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("ReturnOrder", back_populates="tracks")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("return_orders.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer, nullable=False)
    uploaded_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("ReturnOrder", back_populates="attachments")


class BatchImport(Base):
    __tablename__ = "batch_imports"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, nullable=False, index=True)
    file_name = Column(String(255), nullable=False)
    total_count = Column(Integer, nullable=False, default=0)
    success_count = Column(Integer, nullable=False, default=0)
    failed_count = Column(Integer, nullable=False, default=0)
    status = Column(Enum(ImportStatus), nullable=False)
    imported_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    imported_by_name = Column(String(100), nullable=False)
    imported_at = Column(DateTime, default=datetime.utcnow)

    details = relationship("ImportDetail", back_populates="batch_import", cascade="all, delete-orphan")


class ImportDetail(Base):
    __tablename__ = "import_details"

    id = Column(Integer, primary_key=True, index=True)
    batch_import_id = Column(Integer, ForeignKey("batch_imports.id"), nullable=False)
    order_id = Column(Integer, ForeignKey("return_orders.id"), nullable=True)
    row_number = Column(Integer, nullable=False)
    order_no = Column(String(50), nullable=False)
    success = Column(Boolean, nullable=False)
    error_message = Column(Text, nullable=True)
    raw_data = Column(Text, nullable=True)
    customer_name = Column(String(200), nullable=True)
    product_name = Column(String(200), nullable=True)
    product_sku = Column(String(100), nullable=True)
    quantity = Column(Integer, nullable=True)
    return_reason = Column(Text, nullable=True)
    order_type = Column(String(50), nullable=True)
    corrected_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    corrected_by_name = Column(String(100), nullable=True)
    corrected_at = Column(DateTime, nullable=True)

    batch_import = relationship("BatchImport", back_populates="details")
    order = relationship("ReturnOrder", foreign_keys=[order_id], back_populates="import_record")
    corrected_orders = relationship("ReturnOrder", foreign_keys="ReturnOrder.corrected_from_import_detail_id", back_populates="corrected_from")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
