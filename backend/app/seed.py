import datetime
import random
from sqlalchemy.orm import Session

from .database import Base, engine
from .models import (
    User, RoleEnum, Equipment, EquipmentBorrowOrder, OrderStatus,
    WarningLevel, Attachment, ProcessingRecord, AuditNote,
    Reservation, LossRecord
)
from .auth import hash_password


def init_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed_data(db: Session):
    users_seed = [
        {"username": "zs01", "full_name": "张招生", "role": RoleEnum.RECRUITER,
         "department": "招生办公室", "phone": "13800000001", "password": "zs123456"},
        {"username": "zs02", "full_name": "李顾问", "role": RoleEnum.RECRUITER,
         "department": "招生办公室", "phone": "13800000002", "password": "zs123456"},
        {"username": "jw01", "full_name": "王教务", "role": RoleEnum.ACADEMIC_DIRECTOR,
         "department": "教务处", "phone": "13800000003", "password": "jw123456"},
        {"username": "jw02", "full_name": "刘教务", "role": RoleEnum.ACADEMIC_DIRECTOR,
         "department": "教务处", "phone": "13800000005", "password": "jw123456"},
        {"username": "xw01", "full_name": "赵校长", "role": RoleEnum.SCHOOL_LEADER,
         "department": "校务委员会", "phone": "13800000004", "password": "xw123456"},
        {"username": "xw02", "full_name": "钱副校长", "role": RoleEnum.SCHOOL_LEADER,
         "department": "校务委员会", "phone": "13800000006", "password": "xw123456"},
    ]
    users = {}
    for item in users_seed:
        u = User(
            username=item["username"],
            password_hash=hash_password(item["password"]),
            full_name=item["full_name"],
            role=item["role"],
            department=item["department"],
            phone=item["phone"],
        )
        db.add(u)
        users[item["username"]] = u
    db.flush()

    equips_seed = [
        {"code": "EQ-001", "name": "数控铣床", "category": "机械加工", "model": "XK7132",
         "location": "实训楼A-101", "total": 5, "available": 3},
        {"code": "EQ-002", "name": "工业机器人", "category": "自动化", "model": "IRB1200",
         "location": "实训楼B-203", "total": 8, "available": 6},
        {"code": "EQ-003", "name": "PLC实训台", "category": "电气控制", "model": "S7-1200",
         "location": "实训楼C-305", "total": 12, "available": 10},
        {"code": "EQ-004", "name": "3D打印机", "category": "增材制造", "model": "Ultimaker S5",
         "location": "创新工坊102", "total": 6, "available": 4},
        {"code": "EQ-005", "name": "汽车发动机台架", "category": "汽车维修", "model": "EA888",
         "location": "汽车实训中心", "total": 4, "available": 2},
        {"code": "EQ-006", "name": "焊接机器人", "category": "焊接技术", "model": "FD-V8",
         "location": "焊接实训区", "total": 3, "available": 3},
    ]
    equips = {}
    for item in equips_seed:
        e = Equipment(
            code=item["code"], name=item["name"], category=item["category"],
            model=item["model"], location=item["location"],
            total_quantity=item["total"], available_quantity=item["available"],
            description=f"{item['name']}专业实训设备，型号{item['model']}",
            purchase_date=datetime.datetime(2024, 9, 1),
        )
        db.add(e)
        equips[item["code"]] = e
    db.flush()

    zs01 = users["zs01"]
    zs02 = users["zs02"]
    jw01 = users["jw01"]
    jw02 = users["jw02"]
    xw01 = users["xw01"]
    xw02 = users["xw02"]

    now = datetime.datetime.now()

    def make_order_no():
        return f"EQB{now.strftime('%Y%m')}{random.randint(100000, 999999)}"

    orders_data = [
        {
            "no": make_order_no(),
            "title": "23级数控班周五下午数控铣床实训",
            "borrower_class": "23数控技术1班",
            "borrower_name": "陈实训",
            "phone": "13900000011",
            "eq_name": "数控铣床",
            "eq_model": "XK7132",
            "qty": 2,
            "start": now + datetime.timedelta(days=2),
            "end": now + datetime.timedelta(days=2, hours=4),
            "purpose": "开展《数控铣削编程与操作》课程实训，学生20人分组操作",
            "creator": zs01,
            "handler": jw01,
            "status": OrderStatus.PENDING_ACCEPT,
            "evidence": [],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.NORMAL,
        },
        {
            "no": make_order_no(),
            "title": "23自动化班工业机器人编程实训",
            "borrower_class": "23工业机器人1班",
            "borrower_name": "刘实训",
            "phone": "13900000012",
            "eq_name": "工业机器人",
            "eq_model": "IRB1200",
            "qty": 3,
            "start": now - datetime.timedelta(days=1),
            "end": now + datetime.timedelta(days=1),
            "purpose": "工业机器人基础编程实训，使用示教器编写搬运程序",
            "creator": zs01,
            "handler": jw01,
            "status": OrderStatus.ACCEPTED,
            "evidence": ["https://demo.edu/evidence/robot-accept.pdf"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.SOON,
        },
        {
            "no": make_order_no(),
            "title": "24级新生PLC入门实训",
            "borrower_class": "24电气自动化1班",
            "borrower_name": "周同学",
            "phone": "13900000013",
            "eq_name": "PLC实训台",
            "eq_model": "S7-1200",
            "qty": 8,
            "start": now - datetime.timedelta(days=7),
            "end": now - datetime.timedelta(days=3),
            "purpose": "PLC基础指令学习，完成电机启停控制、定时器应用",
            "creator": zs02,
            "handler": xw01,
            "status": OrderStatus.ACCEPTANCE_PASSED,
            "evidence": ["https://demo.edu/evidence/plc-report.pdf",
                         "https://demo.edu/evidence/plc-photo.jpg"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.NORMAL,
            "acceptance": "实训报告完整，设备归还状态良好，学生出勤达标",
        },
        {
            "no": make_order_no(),
            "title": "23汽维班发动机拆装实训（材料待补）",
            "borrower_class": "23汽车维修1班",
            "borrower_name": "孙实训",
            "phone": "13900000014",
            "eq_name": "汽车发动机台架",
            "eq_model": "EA888",
            "qty": 2,
            "start": now + datetime.timedelta(days=3),
            "end": now + datetime.timedelta(days=5),
            "purpose": "发动机构造认识与拆装实训",
            "creator": zs02,
            "handler": zs02,
            "status": OrderStatus.RETURNED,
            "evidence": [],
            "rectification": "缺少安全培训证明、实训指导书，需补充学生分组名单",
            "return_opinion": "材料不完整，请按要求补正后重新提交",
            "warning": WarningLevel.NORMAL,
        },
        {
            "no": make_order_no(),
            "title": "23数控班3D打印创新作品制作",
            "borrower_class": "23增材制造1班",
            "borrower_name": "吴创新",
            "phone": "13900000015",
            "eq_name": "3D打印机",
            "eq_model": "Ultimaker S5",
            "qty": 4,
            "start": now - datetime.timedelta(days=10),
            "end": now - datetime.timedelta(days=5),
            "purpose": "省技能大赛赛前训练，打印参赛作品原型",
            "creator": zs01,
            "handler": jw01,
            "status": OrderStatus.IN_USE,
            "evidence": ["https://demo.edu/evidence/3d-plan.pdf"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.OVERDUE,
        },
        {
            "no": make_order_no(),
            "title": "22级高级焊工技能鉴定考前实训",
            "borrower_class": "22焊接技术高级班",
            "borrower_name": "郑焊接",
            "phone": "13900000016",
            "eq_name": "焊接机器人",
            "eq_model": "FD-V8",
            "qty": 2,
            "start": now - datetime.timedelta(days=4),
            "end": now - datetime.timedelta(days=1),
            "purpose": "焊工高级工技能鉴定考前强化训练",
            "creator": zs02,
            "handler": xw01,
            "status": OrderStatus.PENDING_ACCEPTANCE,
            "evidence": ["https://demo.edu/evidence/weld-log.pdf"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.OVERDUE,
        },
        {
            "no": make_order_no(),
            "title": "状态冲突测试单-教务已接单但被并发修改",
            "borrower_class": "23软件1班",
            "borrower_name": "钱测试",
            "phone": "13900000017",
            "eq_name": "PLC实训台",
            "eq_model": "S7-1200",
            "qty": 1,
            "start": now + datetime.timedelta(days=5),
            "end": now + datetime.timedelta(days=6),
            "purpose": "自动化生产线调试实训（冲突测试专用）",
            "creator": zs01,
            "handler": jw01,
            "status": OrderStatus.PENDING_ACCEPT,
            "evidence": ["https://demo.edu/evidence/conflict-draft.pdf"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.NORMAL,
        },
        {
            "no": make_order_no(),
            "title": "逾期超7天-待批量推进",
            "borrower_class": "23机电1班",
            "borrower_name": "冯机电",
            "phone": "13900000018",
            "eq_name": "工业机器人",
            "eq_model": "IRB1200",
            "qty": 1,
            "start": now - datetime.timedelta(days=20),
            "end": now - datetime.timedelta(days=15),
            "purpose": "逾期未归还测试单",
            "creator": zs01,
            "handler": jw01,
            "status": OrderStatus.IN_USE,
            "evidence": [],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.OVERDUE,
        },
        {
            "no": make_order_no(),
            "title": "24数控班数控车床基础实训（刘教务负责）",
            "borrower_class": "24数控技术2班",
            "borrower_name": "朱实训",
            "phone": "13900000019",
            "eq_name": "数控车床",
            "eq_model": "CK6140",
            "qty": 2,
            "start": now + datetime.timedelta(days=3),
            "end": now + datetime.timedelta(days=4),
            "purpose": "数控车床操作入门实训，车削外圆、端面练习",
            "creator": zs02,
            "handler": jw02,
            "status": OrderStatus.PENDING_ACCEPT,
            "evidence": ["https://demo.edu/evidence/lathe-plan.pdf"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.NORMAL,
        },
        {
            "no": make_order_no(),
            "title": "23电气班智能电网实训验收（钱副校长负责）",
            "borrower_class": "23电气工程1班",
            "borrower_name": "郝电力",
            "phone": "13900000020",
            "eq_name": "PLC实训台",
            "eq_model": "S7-1200",
            "qty": 6,
            "start": now - datetime.timedelta(days=6),
            "end": now - datetime.timedelta(days=2),
            "purpose": "智能电网综合实训项目验收",
            "creator": zs02,
            "handler": xw02,
            "status": OrderStatus.PENDING_ACCEPTANCE,
            "evidence": ["https://demo.edu/evidence/smart-grid-report.pdf",
                         "https://demo.edu/evidence/smart-grid-photo.jpg"],
            "rectification": "",
            "return_opinion": "",
            "warning": WarningLevel.OVERDUE,
        },
    ]

    created_orders = []
    for o in orders_data:
        order = EquipmentBorrowOrder(
            order_no=o["no"],
            title=o["title"],
            borrower_class=o["borrower_class"],
            borrower_name=o["borrower_name"],
            borrower_phone=o["phone"],
            equipment_name=o["eq_name"],
            equipment_model=o["eq_model"],
            quantity=o["qty"],
            expected_start=o["start"],
            expected_end=o["end"],
            purpose=o["purpose"],
            evidence_urls=o["evidence"],
            status=o["status"],
            version=1,
            created_by_id=o["creator"].id,
            current_handler_id=o["handler"].id if o["handler"] else None,
            rectification_reason=o["rectification"],
            return_opinion=o["return_opinion"],
            acceptance_comment=o.get("acceptance", ""),
            warning_level=o["warning"],
            is_overdue_pushed=(o["warning"] == WarningLevel.OVERDUE and o["status"] in (OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE)),
        )
        db.add(order)
        created_orders.append(order)
    db.flush()

    for idx, order in enumerate(created_orders):
        o = orders_data[idx]
        creator = o["creator"]

        db.add(ProcessingRecord(
            order_id=order.id, operator_id=creator.id,
            action="创建借用单", from_status=None, to_status=OrderStatus.PENDING_ACCEPT,
            comment=f"由{creator.full_name}发起设备借用申请",
            version=1, processed_at=order.created_at,
            evidence_required=False, evidence_provided=len(o["evidence"]) > 0,
            rectification_checked=False, previous_result_checked=False,
        ))

        if order.status == OrderStatus.ACCEPTED or order.status in (OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTANCE_PASSED):
            order.version = 2
            db.add(ProcessingRecord(
                order_id=order.id, operator_id=jw01.id,
                action="接单审核通过", from_status=OrderStatus.PENDING_ACCEPT, to_status=OrderStatus.ACCEPTED,
                comment=f"教务主管{jw01.full_name}审核通过，设备可用，已安排工位",
                version=2, processed_at=order.created_at + datetime.timedelta(hours=2),
                evidence_required=True, evidence_provided=len(o["evidence"]) > 0,
                rectification_checked=(len(o["rectification"]) == 0),
                previous_result_checked=True,
            ))

        if order.status == OrderStatus.IN_USE or order.status in (OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTANCE_PASSED):
            order.version = 3
            db.add(ProcessingRecord(
                order_id=order.id, operator_id=jw01.id,
                action="确认取用", from_status=OrderStatus.ACCEPTED, to_status=OrderStatus.IN_USE,
                comment="实训老师已带领学生现场清点并取用设备",
                version=3, processed_at=o["start"],
                evidence_required=True, evidence_provided=True,
                rectification_checked=True, previous_result_checked=True,
            ))

        if order.status == OrderStatus.PENDING_ACCEPTANCE or order.status == OrderStatus.ACCEPTANCE_PASSED:
            order.version = 4
            db.add(ProcessingRecord(
                order_id=order.id, operator_id=jw01.id,
                action="归还登记-待验收", from_status=OrderStatus.IN_USE, to_status=OrderStatus.PENDING_ACCEPTANCE,
                comment="实训完成，设备已归还至实训楼，等待校务负责人验收",
                version=4, processed_at=o["end"],
                evidence_required=True, evidence_provided=True,
                rectification_checked=True, previous_result_checked=True,
            ))

        if order.status == OrderStatus.ACCEPTANCE_PASSED:
            order.version = 5
            db.add(ProcessingRecord(
                order_id=order.id, operator_id=xw01.id,
                action="验收通过", from_status=OrderStatus.PENDING_ACCEPTANCE, to_status=OrderStatus.ACCEPTANCE_PASSED,
                comment=o.get("acceptance", "验收通过"),
                version=5, processed_at=o["end"] + datetime.timedelta(hours=6),
                evidence_required=True, evidence_provided=True,
                rectification_checked=True, previous_result_checked=True,
            ))

        if order.status == OrderStatus.RETURNED:
            order.version = 2
            db.add(ProcessingRecord(
                order_id=order.id, operator_id=jw01.id,
                action="退回补正", from_status=OrderStatus.PENDING_ACCEPT, to_status=OrderStatus.RETURNED,
                comment=o["return_opinion"],
                version=2, processed_at=order.created_at + datetime.timedelta(hours=5),
                evidence_required=True, evidence_provided=False,
                rectification_checked=True, previous_result_checked=True,
            ))
            db.add(AuditNote(
                order_id=order.id, note_type="退回补正",
                content=o["rectification"],
                detail={"missing": ["安全培训证明", "实训指导书", "学生分组名单"],
                        "returned_by": jw01.full_name},
                created_by="系统",
            ))

        if order.warning_level == WarningLevel.OVERDUE:
            db.add(AuditNote(
                order_id=order.id, note_type="逾期预警",
                content=f"设备已超出预计归还时间 {(now - o['end']).days} 天，请责任人催促归还",
                detail={"expected_end": o["end"].isoformat(),
                        "overdue_days": (now - o["end"]).days,
                        "responsible": o["handler"].full_name if o["handler"] else "未指派"},
                created_by="系统预警",
            ))

        if o["status"] == OrderStatus.PENDING_ACCEPT:
            db.add(AuditNote(
                order_id=order.id, note_type="待接单提醒",
                content=f"设备借用单已提交 {jw01.full_name} 审核，请及时处理",
                detail={"handler": jw01.full_name, "deadline": (order.created_at + datetime.timedelta(days=1)).isoformat()},
                created_by="系统",
            ))

        for ev_url in o["evidence"]:
            db.add(Attachment(
                order_id=order.id,
                file_name=ev_url.split("/")[-1],
                file_url=ev_url,
                file_type="pdf" if ev_url.endswith(".pdf") else "jpg",
                evidence_type="实训材料",
                uploaded_by_id=creator.id,
                uploaded_at=order.created_at,
            ))

    for idx, order in enumerate(created_orders):
        o = orders_data[idx]
        eq_code = None
        for c, e in equips.items():
            if e.name == o["eq_name"]:
                eq_code = c
                break
        if eq_code:
            db.add(Reservation(
                equipment_id=equips[eq_code].id,
                order_id=order.id,
                reserved_quantity=o["qty"],
                reserve_start=o["start"],
                reserve_end=o["end"],
                actual_start=o["start"] if order.status in (OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTANCE_PASSED) else None,
                actual_end=o["end"] if order.status in (OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTANCE_PASSED) else None,
                remarks=f"{o['borrower_class']}实训",
            ))

    passed_order = created_orders[2]
    db.add(LossRecord(
        order_id=passed_order.id,
        equipment_name="PLC实训台",
        loss_type="正常损耗",
        loss_description="实训导线折断2根，为正常使用损耗",
        loss_level="一般",
        quantity=2,
        estimated_value=20.0,
        handler_comment="已在验收时登记，从实训耗材费用中列支",
        registered_by_id=jw01.id,
        registered_at=passed_order.updated_at,
    ))

    # ========== 演示拦截场景：模拟 5 类异常拦截的 audit_notes ==========
    interception_orders = [
        # 版本冲突：用 #1 验收通过单（用户拿 v1 提交 v4）
        (created_orders[0], xw01, "VERSION_CONFLICT",
         "版本冲突：您提交的版本为v1，当前单据已更新至v4，请刷新后重试",
         {"request_version": 1, "current_version": 4, "expected_version": 4}),
        # 越权：用 #3 临期待验收单（招生顾问尝试验收）
        (created_orders[2], zs01, "PERMISSION_DENIED",
         "越权操作：您只能处理自己发起的借用单",
         {"operator_id": zs01.id, "created_by_id": created_orders[2].created_by_id,
          "current_handler_id": created_orders[2].current_handler_id}),
        # 状态冲突：用 #7 已接单状态冲突单（尝试验收通过）
        (created_orders[6], xw01, "STATUS_CONFLICT",
         "状态冲突：当前单据为【已接单】，acceptance_pass 要求从【待验收】开始流转",
         {"expected_from_status": "待验收", "actual_status": "已接单"}),
        # 缺证据：用 #2 缺材料单（教务尝试确认使用无证据）
        (created_orders[1], jw01, "MISSING_EVIDENCE",
         "缺少必要的证据材料（实训方案/签到/照片等）",
         {"request_evidence_count": 0, "action": "confirm_use"}),
        # 退回缺原因：用 #1 单（教务尝试退回但不填原因）
        (created_orders[0], jw01, "MISSING_REASON",
         "退回必须填写退回意见和补正原因",
         {"request_return_opinion": "", "request_rectification": ""}),
        # 同角色非当前处理人：jw02 尝试处理当前处理人为 jw01 的 #7 单
        (created_orders[6], jw02, "PERMISSION_DENIED",
         "越权操作：当前单据的处理人为 王教务(ID:3)，您不是当前处理人，无权办理此步",
         {"reason": "NOT_CURRENT_HANDLER",
          "current_handler_id": created_orders[6].current_handler_id,
          "current_handler_name": jw01.full_name,
          "operator_role": "教务主管",
          "same_role_different_handler": True}),
        # 同角色非当前处理人（教务）：jw01 尝试处理 jw02 负责的 #9 待接单
        (created_orders[8], jw01, "PERMISSION_DENIED",
         f"越权操作：当前单据的处理人为 刘教务(ID:{jw02.id})，您不是当前处理人，无权办理此步",
         {"reason": "NOT_CURRENT_HANDLER",
          "current_handler_id": created_orders[8].current_handler_id,
          "current_handler_name": jw02.full_name,
          "operator_role": "教务主管",
          "same_role_different_handler": True,
          "visible_but_not_handlable": True}),
        # 同角色非当前处理人（校务）：xw01 尝试处理 xw02 负责的 #10 待验收单
        (created_orders[9], xw01, "PERMISSION_DENIED",
         f"越权操作：当前单据的处理人为 钱副校长(ID:{xw02.id})，您不是当前处理人，无权办理此步",
         {"reason": "NOT_CURRENT_HANDLER",
          "current_handler_id": created_orders[9].current_handler_id,
          "current_handler_name": xw02.full_name,
          "operator_role": "校务负责人",
          "same_role_different_handler": True,
          "visible_but_not_handlable": True}),
    ]
    base_t = datetime.datetime.now()
    for i, (o, usr, code, msg, extra) in enumerate(interception_orders):
        note_type_map = {
            "VERSION_CONFLICT": "异常拦截-版本冲突",
            "PERMISSION_DENIED": "异常拦截-越权操作",
            "ROLE_MISMATCH": "异常拦截-角色不匹配",
            "STATUS_CONFLICT": "异常拦截-状态冲突",
            "MISSING_EVIDENCE": "异常拦截-缺证据/缺原因",
            "UNKNOWN_ACTION": "异常拦截-未知动作",
            "MISSING_REASON": "异常拦截-退回缺原因",
        }
        detail = {
            "error_code": code,
            "error_message": msg,
            "operator": {"id": usr.id, "username": usr.username,
                         "full_name": usr.full_name, "role": usr.role.value},
            "request_action": {
                "VERSION_CONFLICT": "acceptance_pass",
                "PERMISSION_DENIED": "acceptance_pass",
                "STATUS_CONFLICT": "acceptance_pass",
                "MISSING_EVIDENCE": "confirm_use",
                "MISSING_REASON": "return_rectify",
            }.get(code, "process"),
            "request_version": extra.get("request_version", 1),
            "current_version": o.version,
            "current_status": o.status.value,
            "order_no": o.order_no,
            "timestamp": (base_t - datetime.timedelta(minutes=30 - i * 7)).isoformat(),
        }
        detail.update(extra)
        db.add(AuditNote(
            order_id=o.id,
            note_type=note_type_map.get(code, f"异常拦截-{code}"),
            content=msg,
            detail=detail,
            created_by=f"{usr.full_name}(拦截)",
            created_at=base_t - datetime.timedelta(minutes=30 - i * 7),
        ))

    # ========== 批量混选拦截演示：jw02 一次批量 accept，包含不同状态和不同处理人 ==========
    batch_demo = [
        # created_orders[6] 待接单，但 handler=jw01 → NOT_CURRENT_HANDLER
        (created_orders[6], jw02, "PERMISSION_DENIED",
         f"越权操作：当前单据的处理人为 王教务(ID:{jw01.id})，您不是当前处理人，无权办理此步",
         {"reason": "NOT_CURRENT_HANDLER",
          "current_handler_id": jw01.id, "current_handler_name": jw01.full_name,
          "same_role_different_handler": True, "batch_context": True,
          "batch_action": "accept", "batch_selected_index": 0}),
        # created_orders[1] 使用中 handler=jw01 → NOT_CURRENT_HANDLER
        (created_orders[1], jw02, "PERMISSION_DENIED",
         f"越权操作：当前单据的处理人为 王教务(ID:{jw01.id})，您不是当前处理人，无权办理此步",
         {"reason": "NOT_CURRENT_HANDLER",
          "current_handler_id": jw01.id, "current_handler_name": jw01.full_name,
          "same_role_different_handler": True, "batch_context": True,
          "batch_action": "accept", "batch_selected_index": 1}),
        # created_orders[8] 待接单 handler=jw02，但尝试用 acceptance_pass 动作 → STATUS_CONFLICT
        (created_orders[8], jw02, "STATUS_CONFLICT",
         "状态冲突：当前单据为【待接单】，acceptance_pass 要求从【待验收】开始流转",
         {"expected_from_status": "待验收", "actual_status": "待接单",
          "batch_context": True, "batch_action": "acceptance_pass", "batch_selected_index": 0}),
        # created_orders[2] 待验收 handler=xw02 → 校务的单，jw02 批量尝试 → ROLE_MISMATCH
        (created_orders[2], jw02, "ROLE_MISMATCH",
         f"角色不匹配：acceptance_pass 需要 校务负责人 角色，当前为 教务主管",
         {"required_role": "校务负责人", "actual_role": "教务主管",
          "batch_context": True, "batch_action": "acceptance_pass", "batch_selected_index": 1}),
        # xw02 批量验收：created_orders[9] 是自己的待验收 → 尝试用 accept 动作 → ROLE_MISMATCH
        (created_orders[9], xw02, "ROLE_MISMATCH",
         f"角色不匹配：accept 需要 教务主管 角色，当前为 校务负责人",
         {"required_role": "教务主管", "actual_role": "校务负责人",
          "batch_context": True, "batch_action": "accept", "batch_selected_index": 0}),
    ]
    base_t2 = datetime.datetime.now() - datetime.timedelta(minutes=18)
    for i, (o, usr, code, msg, extra) in enumerate(batch_demo):
        note_type_map = {
            "VERSION_CONFLICT": "批量拦截-版本冲突",
            "PERMISSION_DENIED": "批量拦截-越权操作",
            "ROLE_MISMATCH": "批量拦截-角色不匹配",
            "STATUS_CONFLICT": "批量拦截-状态冲突",
            "MISSING_EVIDENCE": "批量拦截-缺证据/缺原因",
            "UNKNOWN_ACTION": "批量拦截-未知动作",
            "MISSING_REASON": "批量拦截-退回缺原因",
        }
        detail = {
            "error_code": code,
            "error_message": msg,
            "operator": {"id": usr.id, "username": usr.username,
                         "full_name": usr.full_name, "role": usr.role.value},
            "request_action": extra.get("batch_action", "batch_process"),
            "request_version": extra.get("request_version", 1),
            "current_version": o.version,
            "current_status": o.status.value,
            "order_no": o.order_no,
            "timestamp": (base_t2 + datetime.timedelta(seconds=i * 3)).isoformat(),
        }
        detail.update(extra)
        db.add(AuditNote(
            order_id=o.id,
            note_type=note_type_map.get(code, f"批量拦截-{code}"),
            content=msg,
            detail=detail,
            created_by=f"{usr.full_name}(批量拦截)",
            created_at=base_t2 + datetime.timedelta(seconds=i * 3),
        ))

    db.commit()
