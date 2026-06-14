import asyncio
import hashlib
from datetime import datetime, timedelta
from database import init_db, async_session
from models import RentBill, DemoUser, BillStatus, DueStatus, BillType, Role, Attachment, ProcessingRecord, AuditNote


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
        "timeout_responsible": None,
        "days_in_status": 1,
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
        "anomaly_reason": "节点超时未处理，责任人：刘娜",
        "timeout_responsible": "liuna",
        "days_in_status": 8,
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
        "timeout_responsible": None,
        "days_in_status": 2,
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
        "anomaly_reason": "节点超时，责任人：张伟；逾期滞纳金账单，全部证据缺失，需租户补齐材料",
        "timeout_responsible": "zhangwei",
        "days_in_status": 10,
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
        "timeout_responsible": None,
        "days_in_status": 0,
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
        "timeout_responsible": None,
        "days_in_status": 2,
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
        "timeout_responsible": None,
        "days_in_status": 3,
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
        "timeout_responsible": None,
        "days_in_status": 2,
    },
]

NODE_DEADLINE_DAYS = {
    BillStatus.PENDING_CORRECTION: 3,
    BillStatus.PROCESSING: 5,
    BillStatus.UNDER_REVIEW: 3,
    BillStatus.REJECTED: 7,
    BillStatus.COMPLETED: 0,
}


