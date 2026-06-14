import os
import sys
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from database import SessionLocal, engine, Base
from models import (
    User, PurchaseOrder, OrderBook, Attachment, HandlingRecord,
    AuditNote, ExceptionRecord, UserRole, PurchaseOrderStatus, Priority
)
from auth import get_password_hash
from workflow import get_status_name, get_action_name

Base.metadata.create_all(bind=engine)

db = SessionLocal()

try:
    print("开始初始化数据库...")

    print("清理旧数据...")
    db.query(ExceptionRecord).delete()
    db.query(AuditNote).delete()
    db.query(HandlingRecord).delete()
    db.query(Attachment).delete()
    db.query(OrderBook).delete()
    db.query(PurchaseOrder).delete()
    db.query(User).delete()
    db.commit()

    print("创建演示账号...")
    users = [
        User(
            username="registrar",
            hashed_password=get_password_hash("registrar123"),
            full_name="张流通",
            role=UserRole.REGISTRAR
        ),
        User(
            username="registrar2",
            hashed_password=get_password_hash("registrar123"),
            full_name="李流通",
            role=UserRole.REGISTRAR
        ),
        User(
            username="reviewer",
            hashed_password=get_password_hash("reviewer123"),
            full_name="王采编",
            role=UserRole.REVIEWER
        ),
        User(
            username="reviewer2",
            hashed_password=get_password_hash("reviewer123"),
            full_name="赵采编",
            role=UserRole.REVIEWER
        ),
        User(
            username="director",
            hashed_password=get_password_hash("director123"),
            full_name="刘馆长",
            role=UserRole.DIRECTOR
        ),
    ]

    for u in users:
        db.add(u)
    db.flush()

    user_map = {u.username: u for u in users}
    registrar = user_map["registrar"]
    registrar2 = user_map["registrar2"]
    reviewer = user_map["reviewer"]
    reviewer2 = user_map["reviewer2"]
    director = user_map["director"]

    print(f"  图书采购登记员: registrar / registrar123 ({registrar.full_name})")
    print(f"  图书采购登记员2: registrar2 / registrar123 ({registrar2.full_name})")
    print(f"  图书采购审核主管: reviewer / reviewer123 ({reviewer.full_name})")
    print(f"  图书采购审核主管2: reviewer2 / reviewer123 ({reviewer2.full_name})")
    print(f"  图书馆复核负责人: director / director123 ({director.full_name})")

    print("\n创建四类演示单据...")

    today = datetime.now()

    orders = []

    print("  [单据1] 正常流转 - 已到馆待验收")
    order1 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-001",
        title="2024年计算机科学新书采购（第一批）",
        description="采购计算机科学领域最新出版的专业书籍，包括人工智能、机器学习、数据结构等方向。",
        status=PurchaseOrderStatus.DELIVERED,
        priority=Priority.HIGH,
        current_handler_id=reviewer.id,
        responsible_person_id=registrar.id,
        deadline=today + timedelta(days=7),
        book_count=50,
        total_amount=25000,
        supplier="北京科技图书出版社",
        has_attachment=True,
        has_evidence=False,
        version=5,
        inspection_result=None,
        created_at=today - timedelta(days=15),
        updated_at=today - timedelta(days=2)
    )
    orders.append(order1)
    db.add(order1)
    db.flush()

    books1 = [
        OrderBook(order_id=order1.id, isbn="978-7-111-68996-5", book_title="深度学习（第二版）",
                  author="Ian Goodfellow", publisher="机械工业出版社", quantity=10, unit_price=128),
        OrderBook(order_id=order1.id, isbn="978-7-115-55678-9", book_title="算法导论（原书第4版）",
                  author="Thomas H. Cormen", publisher="人民邮电出版社", quantity=15, unit_price=159),
        OrderBook(order_id=order1.id, isbn="978-7-121-44567-8", book_title="Python机器学习（第三版）",
                  author="Sebastian Raschka", publisher="电子工业出版社", quantity=15, unit_price=119),
        OrderBook(order_id=order1.id, isbn="978-7-302-56789-0", book_title="数据结构与算法分析",
                  author="Mark Allen Weiss", publisher="清华大学出版社", quantity=10, unit_price=89),
    ]
    for b in books1:
        db.add(b)

    records1 = [
        HandlingRecord(order_id=order1.id, handler_id=registrar.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=15)),
        HandlingRecord(order_id=order1.id, handler_id=registrar.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=14)),
        HandlingRecord(order_id=order1.id, handler_id=reviewer.id, action="接单",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.ACCEPTED,
                       result="success", notes="材料齐全，同意受理", version_before=2, version_after=3,
                       created_at=today - timedelta(days=12)),
        HandlingRecord(order_id=order1.id, handler_id=reviewer.id, action="开始采购",
                       from_status=PurchaseOrderStatus.ACCEPTED, to_status=PurchaseOrderStatus.PURCHASING,
                       result="success", notes="已联系供应商，预计10天到货", version_before=3, version_after=4,
                       created_at=today - timedelta(days=10)),
        HandlingRecord(order_id=order1.id, handler_id=reviewer.id, action="到馆登记",
                       from_status=PurchaseOrderStatus.PURCHASING, to_status=PurchaseOrderStatus.DELIVERED,
                       result="success", notes="图书已到馆，共50册，待验收", version_before=4, version_after=5,
                       created_at=today - timedelta(days=2)),
    ]
    for r in records1:
        db.add(r)

    audit1 = AuditNote(order_id=order1.id, author_id=reviewer.id,
                       content="此批图书为重点学科建设用书，优先处理",
                       created_at=today - timedelta(days=12))
    db.add(audit1)

    print("  [单据2] 缺材料 - 退回补正状态")
    order2 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-002",
        title="文学类经典名著复本补充",
        description="补充文学类经典名著的复本数量，满足学生课外阅读需求。",
        status=PurchaseOrderStatus.RETURNED_FOR_CORRECTION,
        priority=Priority.MEDIUM,
        current_handler_id=registrar.id,
        responsible_person_id=registrar2.id,
        deadline=today + timedelta(days=14),
        book_count=100,
        total_amount=15000,
        supplier="上海文艺出版社",
        has_attachment=False,
        has_evidence=False,
        exception_tag="退回补正",
        return_reason="缺少ISBN清单和出版社报价单，请补充完整后重新提交。",
        version=4,
        created_at=today - timedelta(days=10),
        updated_at=today - timedelta(days=1)
    )
    orders.append(order2)
    db.add(order2)
    db.flush()

    books2 = [
        OrderBook(order_id=order2.id, isbn="978-7-02-000220-7", book_title="红楼梦",
                  author="曹雪芹", publisher="人民文学出版社", quantity=25, unit_price=59),
        OrderBook(order_id=order2.id, isbn="978-7-02-000221-4", book_title="三国演义",
                  author="罗贯中", publisher="人民文学出版社", quantity=25, unit_price=59),
        OrderBook(order_id=order2.id, isbn="978-7-5447-2551-8", book_title="百年孤独",
                  author="加西亚·马尔克斯", publisher="译林出版社", quantity=25, unit_price=45),
        OrderBook(order_id=order2.id, isbn="978-7-5404-2898-9", book_title="活着",
                  author="余华", publisher="作家出版社", quantity=25, unit_price=35),
    ]
    for b in books2:
        db.add(b)

    records2 = [
        HandlingRecord(order_id=order2.id, handler_id=registrar2.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=10)),
        HandlingRecord(order_id=order2.id, handler_id=registrar2.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=9)),
        HandlingRecord(order_id=order2.id, handler_id=reviewer2.id, action="退回补正",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.RETURNED_FOR_CORRECTION,
                       result="success", notes="材料不全，退回补正", version_before=2, version_after=3,
                       created_at=today - timedelta(days=7)),
    ]
    for r in records2:
        db.add(r)

    exception2 = ExceptionRecord(
        order_id=order2.id, exception_type="return_for_correction",
        reason="缺少ISBN清单和出版社报价单，请补充完整后重新提交。",
        reported_by=reviewer2.id, created_at=today - timedelta(days=7), resolved=False
    )
    db.add(exception2)

    print("  [单据3] 超时/逾期 - 待接单状态，已逾期")
    order3 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-003",
        title="医学类参考教材紧急采购",
        description="医学院新增专业急需的参考教材，需紧急采购。",
        status=PurchaseOrderStatus.PENDING_ACCEPT,
        priority=Priority.URGENT,
        current_handler_id=reviewer.id,
        responsible_person_id=registrar.id,
        deadline=today - timedelta(days=2),
        book_count=30,
        total_amount=12000,
        supplier="人民卫生出版社",
        has_attachment=True,
        has_evidence=False,
        exception_tag="超时未处理",
        version=2,
        created_at=today - timedelta(days=20),
        updated_at=today - timedelta(days=18)
    )
    orders.append(order3)
    db.add(order3)
    db.flush()

    books3 = [
        OrderBook(order_id=order3.id, isbn="978-7-117-29234-5", book_title="系统解剖学（第9版）",
                  author="柏树令", publisher="人民卫生出版社", quantity=10, unit_price=108),
        OrderBook(order_id=order3.id, isbn="978-7-117-28896-5", book_title="生理学（第9版）",
                  author="王庭槐", publisher="人民卫生出版社", quantity=10, unit_price=89),
        OrderBook(order_id=order3.id, isbn="978-7-117-28257-4", book_title="病理学（第9版）",
                  author="步宏", publisher="人民卫生出版社", quantity=10, unit_price=128),
    ]
    for b in books3:
        db.add(b)

    records3 = [
        HandlingRecord(order_id=order3.id, handler_id=registrar.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=20)),
        HandlingRecord(order_id=order3.id, handler_id=registrar.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=18)),
    ]
    for r in records3:
        db.add(r)

    audit3 = AuditNote(order_id=order3.id, author_id=registrar.id,
                       content="医学院催单多次，请尽快处理！",
                       created_at=today - timedelta(days=5))
    db.add(audit3)

    print("  [单据4] 状态冲突测试 - 验收通过待上架（馆长作为当前处理人）")
    order4 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-004",
        title="经济管理类教师参考用书",
        description="采购经济管理学院教师科研和教学参考用书。已验收通过，馆长可直接上架并归档。",
        status=PurchaseOrderStatus.INSPECTION_PASSED,
        priority=Priority.LOW,
        current_handler_id=director.id,
        responsible_person_id=registrar2.id,
        deadline=today + timedelta(days=1),
        book_count=20,
        total_amount=8000,
        supplier="北京大学出版社",
        has_attachment=True,
        has_evidence=True,
        exception_tag=None,
        inspection_result="图书验收合格，共20册，品相良好，无破损。ISBN、书名、数量与采购清单一致。",
        version=8,
        created_at=today - timedelta(days=30),
        updated_at=today - timedelta(hours=12)
    )
    orders.append(order4)
    db.add(order4)
    db.flush()

    books4 = [
        OrderBook(order_id=order4.id, isbn="978-7-301-29867-9", book_title="经济学原理（第8版）",
                  author="曼昆", publisher="北京大学出版社", quantity=5, unit_price=128),
        OrderBook(order_id=order4.id, isbn="978-7-111-64244-5", book_title="管理学（第15版）",
                  author="罗宾斯", publisher="机械工业出版社", quantity=5, unit_price=108),
        OrderBook(order_id=order4.id, isbn="978-7-300-28896-3", book_title="市场营销学（第13版）",
                  author="科特勒", publisher="中国人民大学出版社", quantity=5, unit_price=98),
        OrderBook(order_id=order4.id, isbn="978-7-5432-3254-8", book_title="金融学（第4版）",
                  author="黄达", publisher="格致出版社", quantity=5, unit_price=118),
    ]
    for b in books4:
        db.add(b)

    records4 = [
        HandlingRecord(order_id=order4.id, handler_id=registrar2.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=30)),
        HandlingRecord(order_id=order4.id, handler_id=registrar2.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=28)),
        HandlingRecord(order_id=order4.id, handler_id=reviewer.id, action="退回补正",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.RETURNED_FOR_CORRECTION,
                       result="success", notes="缺少教师签字的需求单", version_before=2, version_after=3,
                       created_at=today - timedelta(days=25)),
        HandlingRecord(order_id=order4.id, handler_id=registrar2.id, action="重新提交",
                       from_status=PurchaseOrderStatus.RETURNED_FOR_CORRECTION, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", notes="已补充需求单", version_before=3, version_after=4,
                       created_at=today - timedelta(days=22)),
        HandlingRecord(order_id=order4.id, handler_id=reviewer.id, action="接单",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.ACCEPTED,
                       result="success", version_before=4, version_after=5,
                       created_at=today - timedelta(days=20)),
        HandlingRecord(order_id=order4.id, handler_id=reviewer.id, action="开始采购",
                       from_status=PurchaseOrderStatus.ACCEPTED, to_status=PurchaseOrderStatus.PURCHASING,
                       result="success", version_before=5, version_after=6,
                       created_at=today - timedelta(days=18)),
        HandlingRecord(order_id=order4.id, handler_id=reviewer.id, action="到馆登记",
                       from_status=PurchaseOrderStatus.PURCHASING, to_status=PurchaseOrderStatus.DELIVERED,
                       result="success", version_before=6, version_after=7,
                       created_at=today - timedelta(days=8)),
        HandlingRecord(order_id=order4.id, handler_id=reviewer.id, action="验收通过",
                       from_status=PurchaseOrderStatus.DELIVERED, to_status=PurchaseOrderStatus.INSPECTION_PASSED,
                       result="success", notes="已上传验收单", version_before=7, version_after=8,
                       created_at=today - timedelta(hours=12)),
    ]
    for r in records4:
        db.add(r)

    exception4 = ExceptionRecord(
        order_id=order4.id, exception_type="return_for_correction",
        reason="缺少教师签字的需求单",
        reported_by=reviewer.id, created_at=today - timedelta(days=25), resolved=True,
        resolved_at=today - timedelta(days=22)
    )
    db.add(exception4)

    os.makedirs("attachments", exist_ok=True)
    for i, order in enumerate(orders[:3], 1):
        os.makedirs(f"attachments/{order.id}", exist_ok=True)
        for suffix in ["需求单.pdf", "报价单.xlsx"]:
            fname = f"attachments/{order.id}/单据{i}_{suffix}"
            with open(fname, "w") as f:
                f.write(f"Fake attachment for order {order.id}: {suffix}\n")
            att = Attachment(
                order_id=order.id,
                filename=f"单据{i}_{suffix}",
                file_path=fname,
                file_size=1024,
                uploaded_by=registrar.id
            )
            db.add(att)

    os.makedirs(f"attachments/{order4.id}", exist_ok=True)
    attachments4 = [
        ("单据4_需求单.pdf", None),
        ("单据4_报价单.xlsx", None),
        ("单据4_验收单.pdf", "inspection"),
        ("单据4_上架确认单.pdf", "shelf"),
        ("单据4_归档清单.pdf", "archive"),
    ]
    for suffix, evidence_type in attachments4:
        fname = f"attachments/{order4.id}/{suffix}"
        with open(fname, "w") as f:
            f.write(f"Fake attachment for order {order4.id}: {suffix} (evidence_type={evidence_type})\n")
        att = Attachment(
            order_id=order4.id,
            filename=suffix,
            file_path=fname,
            file_size=1024,
            uploaded_by=registrar2.id if evidence_type is None else reviewer.id if evidence_type == "inspection" else director.id,
            evidence_type=evidence_type
        )
        db.add(att)

    audit4 = [
        AuditNote(order_id=order4.id, author_id=reviewer.id,
                  content="第一次退回因缺少教师需求单，补正后重新提交，材料已齐全。",
                  created_at=today - timedelta(days=22)),
        AuditNote(order_id=order4.id, author_id=reviewer.id,
                  content="验收完成：20册图书逐项核对ISBN、数量、品相，全部合格。验收单已上传。",
                  created_at=today - timedelta(hours=12)),
    ]
    for a in audit4:
        db.add(a)

    print("  [单据5] 已接单 - 采编主管可批量开始采购")
    order5 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-005",
        title="外语类教材补充采购",
        description="外语学院教学用书补充，含英语、日语、法语教材。",
        status=PurchaseOrderStatus.ACCEPTED,
        priority=Priority.MEDIUM,
        current_handler_id=reviewer.id,
        responsible_person_id=registrar.id,
        deadline=today + timedelta(days=21),
        book_count=40,
        total_amount=9600,
        supplier="外研社",
        has_attachment=True,
        has_evidence=False,
        version=3,
        created_at=today - timedelta(days=7),
        updated_at=today - timedelta(days=5)
    )
    db.add(order5)
    db.flush()

    books5 = [
        OrderBook(order_id=order5.id, isbn="978-7-5135-1234-5", book_title="新概念英语（第四版）",
                  author="L.G. Alexander", publisher="外研社", quantity=20, unit_price=68),
        OrderBook(order_id=order5.id, isbn="978-7-5135-5678-9", book_title="标准日本语（中级）",
                  author="人民教育出版社", publisher="人民教育出版社", quantity=10, unit_price=56),
        OrderBook(order_id=order5.id, isbn="978-7-5600-9012-3", book_title="走遍法国",
                  author="Guy Capelle", publisher="外研社", quantity=10, unit_price=88),
    ]
    for b in books5:
        db.add(b)

    records5 = [
        HandlingRecord(order_id=order5.id, handler_id=registrar.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=7)),
        HandlingRecord(order_id=order5.id, handler_id=registrar.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=6)),
        HandlingRecord(order_id=order5.id, handler_id=reviewer.id, action="接单",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.ACCEPTED,
                       result="success", notes="材料齐全，受理", version_before=2, version_after=3,
                       created_at=today - timedelta(days=5)),
    ]
    for r in records5:
        db.add(r)

    os.makedirs(f"attachments/{order5.id}", exist_ok=True)
    for suffix in ["需求单.pdf", "报价单.xlsx"]:
        fname = f"attachments/{order5.id}/单据5_{suffix}"
        with open(fname, "w") as f:
            f.write(f"Fake attachment for order {order5.id}: {suffix}\n")
        att = Attachment(order_id=order5.id, filename=f"单据5_{suffix}",
                         file_path=fname, file_size=1024, uploaded_by=registrar.id)
        db.add(att)

    print("  [单据6] 已上架 - 馆长可批量归档")
    order6 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-006",
        title="艺术设计类画册采购",
        description="美术学院教学参考画册和设计类图书。",
        status=PurchaseOrderStatus.SHELVED,
        priority=Priority.LOW,
        current_handler_id=director.id,
        responsible_person_id=registrar2.id,
        deadline=today + timedelta(days=10),
        book_count=15,
        total_amount=6000,
        supplier="中国美术出版总社",
        has_attachment=True,
        has_evidence=True,
        version=8,
        created_at=today - timedelta(days=25),
        updated_at=today - timedelta(days=1)
    )
    db.add(order6)
    db.flush()

    books6 = [
        OrderBook(order_id=order6.id, isbn="978-7-102-00001-2", book_title="中国美术史",
                  author="王朝闻", publisher="中国美术出版总社", quantity=5, unit_price=280),
        OrderBook(order_id=order6.id, isbn="978-7-5580-1234-5", book_title="西方现代艺术史",
                  author="H.H.阿纳森", publisher="江苏美术出版社", quantity=5, unit_price=320),
        OrderBook(order_id=order6.id, isbn="978-7-5322-5678-9", book_title="设计心理学",
                  author="唐纳德·诺曼", publisher="上海人民美术出版社", quantity=5, unit_price=256),
    ]
    for b in books6:
        db.add(b)

    records6 = [
        HandlingRecord(order_id=order6.id, handler_id=registrar2.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=25)),
        HandlingRecord(order_id=order6.id, handler_id=registrar2.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=24)),
        HandlingRecord(order_id=order6.id, handler_id=reviewer.id, action="接单",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.ACCEPTED,
                       result="success", version_before=2, version_after=3, created_at=today - timedelta(days=22)),
        HandlingRecord(order_id=order6.id, handler_id=reviewer.id, action="开始采购",
                       from_status=PurchaseOrderStatus.ACCEPTED, to_status=PurchaseOrderStatus.PURCHASING,
                       result="success", version_before=3, version_after=4, created_at=today - timedelta(days=20)),
        HandlingRecord(order_id=order6.id, handler_id=reviewer.id, action="到馆登记",
                       from_status=PurchaseOrderStatus.PURCHASING, to_status=PurchaseOrderStatus.DELIVERED,
                       result="success", version_before=4, version_after=5, created_at=today - timedelta(days=8)),
        HandlingRecord(order_id=order6.id, handler_id=registrar2.id, action="验收通过",
                       from_status=PurchaseOrderStatus.DELIVERED, to_status=PurchaseOrderStatus.INSPECTION_PASSED,
                       result="success", notes="画册品相优良，色彩还原度好", version_before=5, version_after=6,
                       created_at=today - timedelta(days=5)),
        HandlingRecord(order_id=order6.id, handler_id=director.id, action="上架确认",
                       from_status=PurchaseOrderStatus.INSPECTION_PASSED, to_status=PurchaseOrderStatus.SHELVED,
                       result="success", notes="已转入艺术书库", version_before=6, version_after=7,
                       created_at=today - timedelta(days=1)),
    ]
    for r in records6:
        db.add(r)

    os.makedirs(f"attachments/{order6.id}", exist_ok=True)
    attachments6 = [
        ("单据6_需求单.pdf", None),
        ("单据6_验收单.pdf", "inspection"),
        ("单据6_上架确认单.pdf", "shelf"),
        ("单据6_归档清单.pdf", "archive"),
    ]
    for suffix, etype in attachments6:
        fname = f"attachments/{order6.id}/{suffix}"
        with open(fname, "w") as f:
            f.write(f"Fake attachment for order {order6.id}: {suffix}\n")
        att = Attachment(order_id=order6.id, filename=suffix, file_path=fname,
                         file_size=1024, uploaded_by=reviewer.id if etype == "inspection" else director.id,
                         evidence_type=etype)
        db.add(att)

    audit6 = AuditNote(order_id=order6.id, author_id=director.id,
                        content="画册类图书已确认上架，分配馆藏号：ART-2026-001~015",
                        created_at=today - timedelta(days=1))
    db.add(audit6)

    print("  [单据7] 已归档 - 终态不可办（所有角色只能查看）")
    order7 = PurchaseOrder(
        order_no=f"PO-{today.strftime('%Y%m%d')}-007",
        title="哲学经典著作复本采购（第一批）",
        description="哲学系教学参考经典著作的复本补充，已全部完成归档。",
        status=PurchaseOrderStatus.ARCHIVED,
        priority=Priority.LOW,
        current_handler_id=None,
        responsible_person_id=registrar.id,
        deadline=today - timedelta(days=5),
        book_count=25,
        total_amount=5000,
        supplier="商务印书馆",
        has_attachment=True,
        has_evidence=True,
        version=9,
        created_at=today - timedelta(days=45),
        updated_at=today - timedelta(days=3)
    )
    db.add(order7)
    db.flush()

    books7 = [
        OrderBook(order_id=order7.id, isbn="978-7-100-00001-4", book_title="理想国",
                  author="柏拉图", publisher="商务印书馆", quantity=10, unit_price=32),
        OrderBook(order_id=order7.id, isbn="978-7-100-00002-1", book_title="形而上学",
                  author="亚里士多德", publisher="商务印书馆", quantity=8, unit_price=38),
        OrderBook(order_id=order7.id, isbn="978-7-108-00003-8", book_title="存在与时间",
                  author="海德格尔", publisher="三联书店", quantity=7, unit_price=168),
    ]
    for b in books7:
        db.add(b)

    records7 = [
        HandlingRecord(order_id=order7.id, handler_id=registrar.id, action="创建采购单",
                       from_status=None, to_status=PurchaseOrderStatus.DRAFT, result="success",
                       version_before=None, version_after=1, created_at=today - timedelta(days=45)),
        HandlingRecord(order_id=order7.id, handler_id=registrar.id, action="提交采购单",
                       from_status=PurchaseOrderStatus.DRAFT, to_status=PurchaseOrderStatus.PENDING_ACCEPT,
                       result="success", version_before=1, version_after=2, created_at=today - timedelta(days=44)),
        HandlingRecord(order_id=order7.id, handler_id=reviewer.id, action="接单",
                       from_status=PurchaseOrderStatus.PENDING_ACCEPT, to_status=PurchaseOrderStatus.ACCEPTED,
                       result="success", version_before=2, version_after=3, created_at=today - timedelta(days=42)),
        HandlingRecord(order_id=order7.id, handler_id=reviewer.id, action="开始采购",
                       from_status=PurchaseOrderStatus.ACCEPTED, to_status=PurchaseOrderStatus.PURCHASING,
                       result="success", version_before=3, version_after=4, created_at=today - timedelta(days=40)),
        HandlingRecord(order_id=order7.id, handler_id=reviewer.id, action="到馆登记",
                       from_status=PurchaseOrderStatus.PURCHASING, to_status=PurchaseOrderStatus.DELIVERED,
                       result="success", version_before=4, version_after=5, created_at=today - timedelta(days=15)),
        HandlingRecord(order_id=order7.id, handler_id=registrar.id, action="验收通过",
                       from_status=PurchaseOrderStatus.DELIVERED, to_status=PurchaseOrderStatus.INSPECTION_PASSED,
                       result="success", version_before=5, version_after=6, created_at=today - timedelta(days=10)),
        HandlingRecord(order_id=order7.id, handler_id=director.id, action="上架确认",
                       from_status=PurchaseOrderStatus.INSPECTION_PASSED, to_status=PurchaseOrderStatus.SHELVED,
                       result="success", version_before=6, version_after=7, created_at=today - timedelta(days=5)),
        HandlingRecord(order_id=order7.id, handler_id=director.id, action="复核归档",
                       from_status=PurchaseOrderStatus.SHELVED, to_status=PurchaseOrderStatus.ARCHIVED,
                       result="success", notes="流程完成，纳入馆藏统计", version_before=7, version_after=8,
                       created_at=today - timedelta(days=3)),
    ]
    for r in records7:
        db.add(r)

    os.makedirs(f"attachments/{order7.id}", exist_ok=True)
    attachments7 = [
        ("单据7_需求单.pdf", None),
        ("单据7_验收单.pdf", "inspection"),
        ("单据7_上架确认单.pdf", "shelf"),
        ("单据7_归档清单.pdf", "archive"),
    ]
    for suffix, etype in attachments7:
        fname = f"attachments/{order7.id}/{suffix}"
        with open(fname, "w") as f:
            f.write(f"Fake attachment for order {order7.id}: {suffix}\n")
        att = Attachment(order_id=order7.id, filename=suffix, file_path=fname,
                         file_size=1024, uploaded_by=director.id,
                         evidence_type=etype)
        db.add(att)

    audit7 = [
        AuditNote(order_id=order7.id, author_id=reviewer.id,
                  content="哲学经典复本采购，流程规范，材料完整。",
                  created_at=today - timedelta(days=42)),
        AuditNote(order_id=order7.id, author_id=director.id,
                  content="已归档：馆藏号 PHI-2026-001~025，纳入6月馆藏统计。",
                  created_at=today - timedelta(days=3)),
    ]
    for a in audit7:
        db.add(a)

    db.commit()

    print("\n初始化完成！")
    print(f"\n共创建:")
    print(f"  用户: {len(users)} 个")
    print(f"  采购单: {len(orders) + 3} 个")
    print(f"    单据1: {order1.order_no} - {order1.title} ({get_status_name(order1.status)})")
    print(f"    单据2: {order2.order_no} - {order2.title} ({get_status_name(order2.status)})")
    print(f"    单据3: {order3.order_no} - {order3.title} ({get_status_name(order3.status)}) - 已逾期")
    print(f"    单据4: {order4.order_no} - {order4.title} ({get_status_name(order4.status)})")
    print(f"    单据5: {order5.order_no} - {order5.title} ({get_status_name(order5.status)}) - reviewer可批量采购")
    print(f"    单据6: {order6.order_no} - {order6.title} ({get_status_name(order6.status)}) - director可批量归档")
    print(f"    单据7: {order7.order_no} - {order7.title} ({get_status_name(order7.status)}) - 终态不可办")

    print(f"\n角色可见性（真实数据边界）:")
    print(f"  🟢 registrar (张流通) 可见 = 责任单 + 退回补正单 = 5条")
    print(f"     单据1 (已到馆，责任人=张流通)、单据2 (退回补正)、")
    print(f"     单据3 (待接单，责任人=张流通)、单据5 (已接单，责任人=张流通)、")
    print(f"     单据7 (已归档，责任人=张流通)")
    print(f"     🔴 不可见: 单据4/6 (责任人=李流通)")
    print(f"  🟢 reviewer (王采编) 可见 = 待接单 + 当前处理人 + 流程中本人单 = 3条")
    print(f"     单据1 (已到馆，处理人=王采编)、单据3 (待接单)、")
    print(f"     单据5 (已接单，处理人=王采编)")
    print(f"     🔴 不可见: 单据2 (退回补正，非采编范围)、单据4/6/7 (处理人=馆长或已归档)")
    print(f"  🟢 director (刘馆长) 可见 = 验收通过 + 已上架 + 已归档 + 已拒绝 = 3条")
    print(f"     单据4 (验收通过，处理人=刘馆长)、单据6 (已上架)、")
    print(f"     单据7 (已归档)")
    print(f"     🔴 不可见: 单据1/2/3/5 (流程前期，非馆长复核范围)")

    print(f"\n可办/不可办矩阵:")
    print(f"  registrar→单据2 resubmit ✅ / 单据3 submit(已提交) ❌ / 单据7 终态 ❌")
    print(f"  reviewer→单据1 pass_inspection ✅ / 单据5 start_purchasing ✅ / 单据3 逾期拦截 ⚠️")
    print(f"  director→单据4 confirm_shelved ✅ / 单据6 archive ✅ / 单据7 已归档 ❌")

    print(f"\n异常入口:")
    print(f"  1. 登录 registrar，直接访问 /orders/1 → 403 NOT_VISIBLE（不可见原因）")
    print(f"  2. 登录 reviewer，批量选择单据3 → OVERDUE_BLOCKED 逾期拦截")
    print(f"  3. 登录 director，查看详情→可看到审计备注与完整归档链")
    print(f"  4. 角色切换后，列表数量、批量工具栏、操作入口全部按真实数据边界重渲染")

except Exception as e:
    print(f"初始化失败: {e}")
    import traceback
    traceback.print_exc()
    db.rollback()
    sys.exit(1)
finally:
    db.close()
