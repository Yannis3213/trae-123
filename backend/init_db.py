from database import engine, SessionLocal
from models import Base, User, TransferApplication, ExceptionRecord, ProcessingRecord, AuditNote
from auth import get_password_hash
from datetime import datetime, timedelta
import uuid

Base.metadata.drop_all(bind=engine)
Base.metadata.create_all(bind=engine)

db = SessionLocal()

try:
    users_data = [
        {"username": "admin", "password": "admin123", "role": "admin", "full_name": "系统管理员"},
        {"username": "consultant", "password": "consult123", "role": "车源顾问", "full_name": "张顾问"},
        {"username": "appraiser", "password": "appraise123", "role": "评估师", "full_name": "李评估师"},
        {"username": "manager", "password": "manage123", "role": "门店经理", "full_name": "王经理"},
    ]

    for user_data in users_data:
        existing = db.query(User).filter(User.username == user_data["username"]).first()
        if not existing:
            user = User(
                username=user_data["username"],
                password_hash=get_password_hash(user_data["password"]),
                role=user_data["role"],
                full_name=user_data["full_name"],
                is_active=True
            )
            db.add(user)

    db.flush()

    batch_no = f"BATCH{datetime.now().strftime('%Y%m%d')}001"

    applications_data = [
        {
            "application_no": "TF2025060001",
            "car_vin": "LSVAM4183GC012345",
            "car_plate": "京A12345",
            "car_model": "大众帕萨特2023款",
            "seller_name": "张三",
            "seller_id_card": "110101199001011234",
            "buyer_name": "李四",
            "buyer_id_card": "110101199505055678",
            "transaction_amount": 185000.00,
            "status": "待派发",
            "has_transfer_documents": False,
            "has_material_correction": False,
            "has_completion_writeback": False,
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060001",
            "deadline": datetime.now() + timedelta(days=7)
        },
        {
            "application_no": "TF2025060002",
            "car_vin": "LSVAM4183GC012346",
            "car_plate": "京B67890",
            "car_model": "丰田凯美瑞2022款",
            "seller_name": "王五",
            "seller_id_card": "110101198808089012",
            "buyer_name": "赵六",
            "buyer_id_card": "110101199202023456",
            "transaction_amount": 220000.00,
            "status": "处理中",
            "current_handler": "appraiser",
            "current_handler_role": "评估师",
            "has_transfer_documents": True,
            "transfer_docs_evidence": "DOC_20250601_001",
            "has_material_correction": False,
            "has_completion_writeback": False,
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060002",
            "deadline": datetime.now() + timedelta(days=5)
        },
        {
            "application_no": "TF2025060003",
            "car_vin": "LSVAM4183GC012347",
            "car_plate": "京C11111",
            "car_model": "本田雅阁2021款",
            "seller_name": "孙七",
            "seller_id_card": "110101198505057890",
            "buyer_name": "周八",
            "buyer_id_card": "110101199808081234",
            "transaction_amount": 165000.00,
            "status": "处理中",
            "current_handler": "appraiser",
            "current_handler_role": "评估师",
            "has_transfer_documents": True,
            "transfer_docs_evidence": "DOC_20250601_003",
            "has_material_correction": True,
            "correction_evidence": "CORR_20250602_001",
            "has_completion_writeback": False,
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060003",
            "deadline": datetime.now() + timedelta(days=3)
        },
        {
            "application_no": "TF2025060004",
            "car_vin": "LSVAM4183GC012348",
            "car_plate": "京D22222",
            "car_model": "奥迪A4L 2023款",
            "seller_name": "吴九",
            "seller_id_card": "110101197803034567",
            "buyer_name": "郑十",
            "buyer_id_card": "110101199909097890",
            "transaction_amount": 280000.00,
            "status": "已关闭",
            "current_handler": "manager",
            "current_handler_role": "门店经理",
            "has_transfer_documents": True,
            "transfer_docs_evidence": "DOC_20250528_001",
            "has_material_correction": True,
            "correction_evidence": "CORR_20250529_001",
            "has_completion_writeback": True,
            "completion_evidence": "COMP_20250530_001",
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060004",
            "deadline": datetime.now() - timedelta(days=1)
        },
        {
            "application_no": "TF2025060005",
            "car_vin": "LSVAM4183GC012349",
            "car_plate": "京E33333",
            "car_model": "奔驰C级 2022款",
            "seller_name": "钱十一",
            "seller_id_card": "110101198202022345",
            "buyer_name": "刘十二",
            "buyer_id_card": "110101199606065678",
            "transaction_amount": 350000.00,
            "status": "处理中",
            "current_handler": "consultant",
            "current_handler_role": "车源顾问",
            "has_transfer_documents": False,
            "has_material_correction": False,
            "has_completion_writeback": False,
            "exception_reason": "缺少购车发票原件",
            "is_overdue": True,
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060005",
            "deadline": datetime.now() - timedelta(days=2)
        },
        {
            "application_no": "TF2025060006",
            "car_vin": "LSVAM4183GC012350",
            "car_plate": "京F44444",
            "car_model": "宝马3系 2023款",
            "seller_name": "陈十三",
            "seller_id_card": "110101199101016789",
            "buyer_name": "杨十四",
            "buyer_id_card": "110101199404041234",
            "transaction_amount": 310000.00,
            "status": "处理中",
            "current_handler": "appraiser",
            "current_handler_role": "评估师",
            "has_transfer_documents": True,
            "transfer_docs_evidence": "DOC_20250603_001",
            "has_material_correction": False,
            "has_completion_writeback": False,
            "exception_reason": "车架号拓印模糊需补正",
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060006",
            "deadline": datetime.now() + timedelta(days=4)
        },
        {
            "application_no": "TF2025060007",
            "car_vin": "LSVAM4183GC012351",
            "car_plate": "京G55555",
            "car_model": "别克君威 2022款",
            "seller_name": "韩十五",
            "seller_id_card": "110101198707072345",
            "buyer_name": "朱十六",
            "buyer_id_card": "110101199303033456",
            "transaction_amount": 195000.00,
            "status": "处理中",
            "current_handler": "manager",
            "current_handler_role": "门店经理",
            "has_transfer_documents": False,
            "has_material_correction": True,
            "correction_evidence": "CORR_20250604_001",
            "has_completion_writeback": False,
            "exception_reason": "办结回写校验失败: 过户资料",
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060007",
            "version": 3,
            "deadline": datetime.now() + timedelta(days=2)
        },
        {
            "application_no": "TF2025060008",
            "car_vin": "LSVAM4183GC012352",
            "car_plate": "京H66666",
            "car_model": "日产天籁 2023款",
            "seller_name": "秦十七",
            "seller_id_card": "110101199002027890",
            "buyer_name": "尤十八",
            "buyer_id_card": "110101199606061234",
            "transaction_amount": 178000.00,
            "status": "处理中",
            "current_handler": "manager",
            "current_handler_role": "门店经理",
            "has_transfer_documents": True,
            "transfer_docs_evidence": "DOC_20250605_001",
            "has_material_correction": False,
            "has_completion_writeback": False,
            "exception_reason": "办结回写校验失败: 材料补正",
            "import_batch_no": batch_no,
            "import_source": "批量导入",
            "offline_ledger_no": "TX2025060008",
            "version": 3,
            "deadline": datetime.now() + timedelta(days=6)
        }
    ]

    for app_data in applications_data:
        existing = db.query(TransferApplication).filter(
            TransferApplication.application_no == app_data["application_no"]
        ).first()
        if not existing:
            app = TransferApplication(
                **app_data
            )
            db.add(app)

    db.flush()

    sample_app = db.query(TransferApplication).filter(
        TransferApplication.application_no == "TF2025060005"
    ).first()

    if sample_app:
        exceptions = [
            {
                "application_id": sample_app.id,
                "exception_type": "材料缺失",
                "exception_code": "ERR_MISSING_001",
                "message": "缺少过户资料",
                "detail": "购车发票原件、行驶证复印件未上传",
                "batch_no": batch_no
            },
            {
                "application_id": sample_app.id,
                "exception_type": "超时预警",
                "exception_code": "ERR_OVERDUE_001",
                "message": "过户申请已逾期",
                "detail": "超过办理期限2天",
                "batch_no": batch_no
            }
        ]
        for exc_data in exceptions:
            exc = ExceptionRecord(**exc_data)
            db.add(exc)

    manager_user = db.query(User).filter(User.username == "manager").first()
    consultant_user = db.query(User).filter(User.username == "consultant").first()
    appraiser_user = db.query(User).filter(User.username == "appraiser").first()

    completion_fail_apps = ["TF2025060007", "TF2025060008"]
    for app_no in completion_fail_apps:
        app = db.query(TransferApplication).filter(
            TransferApplication.application_no == app_no
        ).first()
        if not app:
            continue

        if app_no == "TF2025060007":
            missing_label = "过户资料"
        else:
            missing_label = "材料补正"

        records = [
            {
                "application_id": app.id,
                "operator_id": consultant_user.id if consultant_user else 2,
                "operator_name": "张顾问",
                "action": "批量导入",
                "module": "导入",
                "from_status": "待派发",
                "to_status": "待派发",
                "version_before": 1,
                "version_after": 1,
                "remark": f"批量导入创建，离线台账: {app.offline_ledger_no}"
            },
            {
                "application_id": app.id,
                "operator_id": manager_user.id if manager_user else 4,
                "operator_name": "王经理",
                "action": "派发任务",
                "module": "派发",
                "from_status": "待派发",
                "to_status": "处理中",
                "version_before": 1,
                "version_after": 2,
                "remark": "派发给车源顾问/评估师处理"
            }
        ]

        if app_no == "TF2025060007":
            records.append({
                "application_id": app.id,
                "operator_id": appraiser_user.id if appraiser_user else 3,
                "operator_name": "李评估师",
                "action": "材料补正提交",
                "module": "材料补正",
                "from_status": "处理中",
                "to_status": "处理中",
                "version_before": 2,
                "version_after": 3,
                "remark": f"材料补正提交，证据: {app.correction_evidence}"
            })
        else:
            records.append({
                "application_id": app.id,
                "operator_id": consultant_user.id if consultant_user else 2,
                "operator_name": "张顾问",
                "action": "过户资料提交",
                "module": "过户资料",
                "from_status": "处理中",
                "to_status": "处理中",
                "version_before": 2,
                "version_after": 3,
                "remark": f"过户资料提交，证据: {app.transfer_docs_evidence}"
            })

        records.append({
            "application_id": app.id,
            "operator_id": manager_user.id if manager_user else 4,
            "operator_name": "王经理",
            "action": "办结回写校验失败",
            "module": "办结回写",
            "from_status": "处理中",
            "to_status": "处理中",
            "version_before": 3,
            "version_after": 3,
            "remark": f"校验失败，缺少: {missing_label}"
        })

        for rec_data in records:
            rec = ProcessingRecord(**rec_data)
            db.add(rec)

        audit_notes = [
            {
                "application_id": app.id,
                "operator_id": manager_user.id if manager_user else 4,
                "operator_name": "王经理",
                "note_type": "派发",
                "content": f"任务派发，当前处理人: {app.current_handler}"
            },
            {
                "application_id": app.id,
                "operator_id": manager_user.id if manager_user else 4,
                "operator_name": "王经理",
                "note_type": "异常",
                "content": f"办结回写校验失败: {missing_label}，异常码 ERR_COMPLETE_001"
            }
        ]

        for note_data in audit_notes:
            note = AuditNote(**note_data)
            db.add(note)

        exc_records = [
            {
                "application_id": app.id,
                "exception_type": "办结回写校验失败",
                "exception_code": "ERR_COMPLETE_001",
                "message": f"缺少{missing_label}",
                "detail": f"当前版本: v3, 缺少模块: {missing_label}"
            }
        ]
        for exc_data in exc_records:
            exc = ExceptionRecord(**exc_data)
            db.add(exc)

    db.commit()
    print("数据库初始化完成!")
    print("\n演示账号:")
    for user_data in users_data:
        print(f"  用户名: {user_data['username']:<10} 密码: {user_data['password']:<12} 角色: {user_data['role']}")
    print(f"\n已创建 {len(applications_data)} 条过户申请样例数据")

except Exception as e:
    db.rollback()
    print(f"初始化失败: {e}")
    import traceback
    traceback.print_exc()
finally:
    db.close()
