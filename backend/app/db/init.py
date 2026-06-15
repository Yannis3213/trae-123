import os
from datetime import datetime, timedelta
from typing import Dict, Any

from app.db.database import Base, engine, get_db_context
from app.core.security import hash_password
from app.core.constants import Role, BillStatus, EnergyType, ProcessModule, OperationType
from app.models import User, EnergyBill, AuditLog, ProcessingRecord, ImportBatch, OfflineLedger, Attachment


def init_database():
    os.makedirs("./data", exist_ok=True)
    os.makedirs("./uploads", exist_ok=True)
    os.makedirs("./exports", exist_ok=True)
    
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    print("数据库表创建完成")
    
    seed_demo_data()
    
    print("数据库初始化完成")


def seed_demo_data():
    with get_db_context() as db:
        users = _create_demo_users(db)
        bills = _create_demo_bills(db, users)
        _create_import_batches(db, users, bills)
        _create_offline_ledgers(db, users, bills)
        _create_attachments(db, users, bills)
        print("演示数据创建完成")


def _create_demo_users(db) -> Dict[str, User]:
    users_data = [
        {
            "username": "kefu",
            "full_name": "李客服",
            "password": "123456",
            "role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
            "department": "客户服务部",
            "phone": "13800138001",
            "email": "kefu@park.com",
        },
        {
            "username": "gongcheng",
            "full_name": "王工程",
            "password": "123456",
            "role": Role.ENGINEERING_SUPERVISOR.value,
            "department": "工程部",
            "phone": "13800138002",
            "email": "gongcheng@park.com",
        },
        {
            "username": "yuanqu",
            "full_name": "张经理",
            "password": "123456",
            "role": Role.PARK_MANAGER.value,
            "department": "园区管理部",
            "phone": "13800138003",
            "email": "yuanqu@park.com",
        },
        {
            "username": "kefu2",
            "full_name": "赵客服",
            "password": "123456",
            "role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
            "department": "客户服务部",
            "phone": "13800138004",
            "email": "kefu2@park.com",
        },
    ]
    
    users = {}
    for user_data in users_data:
        password = user_data.pop("password")
        user = User(
            **user_data,
            password_hash=hash_password(password),
            is_active=True,
        )
        db.add(user)
        db.flush()
        users[user_data["username"]] = user
        print(f"创建用户: {user.username} ({user.full_name}) - 密码: 123456")
    
    return users


