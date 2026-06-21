import os
import sys
from datetime import datetime, timedelta
import uuid

sys.path.insert(0, os.path.dirname(__file__))

from app.database import engine, SessionLocal, init_db
from app.models import Base, User, GroupOrder, Correction, ProcessRecord, Attachment, AuditNote, ExceptionReason
from app.auth import hash_password

DEMO_USERS = [
    {"username": "registrar", "password": "registrar123", "role": "registrar", "display_name": "团购登记员-张丽"},
    {"username": "auditor", "password": "auditor123", "role": "auditor", "display_name": "团购审核主管-王强"},
    {"username": "reviewer", "password": "reviewer123", "role": "reviewer", "display_name": "复核负责人-李明"},
    {"username": "city_manager", "password": "manager123", "role": "city_manager", "display_name": "城市经理-赵刚"},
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

            elif od["scenario"] == "correction":
                pr2 = ProcessRecord(
                    id=str(uuid.uuid4()),
                    order_id=order.id,
                    action="audit_reject",
                    actor=auditor.id,
                    actor_role="auditor",
                    performed_at=now + timedelta(hours=1),
                    remark="审核主管退回，数量有误",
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
                    remark="登记员提交补正，修改1个字段",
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
                    content="需补充团长授权书扫描件后方可审核",
                    created_by=auditor.id,
                    created_at=now + timedelta(hours=1),
                )
                db.add(note)

        db.commit()
        print("Seed data inserted successfully.")
        print(f"  Users: {len(DEMO_USERS)}")
        print(f"  Orders: {len(DEMO_ORDERS)}")
    except Exception as e:
        db.rollback()
        print(f"Seed failed: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
