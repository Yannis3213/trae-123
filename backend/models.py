from datetime import datetime, date
from sqlalchemy import Column, Integer, String, DateTime, Date, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from database import Base


class Role:
    REGISTRAR = "registrar"
    AUDITOR = "auditor"
    REVIEWER = "reviewer"


ROLE_NAMES = {
    Role.REGISTRAR: "尾货处理登记员",
    Role.AUDITOR: "尾货处理审核主管",
    Role.REVIEWER: "服装加工厂复核负责人",
}


class OrderStatus:
    DRAFT = "待登记"
    PENDING_AUDIT = "待核验"
    MATERIAL_MISSING = "缺材料"
    OVERDUE = "逾期"
    RETURNED = "退回"
    APPROVED = "核验通过"
    PENDING_REVIEW = "待复核"
    REVIEW_APPROVED = "复核通过"
    ARCHIVED = "已归档"
    CONFLICT = "并发冲突"


STATUS_COLORS = {
    OrderStatus.DRAFT: "gray",
    OrderStatus.PENDING_AUDIT: "blue",
    OrderStatus.MATERIAL_MISSING: "orange",
    OrderStatus.OVERDUE: "red",
    OrderStatus.RETURNED: "purple",
    OrderStatus.APPROVED: "cyan",
    OrderStatus.PENDING_REVIEW: "indigo",
    OrderStatus.REVIEW_APPROVED: "teal",
    OrderStatus.ARCHIVED: "green",
    OrderStatus.CONFLICT: "rose",
}


class BatchItemStatus:
    NEW = "新增"
    OVERWRITE = "覆盖"
    CONFLICT = "冲突"
    FAILED = "失败"
    RETRIED = "已重试"
    SUCCESS = "成功"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=False)
    hashed_password = Column(String(200), nullable=False)
    role = Column(String(20), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    audit_trails = relationship("AuditTrail", back_populates="user")
    created_orders = relationship("TailGoodsOrder", foreign_keys="TailGoodsOrder.created_by_id", back_populates="created_by")
    processed_orders = relationship("TailGoodsOrder", foreign_keys="TailGoodsOrder.processed_by_id", back_populates="processed_by")
    reviewed_orders = relationship("TailGoodsOrder", foreign_keys="TailGoodsOrder.reviewed_by_id", back_populates="reviewed_by")


class TailGoodsOrder(Base):
    __tablename__ = "tail_goods_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, index=True, nullable=False)
    style_no = Column(String(50), nullable=False)
    style_name = Column(String(200), nullable=False)
    fabric_type = Column(String(100))
    total_qty = Column(Integer, default=0)
    tail_qty = Column(Integer, default=0)
    unit_price = Column(String(50))
    tail_reason = Column(Text, nullable=False)
    evidence_url = Column(String(500))
    status = Column(String(50), default=OrderStatus.DRAFT, nullable=False)
    abnormal_reason = Column(Text)
    repair_plan = Column(Text)
    process_deadline = Column(Date)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    registered_at = Column(DateTime)
    audited_at = Column(DateTime)
    reviewed_at = Column(DateTime)
    archived_at = Column(DateTime)

    created_by_id = Column(Integer, ForeignKey("users.id"))
    processed_by_id = Column(Integer, ForeignKey("users.id"))
    reviewed_by_id = Column(Integer, ForeignKey("users.id"))

    created_by = relationship("User", foreign_keys=[created_by_id], back_populates="created_orders")
    processed_by = relationship("User", foreign_keys=[processed_by_id], back_populates="processed_orders")
    reviewed_by = relationship("User", foreign_keys=[reviewed_by_id], back_populates="reviewed_orders")

    audit_trails = relationship("AuditTrail", back_populates="order", cascade="all, delete-orphan")
    batch_items = relationship("BatchImportItem", back_populates="order")

    version = Column(Integer, default=1)


class BatchImport(Base):
    __tablename__ = "batch_imports"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, index=True, nullable=False)
    file_name = Column(String(200), nullable=False)
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    fail_count = Column(Integer, default=0)
    conflict_count = Column(Integer, default=0)
    new_count = Column(Integer, default=0)
    overwrite_count = Column(Integer, default=0)
    status = Column(String(50), default="处理中", nullable=False)
    imported_at = Column(DateTime, default=datetime.utcnow)
    imported_by_id = Column(Integer, ForeignKey("users.id"))
    retry_parent_id = Column(Integer, ForeignKey("batch_imports.id"))

    items = relationship("BatchImportItem", back_populates="batch_import", cascade="all, delete-orphan")
    retry_of = relationship("BatchImport", remote_side=[id])


class BatchImportItem(Base):
    __tablename__ = "batch_import_items"

    id = Column(Integer, primary_key=True, index=True)
    batch_import_id = Column(Integer, ForeignKey("batch_imports.id"), nullable=False)
    order_id = Column(Integer, ForeignKey("tail_goods_orders.id"))
    row_index = Column(Integer, nullable=False)
    order_no = Column(String(50), nullable=False)
    status = Column(String(50), nullable=False)
    detail = Column(Text)
    retry_count = Column(Integer, default=0)
    last_error = Column(Text)
    raw_data = Column(Text)

    batch_import = relationship("BatchImport", back_populates="items")
    order = relationship("TailGoodsOrder", back_populates="batch_items")


class AuditTrail(Base):
    __tablename__ = "audit_trails"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("tail_goods_orders.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    old_status = Column(String(50))
    new_status = Column(String(50))
    remark = Column(Text)
    evidence_url = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("TailGoodsOrder", back_populates="audit_trails")
    user = relationship("User", back_populates="audit_trails")
