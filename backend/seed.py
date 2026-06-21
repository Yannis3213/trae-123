import os
import sys
from datetime import datetime, timedelta
import uuid

sys.path.insert(0, os.path.dirname(__file__))

from app.database import engine, SessionLocal
from app.models import Base, User, GroupOrder, Correction, ProcessRecord, Attachment, AuditNote, ExceptionReason
from app.auth import hash_password

DEMO_USERS = [
    {"username": "registrar", "password": "registrar123", "role": "registrar", "display_name": "团购登记员-张丽"},
    {"username": "auditor", "password": "auditor123", "role": "auditor", "display_name": "团购审核主管-王强"},
    {"username": "reviewer", "password": "reviewer123", "role": "reviewer", "display_name": "复核负责人-李明"},
    {"username": "city_manager", "password": "manager123", "role": "city_manager", "display_name": "城市经理-赵刚"},
    {"username": "leader_ops", "password": "leader123", "role": "leader_operator", "display_name": "团长运营-吴敏"},
    {"username": "fulfillment", "password": "fulfill123", "role": "fulfillment_specialist", "display_name": "履约专员-陈浩"},
]

DEMO_ORDERS = [
    {
        "order_no": "GO20240601001",
        "product_name": "有机蔬菜礼盒",
        "quantity": 50,
        "unit_price": 68.0,
        "community_name": "阳光花园社区",
        "leader_name": "陈小红",
        "leader_phone": "13800001001",
        "status": "synced",
        "has_correction": False,
        "scenario": "normal",
    },
    {
        "order_no": "GO20240602002",
        "product_name": "进口水果拼盘",
        "quantity": 30,
        "unit_price": 128.0,
        "community_name": "翠湖雅苑",
        "leader_name": "刘大伟",
        "leader_phone": "13800001002",
        "status": "approved",
        "has_correction": True,
        "scenario": "correction",
    },
    {
        "order_no": "GO20240603003",
        "product_name": "冷链海鲜套餐",
        "quantity": 20,
        "unit_price": 258.0,
        "community_name": "金地华府",
        "leader_name": "周美华",
        "leader_phone": "13800001003",
        "status": "pending",
        "has_correction": False,
        "scenario": "overdue",
    },
    {
        "order_no": "GO20240604004",
        "product_name": "农家土鸡蛋",
        "quantity": 100,
        "unit_price": 35.0,
        "community_name": "碧水湾社区",
        "leader_name": "孙秀兰",
        "leader_phone": "13800001004",
        "status": "pending",
        "has_correction": False,
        "scenario": "missing_evidence",
    },
    {
        "order_no": "GO20240605005",
        "product_name": "精选猪肉礼盒",
        "quantity": 45,
        "unit_price": 188.0,
        "community_name": "中央公园小区",
        "leader_name": "黄建国",
        "leader_phone": "13800001005",
        "status": "pending",
        "has_correction": True,
        "scenario": "returned_correction",
    },
    {
        "order_no": "GO20240606006",
        "product_name": "五常大米10斤装",
        "quantity": 80,
        "unit_price": 78.0,
        "community_name": "紫金豪庭",
        "leader_name": "林月英",
        "leader_phone": "13800001006",
        "status": "pending",
        "has_correction": True,
        "scenario": "status_conflict",
    },
]


