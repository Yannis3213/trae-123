import os
import sys
from datetime import date, timedelta, datetime

sys.path.insert(0, os.path.dirname(__file__))

from app.database import engine, SessionLocal
from app.models import (
    Base, User, Role, ColdChainOutboundOrder, OrderStatus,
    Priority, ProcessingNode, ExceptionTag, Attachment,
    ProcessingRecord, AuditRemark, ExceptionReason
)
from app.auth import get_password_hash
from app.config import settings


def init_database():
    print("=" * 60)
    print("正在初始化数据库...")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    print("数据库表创建完成")
    return SessionLocal()


def create_demo_users(db):
    print("\n" + "=" * 60)
    print("正在创建演示账号...")

    users = [
        {
            "username": "warehouse_keeper",
            "password": "123456",
            "full_name": "张仓管",
            "role": Role.WAREHOUSE_KEEPER
        },
        {
            "username": "temp_supervisor",
            "password": "123456",
            "full_name": "李主管",
            "role": Role.TEMP_CONTROL_SUPERVISOR
        },
        {
            "username": "warehouse_manager",
            "password": "123456",
            "full_name": "王经理",
            "role": Role.WAREHOUSE_MANAGER
        },
    ]

    created_users = []
    for user_data in users:
        user = User(
            username=user_data["username"],
            password_hash=get_password_hash(user_data["password"]),
            full_name=user_data["full_name"],
            role=user_data["role"]
        )
        db.add(user)
        created_users.append(user)
        print(f"  ✓ 创建用户: {user.full_name} (角色: {user.role.value}, 账号: {user.username}/密码: {user_data['password']})")

    db.commit()
    print("演示账号创建完成")
    return created_users


def create_mock_attachment(db, order_id, file_name, node, uploaded_by, is_required=True):
    upload_dir = os.path.join(settings.UPLOAD_DIR, str(order_id))
    os.makedirs(upload_dir, exist_ok=True)
    file_path = os.path.join(upload_dir, file_name)

    with open(file_path, "w") as f:
        f.write(f"模拟文件内容: {file_name}\n")
        f.write(f"订单ID: {order_id}\n")
        f.write(f"创建时间: {datetime.now()}\n")

    attachment = Attachment(
        order_id=order_id,
        file_name=file_name,
        file_path=file_path,
        file_type="text/plain",
        file_size=os.path.getsize(file_path),
        uploaded_by=uploaded_by,
        is_required=is_required,
        node=node
    )
    db.add(attachment)
    return attachment


def create_normal_flow_order(db, creator_name):
    print("\n" + "=" * 60)
    print("正在创建 [类型1: 正常流转] 冷链出库单...")

    order = ColdChainOutboundOrder(
        order_no="CC-2026-0615-001",
        customer_name="顺丰冷链物流",
        product_name="进口三文鱼",
        quantity=500,
        temperature_requirement="-18°C 以下",
        priority=Priority.HIGH,
        status=OrderStatus.PROCESSING,
        current_node=ProcessingNode.LOADING_HANDOVER,
        responsible_person="张仓管",
        current_handler="李主管",
        deadline=date.today() + timedelta(days=5),
        created_by=creator_name,
        version=2
    )
    db.add(order)
    db.flush()

    create_mock_attachment(db, order.id, "出库单-CC-2026-0615-001.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "温控记录-CC-2026-0615-001.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "质检报告-CC-2026-0615-001.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "装车单-CC-2026-0615-001.txt", ProcessingNode.LOADING_HANDOVER, "李主管")
    create_mock_attachment(db, order.id, "温度监控记录-CC-2026-0615-001.txt", ProcessingNode.LOADING_HANDOVER, "李主管")
    create_mock_attachment(db, order.id, "交接单-CC-2026-0615-001.txt", ProcessingNode.LOADING_HANDOVER, "李主管")

    record1 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="创建",
        from_status=None,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result=f"创建冷链出库单 {order.order_no}"
    )
    record2 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="派发",
        from_status=OrderStatus.PENDING_ASSIGNMENT,
        to_status=OrderStatus.PROCESSING,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result="出库复核完成，资料齐全，派发至温控主管处理"
    )
    record3 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="推进至装车交接",
        from_status=OrderStatus.PROCESSING,
        to_status=OrderStatus.PROCESSING,
        handler="李主管",
        handler_role=Role.TEMP_CONTROL_SUPERVISOR,
        result="出库复核通过，推进至装车交接节点"
    )
    db.add_all([record1, record2, record3])

    audit1 = AuditRemark(
        order_id=order.id,
        remark="派发至李主管处理，出库复核资料齐全，异常已解决",
        created_by=creator_name,
        created_by_role=Role.WAREHOUSE_KEEPER
    )
    audit2 = AuditRemark(
        order_id=order.id,
        remark="推进节点至装车交接，交接给王经理复核",
        created_by="李主管",
        created_by_role=Role.TEMP_CONTROL_SUPERVISOR
    )
    db.add_all([audit1, audit2])

    resolved_exception = ExceptionReason(
        order_id=order.id,
        exception_tag=ExceptionTag.MISSING_DOCUMENTS,
        reason="最初创建时缺少质检报告",
        node=ProcessingNode.OUTBOUND_REVIEW,
        reported_by=creator_name,
        resolved=True,
        resolved_by=creator_name,
        resolved_at=datetime.now() - timedelta(hours=2),
        correction_note="已联系质检部门补充上传质检报告，产品质量合格"
    )
    db.add(resolved_exception)

    db.commit()
    print(f"  ✓ 创建单据: {order.order_no}")
    print(f"    - 状态: {order.status.value}")
    print(f"    - 当前节点: {order.current_node.value}")
    print(f"    - 当前处理人: {order.current_handler}")
    print(f"    - 说明: 已完成出库复核，正在进行装车交接")

    return order


