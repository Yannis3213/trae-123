import os
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, ForeignKey, Boolean, Float
from sqlalchemy.orm import declarative_base, relationship, sessionmaker
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "deviation_system.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    role = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)


class DeviationOrder(Base):
    __tablename__ = "deviation_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_no = Column(String(50), unique=True, nullable=False, index=True)
    status = Column(String(30), nullable=False, default="待分派")
    current_handler = Column(String(50), nullable=True)
    current_handler_role = Column(String(50), nullable=True)
    version = Column(Integer, default=1, nullable=False)

    customer_name = Column(String(200), nullable=False)
    electricity_account = Column(String(100), nullable=False)
    deviation_amount = Column(Float, nullable=False)
    deviation_rate = Column(Float, nullable=False)
    warning_level = Column(String(20), nullable=False)
    warning_date = Column(DateTime, nullable=False)

    import_batch_no = Column(String(100), nullable=True)
    import_source = Column(String(100), nullable=True)
    ledger_ref = Column(String(200), nullable=True)
    difference_detail = Column(Text, nullable=True)

    warning_material_complete = Column(Boolean, default=False)
    review_deadline = Column(DateTime, nullable=True)
    review_completed = Column(Boolean, default=False)
    review_note = Column(Text, nullable=True)

    compensation_evidence_complete = Column(Boolean, default=False)
    compensation_amount = Column(Float, nullable=True)
    compensation_note = Column(Text, nullable=True)

    exception_reason = Column(Text, nullable=True)
    exception_type = Column(String(50), nullable=True)

    created_by = Column(String(50), nullable=False)
    created_by_role = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

    attachments = relationship("Attachment", back_populates="deviation_order", cascade="all, delete-orphan")
    processing_records = relationship("ProcessingRecord", back_populates="deviation_order", cascade="all, delete-orphan")
    audit_notes = relationship("AuditNote", back_populates="deviation_order", cascade="all, delete-orphan")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    deviation_order_id = Column(Integer, ForeignKey("deviation_orders.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_type = Column(String(50), nullable=True)
    category = Column(String(50), nullable=False)
    upload_by = Column(String(50), nullable=False)
    upload_at = Column(DateTime, default=datetime.now)
    file_size = Column(Integer, default=0)

    deviation_order = relationship("DeviationOrder", back_populates="attachments")


class ProcessingRecord(Base):
    __tablename__ = "processing_records"

    id = Column(Integer, primary_key=True, index=True)
    deviation_order_id = Column(Integer, ForeignKey("deviation_orders.id"), nullable=False)
    action = Column(String(50), nullable=False)
    from_status = Column(String(30), nullable=True)
    to_status = Column(String(30), nullable=True)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(50), nullable=False)
    remark = Column(Text, nullable=True)
    version_before = Column(Integer, nullable=True)
    version_after = Column(Integer, nullable=True)
    original_handler = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.now)

    deviation_order = relationship("DeviationOrder", back_populates="processing_records")


class AuditNote(Base):
    __tablename__ = "audit_notes"

    id = Column(Integer, primary_key=True, index=True)
    deviation_order_id = Column(Integer, ForeignKey("deviation_orders.id"), nullable=False)
    note_type = Column(String(50), nullable=False)
    content = Column(Text, nullable=False)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)

    deviation_order = relationship("DeviationOrder", back_populates="audit_notes")


class ExceptionReason(Base):
    __tablename__ = "exception_reasons"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)


