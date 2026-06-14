import asyncio
import hashlib
from datetime import datetime, timedelta
from database import init_db, async_session
from models import RentBill, DemoUser, BillStatus, DueStatus, BillType, Role, Attachment, ProcessingRecord


def _hash_password(pw: str) -> str:
    return hashlib.sha256(pw.encode()).hexdigest()


DEMO_USERS = [
    {"username": "zhangwei", "password": "demo123", "display_name": "张伟（租务专员）", "role": Role.RENTAL_SPECIALIST},
    {"username": "liuna", "password": "demo123", "display_name": "刘娜（维修协调员）", "role": Role.MAINTENANCE_COORDINATOR},
    {"username": "wangqiang", "password": "demo123", "display_name": "王强（门店经理）", "role": Role.STORE_MANAGER},
]

DEMO_BILLS = [
    {
        "bill_no": "RB-2026-001",
        "tenant_name": "李明",
        "room_no": "A-1201",
        "bill_type": BillType.RENT,
        "amount": 4500.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-25",
        "status": BillStatus.PENDING_CORRECTION,
        "due_status": DueStatus.NORMAL,
        "current_handler": "zhangwei",
        "current_handler_role": Role.RENTAL_SPECIALIST,
        "evidence_contract": True,
        "evidence_payment": False,
        "evidence_receipt": False,
        "evidence_identity": True,
        "anomaly_reason": None,
    },
    {
        "bill_no": "RB-2026-002",
        "tenant_name": "赵芳",
        "room_no": "B-0803",
        "bill_type": BillType.RENT,
        "amount": 3800.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-10",
        "status": BillStatus.PROCESSING,
        "due_status": DueStatus.OVERDUE,
        "current_handler": "liuna",
        "current_handler_role": Role.MAINTENANCE_COORDINATOR,
        "evidence_contract": True,
        "evidence_payment": True,
        "evidence_receipt": False,
        "evidence_identity": True,
        "anomaly_reason": "缴费凭证缺失，需补正收据",
    },
    {
        "bill_no": "RB-2026-003",
        "tenant_name": "孙鹏",
        "room_no": "C-1505",
        "bill_type": BillType.UTILITY,
        "amount": 320.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-20",
        "status": BillStatus.UNDER_REVIEW,
        "due_status": DueStatus.APPROACHING,
        "current_handler": "wangqiang",
        "current_handler_role": Role.STORE_MANAGER,
        "evidence_contract": True,
        "evidence_payment": True,
        "evidence_receipt": True,
        "evidence_identity": True,
        "anomaly_reason": None,
    },
    {
        "bill_no": "RB-2026-004",
        "tenant_name": "周洁",
        "room_no": "A-0902",
        "bill_type": BillType.PENALTY,
        "amount": 200.00,
        "period_start": "2026-05-01",
        "period_end": "2026-05-31",
        "due_date": "2026-06-05",
        "status": BillStatus.PENDING_CORRECTION,
        "due_status": DueStatus.OVERDUE,
        "current_handler": "zhangwei",
        "current_handler_role": Role.RENTAL_SPECIALIST,
        "evidence_contract": False,
        "evidence_payment": False,
        "evidence_receipt": False,
        "evidence_identity": False,
        "anomaly_reason": "逾期滞纳金账单，全部证据缺失，需租户补齐材料",
    },
    {
        "bill_no": "RB-2026-005",
        "tenant_name": "吴昊",
        "room_no": "D-1107",
        "bill_type": BillType.RENT,
        "amount": 5200.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-28",
        "status": BillStatus.COMPLETED,
        "due_status": DueStatus.NORMAL,
        "current_handler": None,
        "current_handler_role": None,
        "evidence_contract": True,
        "evidence_payment": True,
        "evidence_receipt": True,
        "evidence_identity": True,
        "anomaly_reason": None,
    },
    {
        "bill_no": "RB-2026-006",
        "tenant_name": "陈瑶",
        "room_no": "B-0604",
        "bill_type": BillType.RENT,
        "amount": 4100.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-15",
        "status": BillStatus.PENDING_CORRECTION,
        "due_status": DueStatus.OVERDUE,
        "current_handler": "zhangwei",
        "current_handler_role": Role.RENTAL_SPECIALIST,
        "evidence_contract": True,
        "evidence_payment": False,
        "evidence_receipt": False,
        "evidence_identity": True,
        "anomaly_reason": "缴费核销补正：租户已转账但凭证未上传",
    },
    {
        "bill_no": "RB-2026-007",
        "tenant_name": "黄磊",
        "room_no": "C-2001",
        "bill_type": BillType.OTHER,
        "amount": 800.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-30",
        "status": BillStatus.PROCESSING,
        "due_status": DueStatus.NORMAL,
        "current_handler": "liuna",
        "current_handler_role": Role.MAINTENANCE_COORDINATOR,
        "evidence_contract": True,
        "evidence_payment": True,
        "evidence_receipt": False,
        "evidence_identity": True,
        "anomaly_reason": None,
    },
    {
        "bill_no": "RB-2026-008",
        "tenant_name": "郑婷",
        "room_no": "A-0305",
        "bill_type": BillType.RENT,
        "amount": 4500.00,
        "period_start": "2026-06-01",
        "period_end": "2026-06-30",
        "due_date": "2026-06-22",
        "status": BillStatus.REJECTED,
        "due_status": DueStatus.APPROACHING,
        "current_handler": "zhangwei",
        "current_handler_role": Role.RENTAL_SPECIALIST,
        "evidence_contract": True,
        "evidence_payment": False,
        "evidence_receipt": False,
        "evidence_identity": True,
        "anomaly_reason": "门店经理复核退回：缴费凭证与合同金额不符，需重新核实",
    },
]


