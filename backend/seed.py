from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from database import engine, Base, SessionLocal
from models import User, WorkOrder, OperationLog, Appeal
from models import (
    RoleEnum, WorkOrderStatus, PriorityEnum,
    AbnormalType, AppealStatus
)
from auth import hash_password


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_data(db)
    finally:
        db.close()


def seed_data(db: Session):
    if db.query(User).count() > 0:
        print("数据已存在，跳过seed")
        return

    users = [
        User(
            username="advisor",
            password_hash=hash_password("advisor123"),
            full_name="张三 - 服务顾问",
            role=RoleEnum.SERVICE_ADVISOR
        ),
        User(
            username="tech",
            password_hash=hash_password("tech123"),
            full_name="李四 - 维修技师",
            role=RoleEnum.TECHNICIAN
        ),
        User(
            username="manager",
            password_hash=hash_password("manager123"),
            full_name="王五 - 售后经理",
            role=RoleEnum.SERVICE_MANAGER
        ),
        User(
            username="tech2",
            password_hash=hash_password("tech2123"),
            full_name="赵六 - 维修技师",
            role=RoleEnum.TECHNICIAN
        )
    ]
    db.add_all(users)
    db.flush()

    advisor = db.query(User).filter(User.role == RoleEnum.SERVICE_ADVISOR).first()
    tech1 = db.query(User).filter(User.username == "tech").first()
    tech2 = db.query(User).filter(User.username == "tech2").first()
    manager = db.query(User).filter(User.role == RoleEnum.SERVICE_MANAGER).first()

    now = datetime.utcnow()

    db.query(WorkOrder).delete()
    db.query(OperationLog).delete()
    db.query(Appeal).delete()
    db.commit()

    work_orders = [
        WorkOrder(
            order_no=f"WO{202601001}",
            status=WorkOrderStatus.DRAFT,
            priority=PriorityEnum.HIGH,
            abnormal_type=AbnormalType.NORMAL,
            plate_number="京A12345",
            vehicle_model="大众迈腾2023款",
            customer_name="陈先生",
            customer_phone="13800138001",
            mileage=25000,
            appointment_time=now + timedelta(days=1),
            deadline=now + timedelta(days=3),
            fault_description="发动机异响，怠速时明显",
            created_by_id=advisor.id,
            assigned_to_id=tech1.id,
            assigned_time=now
        ),
        WorkOrder(
            order_no=f"WO{202601002}",
            status=WorkOrderStatus.PENDING_REVIEW,
            priority=PriorityEnum.MEDIUM,
            abnormal_type=AbnormalType.MATERIAL_SHORTAGE,
            abnormal_reason="刹车片库存不足，需要调货",
            plate_number="京B67890",
            vehicle_model="丰田凯美瑞2022款",
            customer_name="刘女士",
            customer_phone="13800138002",
            mileage=38000,
            appointment_time=now - timedelta(days=2),
            actual_arrival_time=now - timedelta(days=1, hours=2),
            assigned_time=now - timedelta(days=1),
            repair_start_time=now - timedelta(days=1, hours=1),
            repair_end_time=now - timedelta(hours=6),
            deadline=now + timedelta(days=1),
            fault_description="刹车异响，制动距离变长",
            repair_content="检查刹车系统，发现刹车片磨损严重需要更换",
            parts_used="刹车片-前(缺货中)",
            labor_hours=2,
            evidence="已拍摄刹车片磨损照片",
            created_by_id=advisor.id,
            assigned_to_id=tech1.id
        ),
        WorkOrder(
            order_no=f"WO{202601003}",
            status=WorkOrderStatus.ARCHIVED,
            priority=PriorityEnum.URGENT,
            abnormal_type=AbnormalType.OVERTIME,
            abnormal_reason="故障诊断耗时超出预期，原预计2天实际用了4天",
            plate_number="京C11111",
            vehicle_model="宝马5系2024款",
            customer_name="孙总",
            customer_phone="13800138003",
            mileage=12000,
            appointment_time=now - timedelta(days=6),
            actual_arrival_time=now - timedelta(days=5),
            assigned_time=now - timedelta(days=5),
            repair_start_time=now - timedelta(days=4),
            repair_end_time=now - timedelta(days=1),
            delivery_time=now - timedelta(hours=12),
            follow_up_time=now - timedelta(hours=6),
            deadline=now - timedelta(days=2),
            fault_description="变速箱顿挫，换挡不顺畅",
            repair_content="更换变速箱阀体，重新编程变速箱控制单元",
            parts_used="变速箱阀体总成,变速箱油8L",
            labor_hours=16,
            evidence="维修全程录像，更换零件照片留存",
            review_comment="虽然超时但维修质量良好，已向客户解释说明",
            follow_up_result="客户表示理解，对维修结果满意",
            created_by_id=advisor.id,
            assigned_to_id=tech2.id
        ),
        WorkOrder(
            order_no=f"WO{202601004}",
            status=WorkOrderStatus.DRAFT,
            priority=PriorityEnum.LOW,
            abnormal_type=AbnormalType.RETURN_FOR_CORRECTION,
            abnormal_reason="维修内容填写不完整，缺少故障代码信息",
            plate_number="京D22222",
            vehicle_model="本田雅阁2021款",
            customer_name="周先生",
            customer_phone="13800138004",
            mileage=56000,
            appointment_time=now - timedelta(days=1),
            actual_arrival_time=now - timedelta(hours=8),
            deadline=now + timedelta(days=2),
            fault_description="空调制冷效果差",
            repair_content="检查空调系统",
            parts_used="",
            labor_hours=1,
            created_by_id=advisor.id,
            assigned_to_id=tech2.id,
            assigned_time=now - timedelta(hours=6)
        ),
        WorkOrder(
            order_no=f"WO{202601005}",
            status=WorkOrderStatus.DRAFT,
            priority=PriorityEnum.HIGH,
            abnormal_type=AbnormalType.STATUS_CONFLICT,
            abnormal_reason="系统状态异常，已提交复核但状态仍为草稿，存在状态冲突",
            plate_number="京E33333",
            vehicle_model="奥迪A6L 2024款",
            customer_name="吴总",
            customer_phone="13800138005",
            mileage=18000,
            appointment_time=now - timedelta(days=3),
            actual_arrival_time=now - timedelta(days=2),
            assigned_time=now - timedelta(days=2),
            repair_start_time=now - timedelta(days=1, hours=2),
            repair_end_time=now - timedelta(hours=10),
            deadline=now - timedelta(hours=2),
            fault_description="仪表盘故障灯亮，发动机动力下降",
            repair_content="诊断故障灯，更换氧传感器",
            parts_used="氧传感器x1,密封垫x1",
            labor_hours=4,
            evidence="已拍摄故障码照片和更换零件照片",
            created_by_id=advisor.id,
            assigned_to_id=tech1.id
        )
    ]
    db.add_all(work_orders)
    db.flush()

    for i, wo in enumerate(work_orders):
        db.add(OperationLog(
            work_order_id=wo.id,
            user_id=advisor.id,
            action="创建工单",
            old_status=None,
            new_status=wo.status.value,
            details=f"服务顾问{advisor.full_name}创建维修工单"
        ))

    wo2 = db.query(WorkOrder).filter(WorkOrder.order_no == f"WO{202601002}").first()
    if wo2:
        db.add(OperationLog(
            work_order_id=wo2.id,
            user_id=tech1.id,
            action="开始维修",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.DRAFT.value,
            details="技师开始维修检查，发现缺料"
        ))
        db.add(OperationLog(
            work_order_id=wo2.id,
            user_id=tech1.id,
            action="提交复核",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.PENDING_REVIEW.value,
            details="技师完成维修检查，提交售后经理复核，因缺料标记异常"
        ))

    wo3 = db.query(WorkOrder).filter(WorkOrder.order_no == f"WO{202601003}").first()
    if wo3:
        db.add(OperationLog(
            work_order_id=wo3.id,
            user_id=tech2.id,
            action="开始维修",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.DRAFT.value,
            details="技师开始故障诊断"
        ))
        db.add(OperationLog(
            work_order_id=wo3.id,
            user_id=tech2.id,
            action="完成维修",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.PENDING_REVIEW.value,
            details="技师完成变速箱维修，因超时标记异常"
        ))
        db.add(OperationLog(
            work_order_id=wo3.id,
            user_id=manager.id,
            action="复核通过",
            old_status=WorkOrderStatus.PENDING_REVIEW.value,
            new_status=WorkOrderStatus.ARCHIVED.value,
            details="售后经理复核通过，同意归档"
        ))

    wo4 = db.query(WorkOrder).filter(WorkOrder.order_no == f"WO{202601004}").first()
    if wo4:
        db.add(OperationLog(
            work_order_id=wo4.id,
            user_id=manager.id,
            action="退回补正",
            old_status=WorkOrderStatus.PENDING_REVIEW.value,
            new_status=WorkOrderStatus.DRAFT.value,
            details="售后经理审核发现维修内容不完整，退回补正"
        ))

    wo5 = db.query(WorkOrder).filter(WorkOrder.order_no == f"WO{202601005}").first()
    if wo5:
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=tech1.id,
            action="开始维修",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.DRAFT.value,
            details="技师开始故障诊断和维修"
        ))
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=tech1.id,
            action="完成维修",
            old_status=WorkOrderStatus.DRAFT.value,
            new_status=WorkOrderStatus.DRAFT.value,
            details="技师完成维修，但系统状态未正常更新，出现状态冲突"
        ))
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=tech1.id,
            action="提交申诉",
            old_status=None,
            new_status=None,
            details="技师提交状态冲突申诉，请求恢复正常流转"
        ))

    appeals = [
        Appeal(
            work_order_id=wo3.id,
            user_id=tech2.id,
            status=AppealStatus.RESOLVED,
            appeal_type=AbnormalType.OVERTIME,
            reason="变速箱故障复杂，需要厂家技术支持，导致维修超时",
            handler_comment="情况属实，已与客户沟通达成谅解",
            correction_content="已补充厂家技术支持沟通记录",
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=1)
        ),
        Appeal(
            work_order_id=wo4.id,
            user_id=tech2.id,
            status=AppealStatus.REJECTED,
            appeal_type=AbnormalType.RETURN_FOR_CORRECTION,
            reason="维修时未记录故障代码，系统提示需要补充",
            handler_comment="请补充具体的故障码P0xxx以及检测报告",
            created_at=now - timedelta(hours=3),
            updated_at=now - timedelta(hours=1)
        ),
        Appeal(
            work_order_id=wo5.id,
            user_id=tech1.id,
            status=AppealStatus.RESUBMITTED,
            appeal_type=AbnormalType.STATUS_CONFLICT,
            reason="维修完成后提交复核，但工单状态仍停留在草稿，存在状态冲突",
            handler_comment="已受理，正在核实状态冲突原因，请补充维修完成证据",
            correction_content="已补充维修完成照片、检测报告和零件更换记录，确认维修已完成",
            created_at=now - timedelta(days=1, hours=2),
            updated_at=now - timedelta(hours=5)
        )
    ]
    db.add_all(appeals)
    db.flush()

    appeal5 = db.query(Appeal).filter(Appeal.work_order_id == wo5.id).first()
    if appeal5:
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=manager.id,
            action="受理申诉",
            old_status="提交",
            new_status="受理",
            details="售后经理受理状态冲突申诉，正在核实"
        ))
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=manager.id,
            action="驳回申诉",
            old_status="受理",
            new_status="驳回补正",
            details="售后经理驳回申诉，要求补充维修完成证据"
        ))
        db.add(OperationLog(
            work_order_id=wo5.id,
            user_id=tech1.id,
            action="再次提交",
            old_status="驳回补正",
            new_status="再次提交",
            details="技师补充维修证据后再次提交申诉"
        ))

    db.commit()
    print("数据库seed完成！")
    print("演示账号:")
    print("  服务顾问: advisor / advisor123")
    print("  维修技师: tech / tech123")
    print("  维修技师: tech2 / tech2123")
    print("  售后经理: manager / manager123")
    print(f"已创建5条演示工单，覆盖五种状态和异常类型")


if __name__ == "__main__":
    init_db()