def create_missing_documents_order(db, creator_name):
    print("\n" + "=" * 60)
    print("正在创建 [类型2: 缺材料] 冷链出库单...")

    order = ColdChainOutboundOrder(
        order_no="CC-2026-0615-002",
        customer_name="京东冷链",
        product_name="进口牛肉",
        quantity=300,
        temperature_requirement="-12°C 至 -18°C",
        priority=Priority.MEDIUM,
        status=OrderStatus.PENDING_ASSIGNMENT,
        current_node=ProcessingNode.OUTBOUND_REVIEW,
        responsible_person="张仓管",
        current_handler=None,
        deadline=date.today() + timedelta(days=3),
        exception_tag=ExceptionTag.MISSING_DOCUMENTS,
        exception_reason="缺少质检报告",
        created_by=creator_name,
        version=1
    )
    db.add(order)
    db.flush()

    create_mock_attachment(db, order.id, "出库单-CC-2026-0615-002.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "温控记录-CC-2026-0615-002.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)

    record1 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="创建",
        from_status=None,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result=f"创建冷链出库单 {order.order_no}"
    )
    record2 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="标记异常",
        from_status=OrderStatus.PENDING_ASSIGNMENT,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        exception_tag=ExceptionTag.MISSING_DOCUMENTS,
        result="检查发现缺少质检报告，待补正后派发"
    )
    db.add_all([record1, record2])

    exception = ExceptionReason(
        order_id=order.id,
        exception_tag=ExceptionTag.MISSING_DOCUMENTS,
        reason="缺少质检报告，无法确认产品质量合格",
        node=ProcessingNode.OUTBOUND_REVIEW,
        reported_by=creator_name
    )
    db.add(exception)

    audit1 = AuditRemark(
        order_id=order.id,
        remark="创建单据时发现缺少质检报告，标记为缺材料，待补正后派发",
        created_by=creator_name,
        created_by_role=Role.WAREHOUSE_KEEPER
    )
    db.add(audit1)

    db.commit()
    print(f"  ✓ 创建单据: {order.order_no}")
    print(f"    - 状态: {order.status.value}")
    print(f"    - 当前节点: {order.current_node.value}")
    print(f"    - 异常标签: {order.exception_tag.value}")
    print(f"    - 异常原因: {order.exception_reason}")
    print(f"    - 说明: 缺少质检报告，需要补正后才能派发")

    return order