def _create_demo_bills(db, users: Dict[str, User]) -> Dict[str, EnergyBill]:
    now = datetime.now()
    kefu_user = users["kefu"]
    gongcheng_user = users["gongcheng"]
    yuanqu_user = users["yuanqu"]
    
    demo_bills = [
        {
            "bill_no": "EB202406001",
            "batch_no": "IMP20240601000001",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园A区",
            "building_no": "A1栋",
            "floor_no": "3层",
            "room_no": "301",
            "enterprise_name": "科技创新有限公司",
            "energy_type": EnergyType.ELECTRICITY.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=10),
            "due_date": now + timedelta(days=20),
            "last_reading": 12500.0,
            "current_reading": 13200.0,
            "consumption": 700.0,
            "unit_price": 1.2,
            "total_amount": 840.0,
            "meter_no": "EL-A1-001",
            "meter_location": "A1栋3层配电间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=12),
            "status": BillStatus.PENDING_ASSIGN.value,
            "current_module": ProcessModule.METER_READING.value,
            "current_handler": None,
            "assignee": None,
            "version": 1,
            "is_overdue": False,
            "has_conflict": False,
            "created_by": "kefu",
            "bill_type": "normal",
            "description": "正常流转演示单据 - 新导入待分派",
        },
        {
            "bill_no": "EB202406002",
            "batch_no": "IMP20240601000001",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园A区",
            "building_no": "A1栋",
            "floor_no": "5层",
            "room_no": "502",
            "enterprise_name": "智慧数据科技公司",
            "energy_type": EnergyType.ELECTRICITY.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=15),
            "due_date": now - timedelta(days=5),
            "last_reading": 8900.0,
            "current_reading": 9500.0,
            "consumption": 600.0,
            "unit_price": 1.2,
            "total_amount": 720.0,
            "penalty_amount": 36.0,
            "meter_no": "EL-A1-002",
            "meter_location": "A1栋5层配电间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=18),
            "status": BillStatus.MATERIALS_MISSING.value,
            "current_module": ProcessModule.METER_READING.value,
            "current_handler": kefu_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=12),
            "version": 2,
            "is_overdue": True,
            "has_conflict": False,
            "processing_opinion": "缺少用电明细单，需要企业补充",
            "exception_reason": "缺材料：未提供用电明细单",
            "created_by": "kefu",
            "bill_type": "materials_missing",
            "description": "缺材料演示单据 - 已逾期",
        },
        {
            "bill_no": "EB202406003",
            "batch_no": "IMP20240601000002",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园B区",
            "building_no": "B2栋",
            "floor_no": "2层",
            "room_no": "201",
            "enterprise_name": "软件开发有限公司",
            "energy_type": EnergyType.WATER.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=20),
            "due_date": now + timedelta(days=10),
            "last_reading": 320.0,
            "current_reading": 450.0,
            "consumption": 130.0,
            "unit_price": 5.5,
            "total_amount": 715.0,
            "meter_no": "WT-B2-001",
            "meter_location": "B2栋2层水表间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=22),
            "status": BillStatus.REVIEWED.value,
            "current_module": ProcessModule.BILL_GENERATION.value,
            "current_handler": yuanqu_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=18),
            "processed_at": now - timedelta(days=2),
            "version": 4,
            "is_overdue": False,
            "has_conflict": True,
            "conflict_note": "线上线下读数冲突：线下台账读数455，系统读数450",
            "processing_opinion": "工程复核通过，提交园区经理终审",
            "created_by": "kefu",
            "bill_type": "conflict",
            "description": "状态冲突/退回补正演示单据 - 已复核",
        },
        {
            "bill_no": "EB202406004",
            "batch_no": "IMP20240601000002",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园B区",
            "building_no": "B2栋",
            "floor_no": "8层",
            "room_no": "801",
            "enterprise_name": "云计算服务公司",
            "energy_type": EnergyType.ELECTRICITY.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=25),
            "due_date": now - timedelta(days=10),
            "last_reading": 25000.0,
            "current_reading": 26800.0,
            "consumption": 1800.0,
            "unit_price": 1.2,
            "total_amount": 2160.0,
            "penalty_amount": 108.0,
            "meter_no": "EL-B2-003",
            "meter_location": "B2栋8层配电间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=28),
            "status": BillStatus.RETURNED.value,
            "current_module": ProcessModule.BILL_GENERATION.value,
            "current_handler": kefu_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=22),
            "processed_at": now - timedelta(days=1),
            "version": 5,
            "is_overdue": True,
            "has_conflict": False,
            "processing_opinion": "园区经理退回：企业对用电量有异议，需重新核实",
            "exception_reason": "退回补正：企业质疑用电量过高",
            "audit_remark": "已与企业沟通，需工程部门重新查表核实",
            "created_by": "kefu",
            "bill_type": "returned",
            "description": "退回补正/超时逾期演示单据 - 已退回",
        },
        {
            "bill_no": "EB202406005",
            "batch_no": "IMP20240601000003",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园C区",
            "building_no": "C3栋",
            "floor_no": "1层",
            "room_no": "101",
            "enterprise_name": "新零售连锁公司",
            "energy_type": EnergyType.GAS.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=8),
            "due_date": now + timedelta(days=22),
            "last_reading": 1800.0,
            "current_reading": 1950.0,
            "consumption": 150.0,
            "unit_price": 3.8,
            "total_amount": 570.0,
            "meter_no": "GS-C3-001",
            "meter_location": "C3栋1层燃气表",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=10),
            "status": BillStatus.IN_PROCESS.value,
            "current_module": ProcessModule.METER_READING.value,
            "current_handler": kefu_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=6),
            "version": 2,
            "is_overdue": False,
            "has_conflict": False,
            "processing_opinion": "正在核实抄表数据",
            "created_by": "kefu",
            "bill_type": "in_process",
            "description": "处理中单据 - 企业客服办理",
        },
        {
            "bill_no": "EB202406006",
            "batch_no": "IMP20240601000003",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园C区",
            "building_no": "C3栋",
            "floor_no": "6层",
            "room_no": "601",
            "enterprise_name": "智能制造公司",
            "energy_type": EnergyType.ELECTRICITY.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=5),
            "due_date": now + timedelta(days=25),
            "last_reading": 56000.0,
            "current_reading": 58500.0,
            "consumption": 2500.0,
            "unit_price": 1.2,
            "total_amount": 3000.0,
            "meter_no": "EL-C3-002",
            "meter_location": "C3栋6层配电间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=7),
            "status": BillStatus.TRANSFERRED.value,
            "current_module": ProcessModule.BILL_GENERATION.value,
            "current_handler": gongcheng_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=4),
            "processed_at": now - timedelta(days=3),
            "version": 3,
            "is_overdue": False,
            "has_conflict": False,
            "processing_opinion": "转工程主管核实用电异常",
            "created_by": "kefu",
            "bill_type": "transferred",
            "description": "已转办单据 - 工程主管处理中段",
        },
        {
            "bill_no": "EB202406007",
            "batch_no": "IMP20240601000004",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园A区",
            "building_no": "A2栋",
            "floor_no": "10层",
            "room_no": "1001",
            "enterprise_name": "国际货运代理公司",
            "energy_type": EnergyType.HEAT.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=35),
            "due_date": now - timedelta(days=20),
            "last_reading": 8500.0,
            "current_reading": 8900.0,
            "consumption": 400.0,
            "unit_price": 8.5,
            "total_amount": 3400.0,
            "penalty_amount": 255.0,
            "paid_amount": 3655.0,
            "meter_no": "HT-A2-001",
            "meter_location": "A2栋10层热力表",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=38),
            "status": BillStatus.PAID.value,
            "current_module": ProcessModule.PAYMENT_VERIFICATION.value,
            "current_handler": None,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=33),
            "processed_at": now - timedelta(days=15),
            "version": 6,
            "is_overdue": False,
            "has_conflict": False,
            "processing_opinion": "已完成缴费核销",
            "created_by": "kefu",
            "bill_type": "completed",
            "description": "已完成单据 - 正常流转全流程",
        },
        {
            "bill_no": "EB202406008",
            "batch_no": "IMP20240601000004",
            "import_source": "Excel批量导入",
            "park_name": "智慧产业园A区",
            "building_no": "A2栋",
            "floor_no": "12层",
            "room_no": "1201",
            "enterprise_name": "文化传媒公司",
            "energy_type": EnergyType.WATER.value,
            "billing_period": "2024-05",
            "bill_date": now - timedelta(days=45),
            "due_date": now - timedelta(days=30),
            "last_reading": 120.0,
            "current_reading": 180.0,
            "consumption": 60.0,
            "unit_price": 5.5,
            "total_amount": 330.0,
            "penalty_amount": 49.5,
            "meter_no": "WT-A2-002",
            "meter_location": "A2栋12层水表间",
            "reader_name": "李抄表",
            "reading_date": now - timedelta(days=48),
            "status": BillStatus.VISITED.value,
            "current_module": ProcessModule.PAYMENT_VERIFICATION.value,
            "current_handler": kefu_user.username,
            "assignee": kefu_user.username,
            "assigned_at": now - timedelta(days=43),
            "processed_at": now - timedelta(days=5),
            "version": 5,
            "is_overdue": True,
            "has_conflict": False,
            "processing_opinion": "已完成企业回访，企业承诺3日内缴费",
            "created_by": "kefu",
            "bill_type": "visited",
            "description": "已回访单据 - 园区经理最终意见",
        },
    ]
    
    bills = {}
    for bill_data in demo_bills:
        bill_type = bill_data.pop("bill_type")
        bill_description = bill_data.pop("description")
        
        bill = EnergyBill(**bill_data)
        db.add(bill)
        db.flush()
        
        _create_bill_history(db, bill, users, bill_type, now)
        
        bills[bill.bill_no] = bill
        print(f"创建演示账单: {bill.bill_no} ({bill.enterprise_name}) - {bill_description}")
    
    return bills