def seed():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        users = {}
        for u in DEMO_USERS:
            user = User(
                id=str(uuid.uuid4()),
                username=u["username"],
                password_hash=hash_password(u["password"]),
                role=u["role"],
                display_name=u["display_name"],
            )
            db.add(user)
            users[u["role"]] = user

        db.flush()

        registrar = users["registrar"]
        auditor = users["auditor"]
        reviewer = users["reviewer"]
        leader_ops = users["leader_operator"]
        fulfillment = users["fulfillment_specialist"]

        for od in DEMO_ORDERS:
            now = datetime.utcnow() - timedelta(days=3)
            order = GroupOrder(
                id=str(uuid.uuid4()),
                order_no=od["order_no"],
                product_name=od["product_name"],
                quantity=od["quantity"],
                unit_price=od["unit_price"],
                total_amount=od["quantity"] * od["unit_price"],
                community_name=od["community_name"],
                leader_name=od["leader_name"],
                leader_phone=od["leader_phone"],
                status=od["status"],
                created_by=registrar.id,
                created_at=now,
                updated_at=now + timedelta(hours=2),
                has_correction=od["has_correction"],
            )
            db.add(order)
            db.flush()

            pr = ProcessRecord(
                id=str(uuid.uuid4()),
                order_id=order.id,
                action="create",
                actor=registrar.id,
                actor_role="registrar",
                performed_at=now,
                remark="登记员发起团购订单",
            )
            db.add(pr)

            pr_ops = ProcessRecord(
                id=str(uuid.uuid4()),
                order_id=order.id,
                action="leader_operate",
                actor=leader_ops.id,
                actor_role="leader_operator",
                performed_at=now + timedelta(minutes=20),
                remark=f"团长运营已确认：团长信息、团购资质审核通过",
            )
            db.add(pr_ops)

            pr_fulfill = ProcessRecord(
                id=str(uuid.uuid4()),
                order_id=order.id,
                action="fulfillment_check",
                actor=fulfillment.id,
                actor_role="fulfillment_specialist",
                performed_at=now + timedelta(minutes=40),
                remark=f"履约专员已确认：库存充足、配送路线已排期",
            )
            db.add(pr_fulfill)

            pr_correct_flag = ProcessRecord(
                id=str(uuid.uuid4()),
                order_id=order.id,
                action="correctability_check",
                actor=auditor.id,
                actor_role="auditor",
                performed_at=now + timedelta(minutes=50),
            )
            if od["scenario"] == "normal":
                pr_correct_flag.remark = "【不可补正】已同步归档订单不允许补正改回待审核"
            elif od["scenario"] == "correction":
                pr_correct_flag.remark = "【不可补正】审核通过订单不允许补正"
            elif od["scenario"] == "overdue":
                pr_correct_flag.remark = "【不可补正】逾期异常不属于退回补正或状态冲突，不允许补正"
            elif od["scenario"] == "missing_evidence":
                pr_correct_flag.remark = "【不可补正】缺证据不属于退回补正或状态冲突，不允许补正"
            elif od["scenario"] == "returned_correction":
                pr_correct_flag.remark = "【可补正】存在退回补正异常，允许登记员补正"
            elif od["scenario"] == "status_conflict":
                pr_correct_flag.remark = "【可补正】存在状态冲突异常，允许登记员补正"
            db.add(pr_correct_flag)

            if od["scenario"] == "normal":
                pr2 = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="audit_approve",
                    actor=auditor.id,
                    actor_role="auditor",
                    performed_at=now + timedelta(hours=1),
                    remark="审核主管审核通过",
                )
                db.add(pr2)
                pr3 = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="review_approve",
                    actor=reviewer.id,
                    actor_role="reviewer",
                    performed_at=now + timedelta(hours=2),
                    remark="复核负责人复核通过，已归档同步",
                )
                db.add(pr3)
                note = AuditNote(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    content="订单流程顺畅，资料完整，团长资质齐全。【不可补正】已同步归档订单不允许补正改回待审核",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=1, minutes=30),
                )
                db.add(note)

            elif od["scenario"] == "correction":
                    pr2 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="audit_reject",
                        actor=auditor.id,
                        actor_role="auditor",
                        performed_at=now + timedelta(hours=1),
                        remark="审核主管退回，数量有误，状态保持待审核",
                    )
                    db.add(pr2)
                    exc = ExceptionReason(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        reason_type="returned_correction",
                        description="数量有误，需补正",
                        created_by=auditor.id,
                        created_at=now + timedelta(hours=1),
                    )
                    db.add(exc)
                    correction = Correction(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        field_name="quantity",
                        original_value="30",
                        corrected_value="35",
                        corrected_by=registrar.id,
                        corrected_at=now + timedelta(hours=1, minutes=30),
                        reason="实际下单数量为35箱",
                    )
                    db.add(correction)
                    pr3 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="correct",
                        actor=registrar.id,
                        actor_role="registrar",
                        performed_at=now + timedelta(hours=1, minutes=30),
                        remark="登记员提交补正，提交1个字段的补录记录，原记录保留不变",
                    )
                    db.add(pr3)
                    pr4 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="audit_approve",
                        actor=auditor.id,
                        actor_role="auditor",
                        performed_at=now + timedelta(hours=2),
                        remark="审核主管审核通过",
                    )
                    db.add(pr4)
                    note = AuditNote(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        content="补正后数量与团长确认一致，可以通过。【不可补正】审核通过订单不允许补正",
                        created_by=auditor.id,
                        created_at=now + timedelta(hours=2),
                    )
                    db.add(note)

            elif od["scenario"] == "overdue":
                exc = ExceptionReason(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    reason_type="overdue",
                    description="超过审核时限，待催办",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=2),
                )
                db.add(exc)
                note = AuditNote(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    content="订单逾期未审核，已通知登记员催办。【不可补正】逾期异常不属于退回补正或状态冲突，不允许补正",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=2),
                )
                db.add(note)

            elif od["scenario"] == "missing_evidence":
                exc = ExceptionReason(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    reason_type="missing_evidence",
                    description="缺少团长授权证明",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=1),
                )
                db.add(exc)
                note = AuditNote(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    content="需补充团长授权书扫描件后方可审核。【不可补正】缺证据不属于退回补正或状态冲突，不允许补正",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=1),
                )
                db.add(note)

            elif od["scenario"] == "returned_correction":
                    pr2 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="audit_approve",
                        actor=auditor.id,
                        actor_role="auditor",
                        performed_at=now + timedelta(hours=1),
                        remark="审核主管审核通过",
                    )
                    db.add(pr2)
                    pr3 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="review_reject",
                        actor=reviewer.id,
                        actor_role="reviewer",
                        performed_at=now + timedelta(hours=2),
                        remark="复核负责人退回，价格与系统报价不一致，状态回到待审核",
                    )
                    db.add(pr3)
                    exc = ExceptionReason(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        reason_type="returned_correction",
                        description="单价与系统报价不符，需退回补正",
                        created_by=reviewer.id,
                        created_at=now + timedelta(hours=2),
                    )
                    db.add(exc)
                    correction = Correction(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        field_name="unit_price",
                        original_value="188.0",
                        corrected_value="198.0",
                        corrected_by=registrar.id,
                        corrected_at=now + timedelta(hours=2, minutes=30),
                        reason="系统报价为198元/盒，登记时手误",
                    )
                    db.add(correction)
                    pr4 = ProcessRecord(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        action="correct",
                        actor=registrar.id,
                        actor_role="registrar",
                        performed_at=now + timedelta(hours=2, minutes=30),
                        remark="登记员提交补正，提交1个字段的补录记录，原记录保留不变",
                    )
                    db.add(pr4)
                    note = AuditNote(
                        id=str(uuid.uuid4()),
                        order_id=order.id,
                        content="复核退回补正：单价与系统报价不一致。【可补正】存在退回补正异常，允许登记员补正",
                        created_by=reviewer.id,
                        created_at=now + timedelta(hours=2),
                    )
                    db.add(note)

            elif od["scenario"] == "status_conflict":
                pr2 = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="audit_approve",
                    actor=auditor.id,
                    actor_role="auditor",
                    performed_at=now + timedelta(hours=1),
                    remark="审核主管审核通过",
                )
                db.add(pr2)
                order.status = "approved"
                db.flush()
                pr_mark = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="mark_exception",
                    actor=auditor.id,
                    actor_role="auditor",
                    performed_at=now + timedelta(hours=1, minutes=15),
                    remark="标记异常：status_conflict - 订单已审核通过，但系统状态与同步系统不一致",
                )
                db.add(pr_mark)
                exc = ExceptionReason(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    reason_type="status_conflict",
                    description="订单已审核通过，但系统状态与同步系统不一致，需退回待审核补正",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=1, minutes=15),
                )
                db.add(exc)
                pr_reject = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="audit_reject",
                    actor=auditor.id,
                    actor_role="auditor",
                    performed_at=now + timedelta(hours=1, minutes=30),
                    remark="审核主管退回，状态冲突需补正，状态从审核通过回到待审核",
                )
                db.add(pr_reject)
                order.status = "pending"
                db.flush()
                correction = Correction(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    field_name="quantity",
                    original_value="80",
                    corrected_value="75",
                    corrected_by=registrar.id,
                    corrected_at=now + timedelta(hours=1, minutes=45),
                    reason="团长反馈实际需求为75袋，状态冲突补正",
                )
                db.add(correction)
                note = AuditNote(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    content="状态冲突：系统状态与同步系统不一致，已退回待审核并补正修正数量。【可补正】存在状态冲突异常，允许登记员补正",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=2),
                )
                db.add(note)
                pr3 = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="correct",
                    actor=registrar.id,
                    actor_role="registrar",
                    performed_at=now + timedelta(hours=1, minutes=45),
                    remark="登记员提交补正，提交1个字段的补录记录，原记录保留不变",
                )
                db.add(pr3)

        db.commit()
        print("Seed data inserted successfully.")
        print(f"  Users: {len(DEMO_USERS)}")
        print(f"  Orders: {len(DEMO_ORDERS)}")
        print(f"  Scenarios:")
        print(f"    - 正常流程 (GO20240601001)")
        print(f"    - 补正流程 (GO20240602002)")
        print(f"    - 逾期异常 (GO20240603003)")
        print(f"    - 缺证据异常 (GO20240604004)")
        print(f"    - 退回补正 (GO20240605005)")
        print(f"    - 状态冲突 (GO20240606006)")
        print(f"  Each order has leader_operator & fulfillment_specialist records")
    except Exception as e:
        db.rollback()
        print(f"Seed failed: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