def _compute_node_deadline(status, base_time):
    days = NODE_DEADLINE_DAYS.get(status)
    if days and days > 0:
        return base_time + timedelta(days=days)
    return None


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

        role_labels = {
            Role.RENTAL_SPECIALIST: "租务专员",
            Role.MAINTENANCE_COORDINATOR: "维修协调员",
            Role.STORE_MANAGER: "门店经理",
        }
        status_labels = {
            BillStatus.PENDING_CORRECTION: "待补正",
            BillStatus.PROCESSING: "处理中",
            BillStatus.UNDER_REVIEW: "复核中",
            BillStatus.COMPLETED: "办结",
            BillStatus.REJECTED: "已退回",
        }

        for b in DEMO_BILLS:
            now = datetime.utcnow()
            entered_at = now - timedelta(days=b["days_in_status"])
            node_deadline = _compute_node_deadline(b["status"], entered_at)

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
                node_deadline=node_deadline,
                entered_status_at=entered_at,
                timeout_responsible=b["timeout_responsible"],
                created_at=entered_at - timedelta(days=1),
                updated_at=entered_at,
            )
            session.add(bill)
            await session.flush()

            if b["bill_no"] == "RB-2026-001":
                bill.version = 1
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
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="create",
                    from_status=None,
                    to_status=BillStatus.PENDING_CORRECTION,
                    remark="租金账单登记创建，待补全缴费凭证",
                    version_at_action=1,
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content=f"租金账单登记创建，单号：{b['bill_no']}，金额：¥{b['amount']:.2f}，当前状态：{status_labels[b['status']]}，节点期限：3日",
                ))

            if b["bill_no"] == "RB-2026-002":
                bill.version = 2
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="材料齐备，提交处理",
                    version_at_action=1,
                    node_deadline=_compute_node_deadline(BillStatus.PENDING_CORRECTION, entered_at - timedelta(days=5)),
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="刘娜",
                    handler_role=Role.MAINTENANCE_COORDINATOR,
                    action="verify_start",
                    from_status=None,
                    to_status=BillStatus.PROCESSING,
                    remark="节点开始处理，期限5日",
                    version_at_action=2,
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="提交处理：待补正 → 处理中，备注：材料齐备",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="系统",
                    author_role=Role.MAINTENANCE_COORDINATOR,
                    content=f"节点超时预警：{status_labels[b['status']]}状态已超期{max(0, b['days_in_status'] - 5)}天，责任人：刘娜",
                ))

            if b["bill_no"] == "RB-2026-003":
                bill.version = 2
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="提交处理",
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
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="提交处理：待补正 → 处理中",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="刘娜",
                    author_role=Role.MAINTENANCE_COORDINATOR,
                    content="核验通过：处理中 → 复核中，备注：材料齐全，费用核实无误",
                ))

            if b["bill_no"] == "RB-2026-004":
                bill.version = 1
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="create",
                    from_status=None,
                    to_status=BillStatus.PENDING_CORRECTION,
                    remark="逾期滞纳金账单登记，需租户补齐全部证据",
                    version_at_action=1,
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content=f"滞纳金账单登记创建，单号：{b['bill_no']}，金额：¥{b['amount']:.2f}，需补全全部证据材料",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="系统",
                    author_role=Role.RENTAL_SPECIALIST,
                    content=f"节点超时：{status_labels[b['status']]}状态已超期{max(0, b['days_in_status'] - 3)}天，责任人：张伟，已逾期未推进",
                ))

            if b["bill_no"] == "RB-2026-005":
                bill.version = 4
                bill.entered_status_at = entered_at
                d1 = _compute_node_deadline(BillStatus.PENDING_CORRECTION, now - timedelta(days=15))
                d2 = _compute_node_deadline(BillStatus.PROCESSING, now - timedelta(days=12))
                d3 = _compute_node_deadline(BillStatus.UNDER_REVIEW, now - timedelta(days=7))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="create",
                    from_status=None,
                    to_status=BillStatus.PENDING_CORRECTION,
                    remark="账单登记创建",
                    version_at_action=1,
                    node_deadline=d1,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="材料齐全，提交处理",
                    version_at_action=2,
                    node_deadline=d2,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="刘娜",
                    handler_role=Role.MAINTENANCE_COORDINATOR,
                    action="verify",
                    from_status=BillStatus.PROCESSING,
                    to_status=BillStatus.UNDER_REVIEW,
                    remark="核验通过，提交复核",
                    version_at_action=3,
                    node_deadline=d3,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="王强",
                    handler_role=Role.STORE_MANAGER,
                    action="approve",
                    from_status=BillStatus.UNDER_REVIEW,
                    to_status=BillStatus.COMPLETED,
                    remark="复核通过，归档办结",
                    version_at_action=4,
                    node_deadline=None,
                ))
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="租赁合同_吴昊.pdf",
                    file_type="application/pdf",
                    evidence_type="contract",
                    uploaded_by="zhangwei",
                ))
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="缴费凭证_吴昊.jpg",
                    file_type="image/jpeg",
                    evidence_type="payment",
                    uploaded_by="zhangwei",
                ))
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="收据_吴昊.pdf",
                    file_type="application/pdf",
                    evidence_type="receipt",
                    uploaded_by="liuna",
                ))
                session.add(Attachment(
                    bill_id=bill.id,
                    filename="身份证_吴昊.jpg",
                    file_type="image/jpeg",
                    evidence_type="identity",
                    uploaded_by="zhangwei",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="租金账单登记创建",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="提交处理：待补正 → 处理中，材料齐全",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="刘娜",
                    author_role=Role.MAINTENANCE_COORDINATOR,
                    content="核验通过：处理中 → 复核中，金额与合同一致",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="王强",
                    author_role=Role.STORE_MANAGER,
                    content="复核归档：复核中 → 办结，全流程正常完成，无超时",
                ))

            if b["bill_no"] == "RB-2026-006":
                bill.version = 3
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="resubmit",
                    from_status=BillStatus.REJECTED,
                    to_status=BillStatus.PENDING_CORRECTION,
                    remark="重新补正，等待缴费凭证上传",
                    version_at_action=3,
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="重新补正：已退回 → 待补正，备注：租户已转账，待上传凭证",
                ))

            if b["bill_no"] == "RB-2026-007":
                bill.version = 2
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="提交处理",
                    version_at_action=1,
                ))
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="刘娜",
                    handler_role=Role.MAINTENANCE_COORDINATOR,
                    action="verify_processing",
                    from_status=None,
                    to_status=BillStatus.PROCESSING,
                    remark="处理中，正在协调维修事项",
                    version_at_action=2,
                    node_deadline=node_deadline,
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="提交处理：待补正 → 处理中",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="刘娜",
                    author_role=Role.MAINTENANCE_COORDINATOR,
                    content="正在处理：其他费用账单，需与维修方确认明细",
                ))

            if b["bill_no"] == "RB-2026-008":
                bill.version = 3
                bill.entered_status_at = entered_at
                session.add(ProcessingRecord(
                    bill_id=bill.id,
                    handler_name="张伟",
                    handler_role=Role.RENTAL_SPECIALIST,
                    action="submit",
                    from_status=BillStatus.PENDING_CORRECTION,
                    to_status=BillStatus.PROCESSING,
                    remark="提交处理",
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
                    action="return",
                    from_status=BillStatus.UNDER_REVIEW,
                    to_status=BillStatus.REJECTED,
                    remark="缴费凭证金额与合同不符，退回补正",
                    version_at_action=3,
                    node_deadline=node_deadline,
                    anomaly_reason="门店经理复核退回：缴费凭证与合同金额不符，需重新核实",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="张伟",
                    author_role=Role.RENTAL_SPECIALIST,
                    content="提交处理：待补正 → 处理中",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="刘娜",
                    author_role=Role.MAINTENANCE_COORDINATOR,
                    content="核验通过：处理中 → 复核中",
                ))
                session.add(AuditNote(
                    bill_id=bill.id,
                    author_name="王强",
                    author_role=Role.STORE_MANAGER,
                    content="退回补正：复核中 → 已退回，异常：缴费凭证与合同金额不符，需重新核实，补正期限7日",
                ))

        await session.commit()


if __name__ == "__main__":
    asyncio.run(seed())