def _create_bill_history(db, bill: EnergyBill, users: Dict[str, User], bill_type: str, now: datetime):
    kefu_user = users["kefu"]
    gongcheng_user = users["gongcheng"]
    yuanqu_user = users["yuanqu"]
    
    history_records = []
    
    if bill_type == "normal":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
        ]
    
    elif bill_type == "materials_missing":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=8),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.MATERIALS_MISSING.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "发现缺少用电明细单",
                "processing_opinion": "缺少用电明细单，需要企业补充",
                "exception_reason": "缺材料：未提供用电明细单",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=3),
            },
        ]
    
    elif bill_type == "conflict":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建（存在线下数据冲突）",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=15),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "开始处理，初步核实数据",
                "processing_opinion": "数据初步核实，发现线下线上读数差异",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=10),
            },
            {
                "operation_type": OperationType.TRANSFER.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.TRANSFERRED.value,
                "previous_handler": kefu_user.username,
                "current_handler": gongcheng_user.username,
                "bill_version": 3,
                "change_content": "转工程主管处理数据冲突",
                "processing_opinion": "线上线下数据冲突，需要工程部门核实",
                "responsible_person": gongcheng_user.full_name,
                "deadline": now - timedelta(days=7),
            },
            {
                "operation_type": OperationType.REVIEW.value,
                "operator": gongcheng_user.username,
                "operator_role": Role.ENGINEERING_SUPERVISOR.value,
                "previous_status": BillStatus.TRANSFERRED.value,
                "current_status": BillStatus.REVIEWED.value,
                "previous_handler": gongcheng_user.username,
                "current_handler": yuanqu_user.username,
                "bill_version": 4,
                "change_content": "工程复核完成，数据以系统为准",
                "processing_opinion": "工程复核通过，提交园区经理终审",
                "audit_remark": "已核实：线下台账读数为手工记录误差，系统读数正确",
                "responsible_person": yuanqu_user.full_name,
                "deadline": now + timedelta(days=3),
            },
        ]
    
    elif bill_type == "returned":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=20),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "开始处理",
                "processing_opinion": "数据审核中",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=15),
            },
            {
                "operation_type": OperationType.TRANSFER.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.TRANSFERRED.value,
                "previous_handler": kefu_user.username,
                "current_handler": gongcheng_user.username,
                "bill_version": 3,
                "change_content": "转工程主管核实用量",
                "processing_opinion": "用电量偏高，需要工程部门核实",
                "responsible_person": gongcheng_user.full_name,
                "deadline": now - timedelta(days=12),
            },
            {
                "operation_type": OperationType.REVIEW.value,
                "operator": gongcheng_user.username,
                "operator_role": Role.ENGINEERING_SUPERVISOR.value,
                "previous_status": BillStatus.TRANSFERRED.value,
                "current_status": BillStatus.REVIEWED.value,
                "previous_handler": gongcheng_user.username,
                "current_handler": yuanqu_user.username,
                "bill_version": 4,
                "change_content": "工程复核完成，数据正常",
                "processing_opinion": "用电设备检查正常，数据无误",
                "responsible_person": yuanqu_user.full_name,
                "deadline": now - timedelta(days=8),
            },
            {
                "operation_type": OperationType.RETURN.value,
                "operator": yuanqu_user.username,
                "operator_role": Role.PARK_MANAGER.value,
                "previous_status": BillStatus.REVIEWED.value,
                "current_status": BillStatus.RETURNED.value,
                "previous_handler": yuanqu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 5,
                "change_content": "退回补正：企业对用电量有异议",
                "processing_opinion": "园区经理退回：企业对用电量有异议，需重新核实",
                "exception_reason": "退回补正：企业质疑用电量过高",
                "audit_remark": "已与企业沟通，需工程部门重新查表核实",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=5),
            },
        ]
    
    elif bill_type == "in_process":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=5),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "开始核实抄表数据",
                "processing_opinion": "正在核实抄表数据",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=3),
            },
        ]
    
    elif bill_type == "transferred":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=8),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "发现用电异常波动",
                "processing_opinion": "用电量较上月增长50%，需核实",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=5),
            },
            {
                "operation_type": OperationType.TRANSFER.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.TRANSFERRED.value,
                "previous_handler": kefu_user.username,
                "current_handler": gongcheng_user.username,
                "bill_version": 3,
                "change_content": "转工程主管核实用电异常",
                "processing_opinion": "转工程主管核实用电异常",
                "responsible_person": gongcheng_user.full_name,
                "deadline": now + timedelta(days=2),
            },
        ]
    
    elif bill_type == "completed":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=30),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "数据审核通过",
                "processing_opinion": "数据审核无误",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=28),
            },
            {
                "operation_type": OperationType.TRANSFER.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.TRANSFERRED.value,
                "previous_handler": kefu_user.username,
                "current_handler": gongcheng_user.username,
                "bill_version": 3,
                "change_content": "转工程主管复核",
                "processing_opinion": "转工程主管复核",
                "responsible_person": gongcheng_user.full_name,
                "deadline": now - timedelta(days=25),
            },
            {
                "operation_type": OperationType.REVIEW.value,
                "operator": gongcheng_user.username,
                "operator_role": Role.ENGINEERING_SUPERVISOR.value,
                "previous_status": BillStatus.TRANSFERRED.value,
                "current_status": BillStatus.REVIEWED.value,
                "previous_handler": gongcheng_user.username,
                "current_handler": yuanqu_user.username,
                "bill_version": 4,
                "change_content": "工程复核通过",
                "processing_opinion": "工程复核通过",
                "responsible_person": yuanqu_user.full_name,
                "deadline": now - timedelta(days=22),
            },
            {
                "operation_type": OperationType.VISIT.value,
                "operator": yuanqu_user.username,
                "operator_role": Role.PARK_MANAGER.value,
                "previous_status": BillStatus.REVIEWED.value,
                "current_status": BillStatus.VISITED.value,
                "previous_handler": yuanqu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 5,
                "change_content": "园区经理复核通过，已完成企业回访",
                "processing_opinion": "园区经理复核通过，企业确认费用无误",
                "audit_remark": "已与企业财务沟通，确认费用",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=18),
            },
            {
                "operation_type": OperationType.APPROVE.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.VISITED.value,
                "current_status": BillStatus.APPROVED.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 6,
                "change_content": "企业确认费用，通过账单",
                "processing_opinion": "企业确认费用，同意缴费",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=16),
            },
            {
                "operation_type": OperationType.PAY.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.APPROVED.value,
                "current_status": BillStatus.PAID.value,
                "previous_handler": kefu_user.username,
                "current_handler": None,
                "bill_version": 6,
                "change_content": "已完成缴费核销",
                "processing_opinion": "企业已缴费，含违约金255元",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=15),
            },
        ]
    
    elif bill_type == "visited":
        history_records = [
            {
                "operation_type": OperationType.IMPORT.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": None,
                "current_status": BillStatus.PENDING_ASSIGN.value,
                "previous_handler": None,
                "current_handler": None,
                "bill_version": 1,
                "change_content": "批量导入创建",
                "processing_opinion": "系统导入",
            },
            {
                "operation_type": OperationType.ASSIGN.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.PENDING_ASSIGN.value,
                "current_status": BillStatus.ASSIGNED.value,
                "previous_handler": None,
                "current_handler": kefu_user.username,
                "bill_version": 2,
                "change_content": "分派给自己处理",
                "processing_opinion": "分派给李客服处理",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=40),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.ASSIGNED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "数据审核",
                "processing_opinion": "数据审核中",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=38),
            },
            {
                "operation_type": OperationType.MATERIALS_MISSING.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.MATERIALS_MISSING.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 3,
                "change_content": "需要企业提供用水明细",
                "processing_opinion": "需要企业提供用水明细单",
                "exception_reason": "缺材料",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=35),
            },
            {
                "operation_type": OperationType.RECTIFY.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.MATERIALS_MISSING.value,
                "current_status": BillStatus.RECTIFIED.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 4,
                "change_content": "企业已补充材料",
                "processing_opinion": "企业已提供用水明细单",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=32),
            },
            {
                "operation_type": OperationType.PROCESS.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.RECTIFIED.value,
                "current_status": BillStatus.IN_PROCESS.value,
                "previous_handler": kefu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 4,
                "change_content": "继续处理",
                "processing_opinion": "材料齐全，继续审核",
                "responsible_person": kefu_user.full_name,
                "deadline": now - timedelta(days=30),
            },
            {
                "operation_type": OperationType.TRANSFER.value,
                "operator": kefu_user.username,
                "operator_role": Role.ENTERPRISE_CUSTOMER_SERVICE.value,
                "previous_status": BillStatus.IN_PROCESS.value,
                "current_status": BillStatus.TRANSFERRED.value,
                "previous_handler": kefu_user.username,
                "current_handler": gongcheng_user.username,
                "bill_version": 4,
                "change_content": "转工程主管复核",
                "processing_opinion": "转工程主管复核用水量",
                "responsible_person": gongcheng_user.full_name,
                "deadline": now - timedelta(days=25),
            },
            {
                "operation_type": OperationType.REVIEW.value,
                "operator": gongcheng_user.username,
                "operator_role": Role.ENGINEERING_SUPERVISOR.value,
                "previous_status": BillStatus.TRANSFERRED.value,
                "current_status": BillStatus.REVIEWED.value,
                "previous_handler": gongcheng_user.username,
                "current_handler": yuanqu_user.username,
                "bill_version": 5,
                "change_content": "工程复核通过",
                "processing_opinion": "工程复核通过，用水量正常",
                "responsible_person": yuanqu_user.full_name,
                "deadline": now - timedelta(days=12),
            },
            {
                "operation_type": OperationType.VISIT.value,
                "operator": yuanqu_user.username,
                "operator_role": Role.PARK_MANAGER.value,
                "previous_status": BillStatus.REVIEWED.value,
                "current_status": BillStatus.VISITED.value,
                "previous_handler": yuanqu_user.username,
                "current_handler": kefu_user.username,
                "bill_version": 5,
                "change_content": "园区经理复核：已完成企业回访",
                "processing_opinion": "已完成企业回访，企业承诺3日内缴费",
                "audit_remark": "已上门回访，企业财务表示将尽快安排付款",
                "responsible_person": kefu_user.full_name,
                "deadline": now + timedelta(days=3),
            },
        ]
    
    for idx, record in enumerate(history_records):
        processing_opinion = record.pop("processing_opinion", "")
        responsible_person = record.pop("responsible_person", None)
        deadline = record.pop("deadline", None)
        exception_reason = record.pop("exception_reason", None)
        audit_remark = record.pop("audit_remark", None)
        
        audit_log = AuditLog(
            bill_id=bill.id,
            **record,
        )
        db.add(audit_log)
        
        processing_record = ProcessingRecord(
            bill_id=bill.id,
            operation_type=record["operation_type"],
            operator=record["operator"],
            operator_role=record["operator_role"],
            previous_status=record["previous_status"],
            current_status=record["current_status"],
            processing_opinion=processing_opinion,
            audit_remark=audit_remark,
            exception_reason=exception_reason,
            deadline=deadline,
            responsible_person=responsible_person,
        )
        db.add(processing_record)