class BatchResult(Base):
    __tablename__ = "batch_results"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(String(100), nullable=False, index=True)
    deviation_order_id = Column(Integer, ForeignKey("deviation_orders.id"), nullable=True)
    order_no = Column(String(50), nullable=False)
    success = Column(Boolean, nullable=False)
    reason = Column(Text, nullable=True)
    operator = Column(String(50), nullable=False)
    operator_role = Column(String(50), nullable=False)
    action = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.now)


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            users = [
                User(username="manager01", name="张经理", role="客户经理"),
                User(username="trader01", name="李交易", role="交易专员"),
                User(username="risk01", name="王风控", role="风控经理"),
            ]
            db.add_all(users)

        if db.query(ExceptionReason).count() == 0:
            exceptions = [
                ExceptionReason(code="E001", name="材料缺失", description="偏差预警材料不完整，缺少必要的证明文件", category="材料异常"),
                ExceptionReason(code="E002", name="处理超时", description="用电复盘超过规定时限", category="时限异常"),
                ExceptionReason(code="E003", name="退回补正", description="风控复核不通过，需退回补正", category="流程异常"),
                ExceptionReason(code="E004", name="状态冲突", description="当前状态与操作不匹配", category="流程异常"),
                ExceptionReason(code="E005", name="重复回填", description="已存在相同批次的导入记录", category="数据异常"),
                ExceptionReason(code="E006", name="线上线下冲突", description="线上数据与离线台账不一致", category="数据异常"),
            ]
            db.add_all(exceptions)

        if db.query(DeviationOrder).count() == 0:
            from datetime import timedelta
            now = datetime.now()

            demo_orders = [
                {
                    "order_no": "PC202606001",
                    "status": "待分派",
                    "customer_name": "华星电子科技有限公司",
                    "electricity_account": "330100123456789",
                    "deviation_amount": 50000.0,
                    "deviation_rate": 15.2,
                    "warning_level": "高",
                    "warning_date": now - timedelta(days=2),
                    "import_batch_no": "BATCH20260610-001",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-001",
                    "difference_detail": "当月实际用电量较申报电量超出50000度",
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                },
                {
                    "order_no": "PC202606002",
                    "status": "已转办",
                    "current_handler": "trader01",
                    "current_handler_role": "交易专员",
                    "customer_name": "恒达制造股份有限公司",
                    "electricity_account": "330100987654321",
                    "deviation_amount": 32000.0,
                    "deviation_rate": 8.7,
                    "warning_level": "中",
                    "warning_date": now - timedelta(days=1),
                    "import_batch_no": "BATCH20260610-001",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-002",
                    "difference_detail": "当月实际用电量较申报电量超出32000度",
                    "warning_material_complete": True,
                    "review_deadline": now + timedelta(days=3),
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                },
                {
                    "order_no": "PC202606003",
                    "status": "已回访",
                    "current_handler": "risk01",
                    "current_handler_role": "风控经理",
                    "customer_name": "盛达商业管理集团",
                    "electricity_account": "330100555555555",
                    "deviation_amount": 12000.0,
                    "deviation_rate": 5.3,
                    "warning_level": "低",
                    "warning_date": now - timedelta(days=5),
                    "import_batch_no": "BATCH20260608-002",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-003",
                    "difference_detail": "当月实际用电量较申报电量超出12000度",
                    "warning_material_complete": True,
                    "review_deadline": now - timedelta(days=1),
                    "review_completed": True,
                    "review_note": "已完成用电复盘，偏差原因为临时增容",
                    "compensation_evidence_complete": True,
                    "compensation_amount": 8500.0,
                    "compensation_note": "补偿方案已确认",
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                },
                {
                    "order_no": "PC202606004",
                    "status": "已转办",
                    "current_handler": "trader01",
                    "current_handler_role": "交易专员",
                    "customer_name": "旭日食品有限公司",
                    "electricity_account": "330100666666666",
                    "deviation_amount": 8500.0,
                    "deviation_rate": 6.8,
                    "warning_level": "中",
                    "warning_date": now - timedelta(days=1),
                    "import_batch_no": "BATCH20260611-001",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-004",
                    "difference_detail": "当月实际用电量较申报电量超出8500度",
                    "warning_material_complete": False,
                    "review_deadline": now + timedelta(days=5),
                    "exception_reason": "偏差预警材料不完整，需补充用电凭证",
                    "exception_type": "材料异常",
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                },
                {
                    "order_no": "PC202606005",
                    "status": "已转办",
                    "current_handler": "trader01",
                    "current_handler_role": "交易专员",
                    "customer_name": "宏伟建材有限公司",
                    "electricity_account": "330100777777777",
                    "deviation_amount": 28000.0,
                    "deviation_rate": 12.1,
                    "warning_level": "高",
                    "warning_date": now - timedelta(days=10),
                    "import_batch_no": "BATCH20260603-001",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-005",
                    "difference_detail": "当月实际用电量较申报电量超出28000度",
                    "warning_material_complete": True,
                    "review_deadline": now - timedelta(days=2),
                    "review_completed": False,
                    "exception_reason": "用电复盘已逾期",
                    "exception_type": "时限异常",
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                },
                {
                    "order_no": "PC202606006",
                    "status": "待分派",
                    "current_handler": None,
                    "current_handler_role": None,
                    "customer_name": "恒信贸易有限公司",
                    "electricity_account": "330100888888888",
                    "deviation_amount": 15600.0,
                    "deviation_rate": 7.2,
                    "warning_level": "中",
                    "warning_date": now - timedelta(days=8),
                    "import_batch_no": "BATCH20260605-001",
                    "import_source": "批量导入",
                    "ledger_ref": "LEDGER-2026-06-006",
                    "difference_detail": "当月实际用电量较申报电量超出15600度",
                    "warning_material_complete": True,
                    "review_deadline": now + timedelta(days=3),
                    "review_completed": True,
                    "review_note": "已完成用电复盘，偏差为临时设备调试",
                    "exception_reason": None,
                    "exception_type": None,
                    "created_by": "manager01",
                    "created_by_role": "客户经理",
                    "version": 5,
                },
            ]

            for idx, order_data in enumerate(demo_orders):
                order = DeviationOrder(**order_data)
                db.add(order)
                db.flush()

                record = ProcessingRecord(
                    deviation_order_id=order.id,
                    action="创建",
                    from_status=None,
                    to_status=order_data["status"],
                    operator=order_data["created_by"],
                    operator_role=order_data["created_by_role"],
                    remark="系统初始化演示数据",
                    version_before=None,
                    version_after=1,
                )
                db.add(record)

                if order_data["order_no"] == "PC202606006":
                    db.flush()
                    assign_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="分派",
                        from_status="待分派",
                        to_status="已转办",
                        operator=order_data["created_by"],
                        operator_role=order_data["created_by_role"],
                        remark="分派给交易专员处理",
                        version_before=1,
                        version_after=2,
                    )
                    db.add(assign_record)
                    order.version = 2
                    db.flush()

                    review_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="用电复盘处理",
                        from_status="已转办",
                        to_status="已回访",
                        operator="trader01",
                        operator_role="交易专员",
                        remark="交易员提交用电复盘",
                        version_before=2,
                        version_after=3,
                    )
                    db.add(review_record)
                    order.version = 3
                    order.status = "已回访"
                    order.current_handler = "risk01"
                    order.current_handler_role = "风控经理"
                    order.exception_reason = None
                    db.flush()

                    reject_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="复核退回",
                        from_status="已回访",
                        to_status="已转办",
                        operator="risk01",
                        operator_role="风控经理",
                        remark="退回原处理人 trader01：复盘证据不足，需补充用电台账",
                        version_before=3,
                        version_after=4,
                        original_handler="trader01",
                    )
                    db.add(reject_record)
                    order.version = 4
                    order.status = "已转办"
                    order.current_handler = "trader01"
                    order.current_handler_role = "交易专员"
                    order.exception_reason = "复盘证据不足，需补充用电台账"
                    order.exception_type = "流程异常"
                    db.flush()

                    risk_audit = AuditNote(
                        deviation_order_id=order.id,
                        note_type="复核退回",
                        content="退回原处理人 trader01：复盘证据不足，需补充用电台账",
                        operator="risk01",
                        operator_role="风控经理",
                    )
                    db.add(risk_audit)
                    db.flush()

                    correct_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="补正",
                        from_status=None,
                        to_status=None,
                        operator=order_data["created_by"],
                        operator_role=order_data["created_by_role"],
                        remark="客户经理补正材料；变更内容：复盘时限: 2026-06-10 → 2026-06-17；复盘说明: 已完成用电复盘 → 已完成用电复盘，偏差为临时设备调试",
                        version_before=4,
                        version_after=5,
                    )
                    db.add(correct_record)
                    order.version = 5
                    order.status = "待分派"
                    order.current_handler = None
                    order.current_handler_role = None
                    order.warning_material_complete = True
                    order.review_completed = True
                    order.review_note = "已完成用电复盘，偏差为临时设备调试"
                    order.review_deadline = now + timedelta(days=3)
                    order.exception_reason = None
                    order.exception_type = None
                    db.flush()

                    clean_audit = AuditNote(
                        deviation_order_id=order.id,
                        note_type="异常清理",
                        content="客户经理补正后清理异常：原异常类型[流程异常]，原异常原因[复盘证据不足，需补充用电台账]",
                        operator=order_data["created_by"],
                        operator_role=order_data["created_by_role"],
                    )
                    db.add(clean_audit)
                    db.flush()

                elif order_data["status"] != "待分派":
                    dispatch_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="分派",
                        from_status="待分派",
                        to_status=order_data["status"] if order_data["status"] == "已转办" else "已转办",
                        operator=order_data["created_by"],
                        operator_role=order_data["created_by_role"],
                        remark="初始化时自动分派",
                        version_before=1,
                        version_after=2,
                    )
                    db.add(dispatch_record)
                    order.version = 2

                if order_data["status"] == "已回访" and order_data["order_no"] != "PC202606006":
                    review_record = ProcessingRecord(
                        deviation_order_id=order.id,
                        action="用电复盘处理",
                        from_status="已转办",
                        to_status="已回访",
                        operator="trader01",
                        operator_role="交易专员",
                        remark="初始化时自动处理",
                        version_before=2,
                        version_after=3,
                    )
                    db.add(review_record)
                    order.version = 3

                if order_data.get("exception_reason") and order_data["order_no"] != "PC202606006":
                    audit_note = AuditNote(
                        deviation_order_id=order.id,
                        note_type=order_data.get("exception_type", "异常"),
                        content=order_data["exception_reason"],
                        operator="system",
                        operator_role="系统",
                    )
                    db.add(audit_note)

        db.commit()
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    print("数据库初始化完成")