async def seed():
    await init_db()
    async with async_session() as session:
        from sqlalchemy import select
        existing = (await session.execute(select(DemoUser))).scalars().first()
        if existing:
            return

        for u in DEMO_USERS:
            session.add(DemoUser(
                username=u["username"],
                password=_hash_password(u["password"]),
                display_name=u["display_name"],
                role=u["role"],
            ))
        await session.flush()

        for b in DEMO_BILLS:
            bill = RentBill(
                bill_no=b["bill_no"],
                tenant_name=b["tenant_name"],
                room_no=b["room_no"],
                bill_type=b["bill_type"],
                amount=b["amount"],
                period_start=b["period_start"],
                period_end=b["period_end"],
                due_date=b["due_date"],
                status=b["status"],
                due_status=b["due_status"],
                current_handler=b["current_handler"],
                current_handler_role=b["current_handler_role"],
                version=1,
                evidence_contract=b["evidence_contract"],
                evidence_payment=b["evidence_payment"],
                evidence_receipt=b["evidence_receipt"],
                evidence_identity=b["evidence_identity"],
                anomaly_reason=b["anomaly_reason"],
            )
            session.add(bill)
            await session.flush()

            if b["bill_no"] == "RB-2026-001":
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="租赁合同_李明.pdf",
                    file_type="application/pdf",
                    evidence_type="contract",
                    uploaded_by="zhangwei",
                ))
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="身份证_李明.jpg",
                    file_type="image/jpeg",
                    evidence_type="identity",
                    uploaded_by="zhangwei",
                ))

            if b["bill_no"] == "RB-2026-005":
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="材料齐全，提交处理",
                    version_at_action=1,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="刘娜",
                    handler_role=Role.MAINTENANCE_COORDINATOR,
                    action="verify",
                    from_status=BillStatus.PROCESSING,
                    to_status=BillStatus.UNDER_REVIEW,
                    remark="核验通过，提交复核",
                    version_at_action=2,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="王强",
                    handler_role=Role.STORE_MANAGER,
                    action="approve",
                    from_status=BillStatus.UNDER_REVIEW,
                    to_status=BillStatus.COMPLETED,
                    remark="复核通过，归档办结",
                    version_at_action=3,
                ))

        await session.commit()


if __name__ == "__main__":
    asyncio.run(seed())