def _create_import_batches(db, users: Dict[str, User], bills: Dict[str, EnergyBill]):
    now = datetime.now()
    kefu_user = users["kefu"]

    batch_data = [
        {
            "batch_no": "IMP20240601000001",
            "import_source": "Excel批量导入",
            "file_name": "能耗账单_2024年5月_A区.xlsx",
            "total_count": 2,
            "success_count": 2,
            "failed_count": 0,
            "conflict_count": 0,
            "import_time": now - timedelta(days=12),
            "importer": kefu_user.username,
        },
        {
            "batch_no": "IMP20240601000002",
            "import_source": "Excel批量导入",
            "file_name": "能耗账单_2024年5月_B区.xlsx",
            "total_count": 2,
            "success_count": 1,
            "failed_count": 0,
            "conflict_count": 1,
            "conflict_details": "EB202406003 线上线下读数冲突：线下台账读数455，系统读数450",
            "import_time": now - timedelta(days=22),
            "importer": kefu_user.username,
        },
        {
            "batch_no": "IMP20240601000003",
            "import_source": "Excel批量导入",
            "file_name": "能耗账单_2024年5月_C区.xlsx",
            "total_count": 2,
            "success_count": 2,
            "failed_count": 0,
            "conflict_count": 0,
            "import_time": now - timedelta(days=8),
            "importer": kefu_user.username,
        },
        {
            "batch_no": "IMP20240601000004",
            "import_source": "Excel批量导入",
            "file_name": "能耗账单_2024年5月_A区补充.xlsx",
            "total_count": 2,
            "success_count": 2,
            "failed_count": 0,
            "conflict_count": 0,
            "import_time": now - timedelta(days=38),
            "importer": kefu_user.username,
        },
    ]

    for bd in batch_data:
        batch = ImportBatch(**bd)
        db.add(batch)
        print(f"创建导入批次: {bd['batch_no']} ({bd['file_name']})")


