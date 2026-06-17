from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from .db import (
    SessionLocal, init_db, User, WorkOrder, RepairReport,
    MasterAcceptance, AcceptanceRevisit, AuditTrail, ImportBatch
)


def seed_users(db: Session):
    users = [
        {"username": "rental01", "password": "123456", "role": User.ROLE_RENTAL_SPECIALIST, "name": "王租务"},
        {"username": "coord01", "password": "123456", "role": User.ROLE_MAINTENANCE_COORDINATOR, "name": "李协调"},
        {"username": "manager01", "password": "123456", "role": User.ROLE_STORE_MANAGER, "name": "张经理"},
    ]
    for u in users:
        existing = db.query(User).filter(User.username == u["username"]).first()
        if not existing:
            db.add(User(**u))
    db.commit()


def seed_demo_data(db: Session):
    if db.query(WorkOrder).count() > 0:
        return

    users = {u.username: u for u in db.query(User).all()}
    rental = users["rental01"]
    coord = users["coord01"]
    manager = users["manager01"]

    batch = ImportBatch(
        batch_no="BATCH202601001",
        filename="demo_import.xlsx",
        total_count=3,
        success_count=3,
        fail_count=0,
        imported_by=rental.id,
    )
    db.add(batch)
    db.flush()

    orders_data = [
        {
            "order_no": "WO202601001",
            "apartment_no": "A栋301",
            "facility_type": "水电",
            "facility_name": "厨房水龙头",
            "description": "水龙头漏水，需要更换密封圈",
            "priority": "high",
            "status": WorkOrder.STATUS_PENDING_DISPATCH,
            "reporter_id": rental.id,
            "current_queue": "rental",
            "queue_owner": User.ROLE_LABELS[User.ROLE_RENTAL_SPECIALIST],
            "deadline": datetime.now() + timedelta(days=2),
            "source_type": "online",
            "has_report": True,
            "has_acceptance": False,
            "has_revisit": False,
        },
        {
            "order_no": "WO202601002",
            "apartment_no": "B栋502",
            "facility_type": "家电",
            "facility_name": "空调",
            "description": "空调不制冷，疑似缺氟",
            "priority": "medium",
            "status": WorkOrder.STATUS_IN_PROGRESS,
            "reporter_id": rental.id,
            "coordinator_id": coord.id,
            "current_queue": "coordination",
            "queue_owner": User.ROLE_LABELS[User.ROLE_MAINTENANCE_COORDINATOR],
            "deadline": datetime.now() + timedelta(days=1),
            "source_type": "imported",
            "import_batch_id": batch.id,
            "has_diff": True,
            "has_report": True,
            "has_acceptance": True,
            "acceptance_incomplete": True,
            "has_revisit": False,
        },
        {
            "order_no": "WO202601003",
            "apartment_no": "C栋101",
            "facility_type": "家具",
            "facility_name": "衣柜门",
            "description": "衣柜门铰链损坏，开关不顺畅",
            "priority": "low",
            "status": WorkOrder.STATUS_CLOSED,
            "reporter_id": rental.id,
            "coordinator_id": coord.id,
            "manager_id": manager.id,
            "current_queue": "management",
            "queue_owner": User.ROLE_LABELS[User.ROLE_STORE_MANAGER],
            "deadline": datetime.now() - timedelta(days=1),
            "source_type": "imported",
            "import_batch_id": batch.id,
            "has_report": True,
            "has_acceptance": True,
            "has_revisit": True,
        },
        {
            "order_no": "WO202601004",
            "apartment_no": "A栋705",
            "facility_type": "水电",
            "facility_name": "卫生间马桶",
            "description": "马桶冲水无力，需要维修",
            "priority": "urgent",
            "status": WorkOrder.STATUS_IN_PROGRESS,
            "reporter_id": rental.id,
            "coordinator_id": coord.id,
            "manager_id": manager.id,
            "current_queue": "management",
            "queue_owner": User.ROLE_LABELS[User.ROLE_STORE_MANAGER],
            "deadline": datetime.now() + timedelta(hours=8),
            "source_type": "online",
            "has_report": True,
            "has_acceptance": True,
            "acceptance_incomplete": False,
            "has_revisit": True,
            "revisit_incomplete": True,
        },
        {
            "order_no": "WO202601005",
            "apartment_no": "D栋203",
            "facility_type": "家电",
            "facility_name": "洗衣机",
            "description": "洗衣机不排水，需要检修",
            "priority": "high",
            "status": WorkOrder.STATUS_IN_PROGRESS,
            "reporter_id": rental.id,
            "coordinator_id": coord.id,
            "manager_id": manager.id,
            "current_queue": "management",
            "queue_owner": User.ROLE_LABELS[User.ROLE_STORE_MANAGER],
            "deadline": datetime.now() + timedelta(days=1),
            "source_type": "imported",
            "import_batch_id": batch.id,
            "has_report": True,
            "has_acceptance": True,
            "acceptance_incomplete": False,
            "has_revisit": False,
            "revisit_incomplete": True,
        },
    ]

    for od in orders_data:
        has_report = od.pop("has_report", False)
        has_acceptance = od.pop("has_acceptance", False)
        has_revisit = od.pop("has_revisit", False)
        acceptance_incomplete = od.pop("acceptance_incomplete", False)
        revisit_incomplete = od.pop("revisit_incomplete", False)

        wo = WorkOrder(**od)
        db.add(wo)
        db.flush()

        if has_report:
            db.add(RepairReport(
                work_order_id=wo.id,
                reporter_id=rental.id,
                report_time=datetime.now() - timedelta(days=1),
                facility_type=wo.facility_type,
                facility_name=wo.facility_name,
                fault_description=wo.description,
                photos=["photo_report_1.jpg", "photo_report_2.jpg"],
                contact_name="租客" + wo.apartment_no,
                contact_phone="13800001234",
            ))

        if has_acceptance:
            ma = MasterAcceptance(
                work_order_id=wo.id,
                master_name="赵师傅",
                accept_time=datetime.now() - timedelta(hours=12),
                arrival_time=datetime.now() - timedelta(hours=10),
                diagnosis="初步排查" if not acceptance_incomplete else None,
                repair_plan="标准维修方案" if not acceptance_incomplete else None,
                photos_before=["photo_before_1.jpg"] if not acceptance_incomplete else [],
                parts_used=[] if acceptance_incomplete else [{"name": "密封圈", "qty": 1}],
                is_complete=not acceptance_incomplete,
                completion_note=None if acceptance_incomplete else "维修完成，测试正常",
                exception_note="师傅接单信息不完整：缺少诊断说明、维修方案和维修照片" if acceptance_incomplete else None,
            )
            db.add(ma)

        if has_revisit:
            ar = AcceptanceRevisit(
                work_order_id=wo.id,
                inspector_id=manager.id,
                revisit_time=datetime.now() - timedelta(hours=2),
                result="pass" if not revisit_incomplete else "pending",
                photos_after=["photo_after_1.jpg"] if not revisit_incomplete else [],
                tenant_signature="租客A" if not revisit_incomplete else None,
                revisit_note="验收通过，租客满意" if not revisit_incomplete else None,
                feedback_score=5 if not revisit_incomplete else None,
                exception_note=None if not revisit_incomplete else "验收回访信息不完整：缺少回访照片、租客签字和评分",
            )
            db.add(ar)

        db.add(AuditTrail(
            work_order_id=wo.id,
            user_id=rental.id,
            user_name=rental.name,
            action="create",
            old_status=None,
            new_status=wo.status if wo.status == WorkOrder.STATUS_PENDING_DISPATCH else WorkOrder.STATUS_PENDING_DISPATCH,
            remark="租务专员提交维修工单",
        ))

        if wo.status != WorkOrder.STATUS_PENDING_DISPATCH:
            db.add(AuditTrail(
                work_order_id=wo.id,
                user_id=coord.id,
                user_name=coord.name,
                action="dispatch",
                old_status=WorkOrder.STATUS_PENDING_DISPATCH,
                new_status=WorkOrder.STATUS_IN_PROGRESS,
                remark="维修协调员派发工单",
            ))

        if wo.current_queue == "management" and wo.status == WorkOrder.STATUS_IN_PROGRESS:
            db.add(AuditTrail(
                work_order_id=wo.id,
                user_id=coord.id,
                user_name=coord.name,
                action="submit_to_manager",
                old_status=WorkOrder.STATUS_IN_PROGRESS,
                new_status=WorkOrder.STATUS_IN_PROGRESS,
                remark="维修协调员提交工单至经理队列",
            ))

        if wo.status == WorkOrder.STATUS_CLOSED:
            db.add(AuditTrail(
                work_order_id=wo.id,
                user_id=manager.id,
                user_name=manager.name,
                action="close",
                old_status=WorkOrder.STATUS_IN_PROGRESS,
                new_status=WorkOrder.STATUS_CLOSED,
                remark="门店经理确认关闭工单",
            ))

    from .db import WorkOrderDiff
    wo2 = db.query(WorkOrder).filter(WorkOrder.order_no == "WO202601002").first()
    if wo2:
        diffs = [
            {"field_name": "facility_name", "field_label": "设施名称", "online_value": "空调挂机", "imported_value": "空调"},
            {"field_name": "priority", "field_label": "优先级", "online_value": "high", "imported_value": "medium"},
            {"field_name": "description", "field_label": "故障描述", "online_value": "空调完全不制冷，开机无反应", "imported_value": "空调不制冷，疑似缺氟"},
        ]
        for d in diffs:
            db.add(WorkOrderDiff(work_order_id=wo2.id, **d))

    db.commit()


def seed_all():
    init_db()
    db = SessionLocal()
    try:
        seed_users(db)
        seed_demo_data(db)
    finally:
        db.close()