def create_overdue_order(db, creator_name):
    print("\n" + "=" * 60)
    print("正在创建 [类型3: 超时或逾期] 冷链出库单...")

    order = ColdChainOutboundOrder(
        order_no="CC-2026-0615-003",
        customer_name="圆通冷链",
        product_name="冰淇淋",
        quantity=1000,
        temperature_requirement="-22°C 以下",
        priority=Priority.HIGH,
        status=OrderStatus.PROCESSING,
        current_node=ProcessingNode.RECEIPT_WRITEBACK,
        responsible_person="张仓管",
        current_handler="王经理",
        deadline=date.today() - timedelta(days=2),
        exception_tag=ExceptionTag.OVERDUE,
        exception_reason="已超过处理截止日期",
        created_by=creator_name,
        version=3
    )
    db.add(order)
    db.flush()

    create_mock_attachment(db, order.id, "出库单-CC-2026-0615-003.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "温控记录-CC-2026-0615-003.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "质检报告-CC-2026-0615-003.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "装车单-CC-2026-0615-003.txt", ProcessingNode.LOADING_HANDOVER, "李主管")
    create_mock_attachment(db, order.id, "温度监控记录-CC-2026-0615-003.txt", ProcessingNode.LOADING_HANDOVER, "李主管")
    create_mock_attachment(db, order.id, "交接单-CC-2026-0615-003.txt", ProcessingNode.LOADING_HANDOVER, "李主管")

    record1 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="创建",
        from_status=None,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result=f"创建冷链出库单 {order.order_no}"
    )
    record2 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="派发",
        from_status=OrderStatus.PENDING_ASSIGNMENT,
        to_status=OrderStatus.PROCESSING,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result="出库复核完成，派发至温控主管处理"
    )
    record3 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.LOADING_HANDOVER,
        action="推进至签收回写",
        from_status=OrderStatus.PROCESSING,
        to_status=OrderStatus.PROCESSING,
        handler="李主管",
        handler_role=Role.TEMP_CONTROL_SUPERVISOR,
        result="装车交接完成，温度全程合规，推送至仓储经理复核"
    )
    db.add_all([record1, record2, record3])

    exception = ExceptionReason(
        order_id=order.id,
        exception_tag=ExceptionTag.OVERDUE,
        reason=f"处理截止日期为 {order.deadline}，已逾期 2 天",
        node=ProcessingNode.RECEIPT_WRITEBACK,
        reported_by="系统"
    )
    db.add(exception)

    audit1 = AuditRemark(
        order_id=order.id,
        remark="派发至李主管处理，资料齐全",
        created_by=creator_name,
        created_by_role=Role.WAREHOUSE_KEEPER
    )
    audit2 = AuditRemark(
        order_id=order.id,
        remark="推进节点至签收回写，交接给王经理复核",
        created_by="李主管",
        created_by_role=Role.TEMP_CONTROL_SUPERVISOR
    )
    audit3 = AuditRemark(
        order_id=order.id,
        remark="系统检测到单据已逾期，请尽快处理或退回补正",
        created_by="系统",
        created_by_role=Role.WAREHOUSE_MANAGER
    )
    db.add_all([audit1, audit2, audit3])

    db.commit()
    print(f"  ✓ 创建单据: {order.order_no}")
    print(f"    - 状态: {order.status.value}")
    print(f"    - 当前节点: {order.current_node.value}")
    print(f"    - 截止日期: {order.deadline} (已逾期 {abs((order.deadline - date.today()).days)} 天)")
    print(f"    - 异常标签: {order.exception_tag.value}")
    print(f"    - 说明: 已超过处理截止日期，需要先退回补正才能继续处理")

    return order