def _create_offline_ledgers(db, users: Dict[str, User], bills: Dict[str, EnergyBill]):
    now = datetime.now()

    ledger_data = [
        {
            "ledger_no": "OL2024060001",
            "batch_no": "IMP20240601000001",
            "bill_no": "EB202406001",
            "park_name": "智慧产业园A区",
            "enterprise_name": "科技创新有限公司",
            "energy_type": "electricity",
            "billing_period": "2024-05",
            "last_reading": 12500.0,
            "current_reading": 13200.0,
            "consumption": 700.0,
            "total_amount": 840.0,
            "source_type": "offline_excel",
            "source_note": "物业线下抄表Excel",
            "has_diff": False,
            "imported_at": now - timedelta(days=12),
        },
        {
            "ledger_no": "OL2024060002",
            "batch_no": "IMP20240601000002",
            "bill_no": "EB202406003",
            "park_name": "智慧产业园B区",
            "enterprise_name": "软件开发有限公司",
            "energy_type": "water",
            "billing_period": "2024-05",
            "last_reading": 320.0,
            "current_reading": 455.0,
            "consumption": 135.0,
            "total_amount": 742.5,
            "source_type": "offline_excel",
            "source_note": "物业线下抄表Excel",
            "has_diff": True,
            "diff_field": "current_reading",
            "diff_value": "线下台账: 455, 系统记录: 450, 差异: 5",
            "imported_at": now - timedelta(days=22),
        },
        {
            "ledger_no": "OL2024060003",
            "batch_no": "IMP20240601000004",
            "bill_no": "EB202406007",
            "park_name": "智慧产业园A区",
            "enterprise_name": "国际货运代理公司",
            "energy_type": "heat",
            "billing_period": "2024-05",
            "last_reading": 8500.0,
            "current_reading": 8900.0,
            "consumption": 400.0,
            "total_amount": 3400.0,
            "source_type": "offline_excel",
            "source_note": "物业线下抄表Excel",
            "has_diff": False,
            "imported_at": now - timedelta(days=38),
        },
    ]

    for ld in ledger_data:
        ledger = OfflineLedger(**ld)
        db.add(ledger)
        print(f"创建离线台账: {ld['ledger_no']} (bill: {ld['bill_no']}, has_diff: {ld['has_diff']})")


