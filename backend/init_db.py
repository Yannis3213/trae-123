from app.database import Base, engine, SessionLocal
from app.models import User, BaggageEvent, AuditTrail, BatchResult
from datetime import datetime, timedelta
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def init_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        users = [
            User(
                username="zjy01",
                password_hash=pwd_context.hash("123456"),
                role="值机员",
                real_name="张值机"
            ),
            User(
                username="lzg01",
                password_hash=pwd_context.hash("123456"),
                role="行李主管",
                real_name="李主管"
            ),
            User(
                username="wzd01",
                password_hash=pwd_context.hash("123456"),
                role="站点经理",
                real_name="王经理"
            )
        ]
        db.add_all(users)
        db.flush()

        now = datetime.now()
        events = [
            {
                "event_no": "BAG-2026-0001",
                "event_type": "遗失行李",
                "passenger_name": "张三",
                "flight_no": "CA1234",
                "flight_date": now - timedelta(days=2),
                "baggage_tag": "CA123456",
                "baggage_description": "黑色28寸拉杆箱，内有衣物和笔记本电脑",
                "responsible_person": "张值机",
                "priority": "高",
                "deadline": now + timedelta(hours=24),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "待核验",
                "version": 1,
                "abnormal_tags": "高优先级,近7天",
                "queue_type": "值机员队列",
                "is_overdue": False,
            },
            {
                "event_no": "BAG-2026-0002",
                "event_type": "查找派单",
                "passenger_name": "李四",
                "flight_no": "MU5678",
                "flight_date": now - timedelta(days=1),
                "baggage_tag": "MU789012",
                "baggage_description": "蓝色24寸行李箱，贴有易碎标签",
                "responsible_person": "张值机",
                "priority": "普通",
                "deadline": now + timedelta(hours=48),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "待核验",
                "version": 1,
                "abnormal_tags": "",
                "queue_type": "值机员队列",
                "is_overdue": False,
            },
            {
                "event_no": "BAG-2026-0003",
                "event_type": "赔付确认",
                "passenger_name": "王五",
                "flight_no": "CZ9012",
                "flight_date": now - timedelta(days=3),
                "baggage_tag": "CZ345678",
                "baggage_description": "银色20寸登机箱，内有商务文件",
                "responsible_person": "张值机",
                "priority": "高",
                "deadline": now - timedelta(hours=12),
                "current_handler": "李主管",
                "current_handler_role": "行李主管",
                "status": "待核验",
                "version": 2,
                "abnormal_tags": "高优先级,逾期,近7天",
                "queue_type": "行李主管队列",
                "is_overdue": True,
                "result": "已联系失主，确认赔付金额5000元",
                "attachments": "赔付申请单.pdf,行李照片.jpg",
                "abnormal_reason": "逾期",
            },
            {
                "event_no": "BAG-2026-0004",
                "event_type": "遗失行李",
                "passenger_name": "赵六",
                "flight_no": "HU3456",
                "flight_date": now - timedelta(days=5),
                "baggage_tag": "HU901234",
                "baggage_description": "红色26寸旅行箱，绑有黄色行李带",
                "responsible_person": "李主管",
                "priority": "紧急",
                "deadline": now + timedelta(hours=6),
                "current_handler": "李主管",
                "current_handler_role": "行李主管",
                "status": "待核验",
                "version": 1,
                "abnormal_tags": "紧急,近7天,VIP旅客",
                "queue_type": "行李主管队列",
                "is_overdue": False,
                "result": "行李已在中转仓找到，安排明日配送",
                "attachments": "行李查找记录.xlsx",
            },
            {
                "event_no": "BAG-2026-0005",
                "event_type": "查找派单",
                "passenger_name": "孙七",
                "flight_no": "3U8765",
                "flight_date": now - timedelta(days=10),
                "baggage_tag": "3U567890",
                "baggage_description": "黑色双肩包，内有相机设备",
                "responsible_person": "李主管",
                "priority": "普通",
                "deadline": now - timedelta(days=5),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "核验失败",
                "version": 3,
                "abnormal_tags": "逾期,超7天,材料缺失",
                "queue_type": "值机员队列",
                "is_overdue": True,
                "result": "查找超过15天未找到，启动赔付流程",
                "reject_reason": "缺少行李价值证明材料",
                "audit_remark": "请补充购票凭证和物品清单",
                "attachments": "查找记录.pdf",
                "rollback_queue": "值机员队列",
                "correction_handler": "张值机",
                "correction_handler_role": "值机员",
                "abnormal_reason": "缺少行李价值证明材料",
            },
            {
                "event_no": "BAG-2026-0006",
                "event_type": "赔付确认",
                "passenger_name": "周八",
                "flight_no": "CA9876",
                "flight_date": now - timedelta(days=8),
                "baggage_tag": "CA234567",
                "baggage_description": "白色28寸行李箱，内有婴儿用品",
                "responsible_person": "王经理",
                "priority": "高",
                "deadline": now + timedelta(hours=12),
                "current_handler": "王经理",
                "current_handler_role": "站点经理",
                "status": "核验完成",
                "version": 4,
                "abnormal_tags": "高优先级,近7天",
                "queue_type": "站点经理队列",
                "is_overdue": False,
                "result": "已完成赔付8000元，旅客无异议",
                "audit_remark": "赔付流程合规，材料齐全，同意结案",
                "attachments": "赔付协议书.pdf,签收单.jpg",
            },
            {
                "event_no": "BAG-2026-0007",
                "event_type": "遗失行李",
                "passenger_name": "吴九",
                "flight_no": "MU1111",
                "flight_date": now - timedelta(days=4),
                "baggage_tag": "MU111111",
                "baggage_description": "棕色22寸皮质行李箱，有明显划痕",
                "responsible_person": "张值机",
                "priority": "普通",
                "deadline": now + timedelta(hours=72),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "核验失败",
                "version": 2,
                "abnormal_tags": "近7天,材料不全",
                "queue_type": "值机员队列",
                "is_overdue": False,
                "reject_reason": "缺少行李牌照片",
                "audit_remark": "请补充行李牌原件照片",
                "rollback_queue": "值机员队列",
                "correction_handler": "张值机",
                "correction_handler_role": "值机员",
                "abnormal_reason": "缺证据",
            },
            {
                "event_no": "BAG-2026-0008",
                "event_type": "查找派单",
                "passenger_name": "郑十",
                "flight_no": "CZ2222",
                "flight_date": now - timedelta(days=6),
                "baggage_tag": "CZ222222",
                "baggage_description": "绿色26寸行李箱，内有科研设备",
                "responsible_person": "李主管",
                "priority": "紧急",
                "deadline": now - timedelta(hours=6),
                "current_handler": "李主管",
                "current_handler_role": "行李主管",
                "status": "待核验",
                "version": 1,
                "abnormal_tags": "紧急,逾期,近7天,贵重物品",
                "queue_type": "行李主管队列",
                "is_overdue": True,
                "result": "设备已找到，功能完好，等待旅客确认领取",
                "abnormal_reason": "逾期",
            },
            {
                "event_no": "BAG-2026-0009",
                "event_type": "赔付确认",
                "passenger_name": "冯十一",
                "flight_no": "MU3333",
                "flight_date": now - timedelta(days=12),
                "baggage_tag": "MU333333",
                "baggage_description": "灰色30寸行李箱，内有化妆品和衣物",
                "responsible_person": "王经理",
                "priority": "普通",
                "deadline": now - timedelta(days=3),
                "current_handler": "李主管",
                "current_handler_role": "行李主管",
                "status": "核验失败",
                "version": 4,
                "abnormal_tags": "超7天,越权操作",
                "queue_type": "行李主管队列",
                "is_overdue": True,
                "result": "赔付3000元已协商一致",
                "reject_reason": "站点经理驳回：赔付金额需提供消费凭证佐证",
                "audit_remark": "需补充消费凭证后重新提交",
                "attachments": "",
                "rollback_queue": "行李主管队列",
                "correction_handler": "李主管",
                "correction_handler_role": "行李主管",
                "abnormal_reason": "缺证据",
            },
            {
                "event_no": "BAG-2026-0010",
                "event_type": "遗失行李",
                "passenger_name": "陈十二",
                "flight_no": "CA4444",
                "flight_date": now - timedelta(days=8),
                "baggage_tag": "CA444444",
                "baggage_description": "粉色28寸行李箱，贴有姓名贴",
                "responsible_person": "李主管",
                "priority": "高",
                "deadline": now - timedelta(days=2),
                "current_handler": "王经理",
                "current_handler_role": "站点经理",
                "status": "待核验",
                "version": 3,
                "abnormal_tags": "高优先级,超7天,旧版本风险",
                "queue_type": "站点经理队列",
                "is_overdue": True,
                "result": "行李已找回并归还旅客",
                "attachments": "归还签收单.pdf,行李照片.jpg",
                "abnormal_reason": "逾期",
            },
            {
                "event_no": "BAG-2026-0011",
                "event_type": "查找派单",
                "passenger_name": "魏十三",
                "flight_no": "CZ5555",
                "flight_date": now - timedelta(days=3),
                "baggage_tag": "CZ555555",
                "baggage_description": "军绿色双肩背包，内有电子产品",
                "responsible_person": "张值机",
                "priority": "紧急",
                "deadline": now + timedelta(hours=3),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "待核验",
                "version": 1,
                "abnormal_tags": "紧急,近7天,缺证据",
                "queue_type": "值机员队列",
                "is_overdue": False,
                "abnormal_reason": "缺证据",
            },
            {
                "event_no": "BAG-2026-0012",
                "event_type": "赔付确认",
                "passenger_name": "蒋十四",
                "flight_no": "HU6666",
                "flight_date": now - timedelta(days=15),
                "baggage_tag": "HU666666",
                "baggage_description": "深蓝色24寸行李箱，内有学术资料",
                "responsible_person": "王经理",
                "priority": "高",
                "deadline": now - timedelta(days=7),
                "current_handler": "张值机",
                "current_handler_role": "值机员",
                "status": "核验失败",
                "version": 5,
                "abnormal_tags": "超7天,逾期,多次驳回,状态冲突风险",
                "queue_type": "值机员队列",
                "is_overdue": True,
                "result": "已确认赔付12000元",
                "reject_reason": "版本不一致，存在状态冲突；赔付金额超过权限，需站点经理审批",
                "audit_remark": "多次提交版本冲突，请刷新后重新操作；赔付金额需站点经理审批",
                "attachments": "赔付申请.pdf",
                "rollback_queue": "值机员队列",
                "correction_handler": "张值机",
                "correction_handler_role": "值机员",
                "abnormal_reason": "状态冲突",
            },
        ]

        for event_data in events:
            event = BaggageEvent(**event_data)
            db.add(event)

        db.flush()

        audit_trails = [
            AuditTrail(
                event_id=3,
                event_no="BAG-2026-0003",
                operator="张值机",
                operator_role="值机员",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="材料已补齐，提交主管核验"
            ),
            AuditTrail(
                event_id=3,
                event_no="BAG-2026-0003",
                operator="张值机",
                operator_role="值机员",
                action="更新材料",
                old_status="待核验",
                new_status="待核验",
                remark="补充了行李价值证明"
            ),
            AuditTrail(
                event_id=5,
                event_no="BAG-2026-0005",
                operator="李主管",
                operator_role="行李主管",
                action="提交核验",
                old_status="待核验",
                new_status="待核验",
                remark="查找完成，提交经理审核"
            ),
            AuditTrail(
                event_id=5,
                event_no="BAG-2026-0005",
                operator="王经理",
                operator_role="站点经理",
                action="核验驳回",
                old_status="待核验",
                new_status="核验失败",
                remark="缺少行李价值证明材料；回退队列：值机员队列，补正责任人：张值机(值机员)；异常原因：缺少行李价值证明材料"
            ),
            AuditTrail(
                event_id=6,
                event_no="BAG-2026-0006",
                operator="张值机",
                operator_role="值机员",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="材料齐全，提交主管"
            ),
            AuditTrail(
                event_id=6,
                event_no="BAG-2026-0006",
                operator="李主管",
                operator_role="行李主管",
                action="审核通过",
                old_status="待核验",
                new_status="待核验",
                remark="赔付金额合理，提交经理"
            ),
            AuditTrail(
                event_id=6,
                event_no="BAG-2026-0006",
                operator="王经理",
                operator_role="站点经理",
                action="核验通过",
                old_status="待核验",
                new_status="核验完成",
                remark="赔付流程合规，材料齐全，同意结案"
            ),
            AuditTrail(
                event_id=7,
                event_no="BAG-2026-0007",
                operator="张值机",
                operator_role="值机员",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="初始提交"
            ),
            AuditTrail(
                event_id=7,
                event_no="BAG-2026-0007",
                operator="李主管",
                operator_role="行李主管",
                action="核验驳回",
                old_status="待核验",
                new_status="核验失败",
                remark="缺少行李牌照片；回退队列：值机员队列，补正责任人：张值机(值机员)；异常原因：缺证据"
            ),
            AuditTrail(
                event_id=9,
                event_no="BAG-2026-0009",
                operator="李主管",
                operator_role="行李主管",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="赔付协商完成，提交经理审批"
            ),
            AuditTrail(
                event_id=9,
                event_no="BAG-2026-0009",
                operator="王经理",
                operator_role="站点经理",
                action="核验驳回",
                old_status="待核验",
                new_status="核验失败",
                remark="站点经理驳回：赔付金额需提供消费凭证佐证；回退队列：行李主管队列，补正责任人：李主管(行李主管)；异常原因：缺证据"
            ),
            AuditTrail(
                event_id=10,
                event_no="BAG-2026-0010",
                operator="张值机",
                operator_role="值机员",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="初始提交"
            ),
            AuditTrail(
                event_id=10,
                event_no="BAG-2026-0010",
                operator="李主管",
                operator_role="行李主管",
                action="提交核验",
                old_status="待核验",
                new_status="待核验",
                remark="行李已找回，提交经理审批结案"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="张值机",
                operator_role="值机员",
                action="提交核验",
                old_status=None,
                new_status="待核验",
                remark="赔付协商完成"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="李主管",
                operator_role="行李主管",
                action="核验驳回",
                old_status="待核验",
                new_status="核验失败",
                remark="赔付金额超过主管权限；回退队列：值机员队列，补正责任人：张值机(值机员)；异常原因：越权"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="张值机",
                operator_role="值机员",
                action="补正材料",
                old_status="核验失败",
                new_status="待核验",
                remark="补正责任人：张值机(值机员)；更新材料：补充了消费凭证"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="李主管",
                operator_role="行李主管",
                action="提交核验",
                old_status="待核验",
                new_status="待核验",
                remark="再次提交经理审批"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="王经理",
                operator_role="站点经理",
                action="核验驳回",
                old_status="待核验",
                new_status="核验失败",
                remark="版本不一致存在状态冲突；回退队列：行李主管队列，补正责任人：李主管(行李主管)；异常原因：状态冲突"
            ),
        ]

        db.add_all(audit_trails)

        batch_results = [
            BatchResult(
                batch_no="BATCH-20260618-A1B2C3",
                event_id=5,
                event_no="BAG-2026-0005",
                event_version=3,
                success=False,
                fail_reason="缺证据",
                fail_detail="附件或处理结果不完整，无法通过核验",
                rollback_queue="行李主管队列",
                correction_handler="李主管",
                correction_handler_role="行李主管",
                abnormal_reason="缺证据",
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验"
            ),
            BatchResult(
                batch_no="BATCH-20260618-A1B2C3",
                event_id=6,
                event_no="BAG-2026-0006",
                event_version=4,
                success=True,
                rollback_queue=None,
                correction_handler=None,
                correction_handler_role=None,
                abnormal_reason=None,
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验"
            ),
            BatchResult(
                batch_no="BATCH-20260618-X9Y8Z7",
                event_id=3,
                event_no="BAG-2026-0003",
                event_version=2,
                success=False,
                fail_reason="逾期",
                fail_detail="逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题",
                rollback_queue="行李主管队列",
                correction_handler="李主管",
                correction_handler_role="行李主管",
                abnormal_reason="逾期",
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验-逾期缺材料混合批次"
            ),
            BatchResult(
                batch_no="BATCH-20260618-X9Y8Z7",
                event_id=9,
                event_no="BAG-2026-0009",
                event_version=4,
                success=False,
                fail_reason="缺证据",
                fail_detail="附件或处理结果不完整，无法通过核验",
                rollback_queue="行李主管队列",
                correction_handler="李主管",
                correction_handler_role="行李主管",
                abnormal_reason="缺证据",
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验-逾期缺材料混合批次"
            ),
            BatchResult(
                batch_no="BATCH-20260618-X9Y8Z7",
                event_id=8,
                event_no="BAG-2026-0008",
                event_version=1,
                success=False,
                fail_reason="逾期",
                fail_detail="逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题",
                rollback_queue="行李主管队列",
                correction_handler="李主管",
                correction_handler_role="行李主管",
                abnormal_reason="逾期",
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验-逾期缺材料混合批次"
            ),
            BatchResult(
                batch_no="BATCH-20260618-X9Y8Z7",
                event_id=12,
                event_no="BAG-2026-0012",
                event_version=5,
                success=False,
                fail_reason="状态冲突",
                fail_detail="状态冲突：版本号不一致(v5≠v3)，请刷新后重试",
                rollback_queue="值机员队列",
                correction_handler="张值机",
                correction_handler_role="值机员",
                abnormal_reason="状态冲突",
                operator="王经理",
                operator_role="站点经理",
                audit_remark="月底批量核验-逾期缺材料混合批次"
            ),
        ]
        db.add_all(batch_results)

        batch_audit_trails = [
            AuditTrail(
                event_id=5,
                event_no="BAG-2026-0005",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验失败",
                old_status="待核验",
                new_status="待核验",
                remark="批次号：BATCH-20260618-A1B2C3；失败原因：缺证据；详情：附件或处理结果不完整，无法通过核验；备注：月底批量核验"
            ),
            AuditTrail(
                event_id=6,
                event_no="BAG-2026-0006",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验通过",
                old_status="待核验",
                new_status="核验完成",
                remark="批次号：BATCH-20260618-A1B2C3；备注：月底批量核验"
            ),
            AuditTrail(
                event_id=3,
                event_no="BAG-2026-0003",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验失败",
                old_status="待核验",
                new_status="待核验",
                remark="批次号：BATCH-20260618-X9Y8Z7；失败原因：逾期；详情：逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题；备注：月底批量核验-逾期缺材料混合批次"
            ),
            AuditTrail(
                event_id=9,
                event_no="BAG-2026-0009",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验失败",
                old_status="待核验",
                new_status="待核验",
                remark="批次号：BATCH-20260618-X9Y8Z7；失败原因：缺证据；详情：附件或处理结果不完整，无法通过核验；备注：月底批量核验-逾期缺材料混合批次"
            ),
            AuditTrail(
                event_id=8,
                event_no="BAG-2026-0008",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验失败",
                old_status="待核验",
                new_status="待核验",
                remark="批次号：BATCH-20260618-X9Y8Z7；失败原因：逾期；详情：逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题；备注：月底批量核验-逾期缺材料混合批次"
            ),
            AuditTrail(
                event_id=12,
                event_no="BAG-2026-0012",
                operator="王经理",
                operator_role="站点经理",
                action="批量核验失败",
                old_status="待核验",
                new_status="待核验",
                remark="批次号：BATCH-20260618-X9Y8Z7；失败原因：状态冲突；详情：状态冲突：版本号不一致(v5≠v3)，请刷新后重试；备注：月底批量核验-逾期缺材料混合批次"
            ),
        ]
        db.add_all(batch_audit_trails)

        for event_id, batch_no, fail_reason, remark in [
            (5, "BATCH-20260618-A1B2C3", "缺证据", "月底批量核验"),
            (3, "BATCH-20260618-X9Y8Z7", "逾期", "月底批量核验-逾期缺材料混合批次"),
            (9, "BATCH-20260618-X9Y8Z7", "缺证据", "月底批量核验-逾期缺材料混合批次"),
            (8, "BATCH-20260618-X9Y8Z7", "逾期", "月底批量核验-逾期缺材料混合批次"),
            (12, "BATCH-20260618-X9Y8Z7", "状态冲突", "月底批量核验-逾期缺材料混合批次"),
        ]:
            ev = db.query(BaggageEvent).filter(BaggageEvent.id == event_id).first()
            if ev:
                ev.audit_remark = (ev.audit_remark + "；" if ev.audit_remark else "") + f"批量核验失败[{batch_no}]：{fail_reason}，{remark}"
                ev.abnormal_reason = fail_reason

        db.commit()
        print("数据库初始化完成！")
        print("演示账号：")
        print("  值机员：zjy01 / 123456")
        print("  行李主管：lzg01 / 123456")
        print("  站点经理：wzd01 / 123456")
        print()
        print("异常样例覆盖：")
        print("  BAG-2026-0003 / BAG-2026-0008 / BAG-2026-0010 → 逾期")
        print("  BAG-2026-0007 / BAG-2026-0009 / BAG-2026-0011 → 缺证据")
        print("  BAG-2026-0012 → 状态冲突（版本不一致）")
        print("  BAG-2026-0010 → 旧版本风险（version=3，多次流转）")
        print("  BAG-2026-0012 → 越权（赔付金额超过主管权限）")
        print()
        print("混合批次演示样例：")
        print("  BATCH-20260618-X9Y8Z7 → 逾期优先失败 + 缺证据 + 状态冲突 混合样例（4条失败）")
        print("  BATCH-20260618-A1B2C3 → 部分成功（1成功1失败）样例")

    except Exception as e:
        db.rollback()
        print(f"初始化失败: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    init_database()