def create_return_correction_order(db, creator_name):
    print("\n" + "=" * 60)
    print("正在创建 [类型4: 退回补正或状态冲突] 冷链出库单...")

    order = ColdChainOutboundOrder(
        order_no="CC-2026-0615-004",
        customer_name="韵达冷链",
        product_name="速冻水饺",
        quantity=800,
        temperature_requirement="-15°C 至 -20°C",
        priority=Priority.LOW,
        status=OrderStatus.PENDING_ASSIGNMENT,
        current_node=ProcessingNode.LOADING_HANDOVER,
        responsible_person="张仓管",
        current_handler=None,
        deadline=date.today() + timedelta(days=7),
        exception_tag=ExceptionTag.RETURN_CORRECTION,
        exception_reason="温控记录不完整，温度波动超过阈值",
        created_by=creator_name,
        version=4
    )
    db.add(order)
    db.flush()

    create_mock_attachment(db, order.id, "出库单-CC-2026-0615-004.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "温控记录-CC-2026-0615-004.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "质检报告-CC-2026-0615-004.txt", ProcessingNode.OUTBOUND_REVIEW, creator_name)
    create_mock_attachment(db, order.id, "装车单-CC-2026-0615-004.txt", ProcessingNode.LOADING_HANDOVER, creator_name, is_required=False)

    record1 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="创建",
        from_status=None,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result=f"创建冷链出库单 {order.order_no}"
    )
    record2 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.OUTBOUND_REVIEW,
        action="派发",
        from_status=OrderStatus.PENDING_ASSIGNMENT,
        to_status=OrderStatus.PROCESSING,
        handler=creator_name,
        handler_role=Role.WAREHOUSE_KEEPER,
        result="出库复核完成，派发至温控主管处理"
    )
    record3 = ProcessingRecord(
        order_id=order.id,
        node=ProcessingNode.LOADING_HANDOVER,
        action="退回补正",
        from_status=OrderStatus.PROCESSING,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler="李主管",
        handler_role=Role.TEMP_CONTROL_SUPERVISOR,
        return_reason="温控记录不完整，温度波动超过阈值，请补充完整的温度监控数据",
        result="退回补正：温控记录不完整"
    )
    db.add_all([record1, record2, record3])

    exception1 = ExceptionReason(
        order_id=order.id,
        exception_tag=ExceptionTag.RETURN_CORRECTION,
        reason="温控记录不完整，温度波动超过阈值，请补充完整的温度监控数据",
        node=ProcessingNode.LOADING_HANDOVER,
        reported_by="李主管"
    )
    exception2 = ExceptionReason(
        order_id=order.id,
        exception_tag=ExceptionTag.STATUS_CONFLICT,
        reason="装车交接节点发现出库复核节点的温控记录存在异常，需要重新确认",
        node=ProcessingNode.LOADING_HANDOVER,
        reported_by="李主管"
    )
    db.add_all([exception1, exception2])

    audit1 = AuditRemark(
        order_id=order.id,
        remark="派发至李主管处理，出库复核资料齐全",
        created_by=creator_name,
        created_by_role=Role.WAREHOUSE_KEEPER
    )
    audit2 = AuditRemark(
        order_id=order.id,
        remark="退回补正，原因：温控记录不完整，温度波动超过阈值，请补充完整的温度监控数据",
        created_by="李主管",
        created_by_role=Role.TEMP_CONTROL_SUPERVISOR
    )
    db.add_all([audit1, audit2])

    db.commit()
    print(f"  ✓ 创建单据: {order.order_no}")
    print(f"    - 状态: {order.status.value}")
    print(f"    - 当前节点: {order.current_node.value}")
    print(f"    - 异常标签: {order.exception_tag.value}")
    print(f"    - 异常原因: {order.exception_reason}")
    print(f"    - 说明: 被温控主管退回，需要补充完整的温度监控数据后重新派发")

    return order


def main():
    print("\n" + "=" * 60)
    print("   冷链物流仓系统 - 演示数据初始化")
    print("=" * 60)

    db = init_database()

    try:
        users = create_demo_users(db)
        creator_name = users[0].full_name

        create_normal_flow_order(db, creator_name)
        create_missing_documents_order(db, creator_name)
        create_overdue_order(db, creator_name)
        create_return_correction_order(db, creator_name)

        print("\n" + "=" * 60)
        print("演示数据初始化完成！")
        print("=" * 60)
        print("\n四类演示单据说明：")
        print("  1. CC-2026-0615-001 - 正常流转：资料齐全，正在装车交接")
        print("  2. CC-2026-0615-002 - 缺材料：缺少质检报告，待补正")
        print("  3. CC-2026-0615-003 - 超时逾期：已超过截止日期，需退回补正")
        print("  4. CC-2026-0615-004 - 退回补正：温控记录异常，需补充完整数据")
        print("\n异常样例说明：")
        print("  - 缺材料：缺少必填附件，无法进入下一步")
        print("  - 超时逾期：超过截止日期，必须退回补正")
        print("  - 退回补正：处理人发现问题，退回给创建人")
        print("  - 状态冲突：节点状态不一致，需要人工介入")
        print("\n" + "=" * 60)

    except Exception as e:
        print(f"\n初始化失败: {e}")
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