def _create_attachments(db, users: Dict[str, User], bills: Dict[str, EnergyBill]):
    reviewed_bill = bills.get("EB202406003")
    if not reviewed_bill:
        return

    gongcheng_user = users["gongcheng"]

    attachment_data = [
        {
            "bill_id": reviewed_bill.id,
            "file_name": "B2栋2层水表照片_202405.jpg",
            "file_path": "uploads/meter_photos/B2_2F_water_202405.jpg",
            "file_size": 245760,
            "file_type": "image/jpeg",
            "evidence_type": "meter_photo",
            "uploader": gongcheng_user.username,
            "description": "B2栋2层水表读数现场照片",
        },
        {
            "bill_id": reviewed_bill.id,
            "file_name": "工程复核记录_202405.pdf",
            "file_path": "uploads/review_records/engineering_review_202405.pdf",
            "file_size": 157286,
            "file_type": "application/pdf",
            "evidence_type": "onsite_verification",
            "uploader": gongcheng_user.username,
            "description": "工程主管现场核实记录，确认系统读数正确",
        },
    ]

    for ad in attachment_data:
        attachment = Attachment(**ad)
        db.add(attachment)
        print(f"创建附件: {ad['file_name']} (bill: EB202406003)")


if __name__ == "__main__":
    init_database()
