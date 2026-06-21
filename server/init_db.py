import asyncio
import aiosqlite
from datetime import datetime, timedelta
from passlib.context import CryptContext

from database import init_db

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
DATABASE_URL = "tcm_transfer.db"


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


async def init_demo_data():
    print("=== 开始创建数据库表 ===")
    await init_db()
    print("✓ 数据库表创建完成")

    async with aiosqlite.connect(DATABASE_URL) as db:
        await db.execute("PRAGMA foreign_keys = ON")
        db.row_factory = aiosqlite.Row

        print("\n=== 开始初始化演示数据 ===")

        users = [
            ("registrar1", hash_password("123456"), "registrar", "李登记"),
            ("auditor1", hash_password("123456"), "auditor", "王审核"),
            ("reviewer1", hash_password("123456"), "reviewer", "张复核"),
        ]

        for username, pwd_hash, role, name in users:
            cursor = await db.execute(
                "SELECT id FROM users WHERE username = ?", (username,)
            )
            if not await cursor.fetchone():
                await db.execute(
                    """
                    INSERT INTO users (username, password_hash, role, name)
                    VALUES (?, ?, ?, ?)
                    """,
                    (username, pwd_hash, role, name)
                )
                print(f"✓ 创建用户: {name} ({role})")

        await db.commit()

        cursor = await db.execute("SELECT id, username, role FROM users")
        user_rows = await cursor.fetchall()
        user_map = {row["role"]: {"id": row["id"], "username": row["username"]} for row in user_rows}

        consultations = [
            ("WZ20240115001", "张三", "男", 45, "13800138001", "2024-01-15", "中医内科", "陈医生",
             "脾胃虚弱", "胃脘胀痛，食少纳呆，神疲乏力", "舌淡苔白腻", "脉缓弱", 0, None),
            ("WZ20240220001", "李四", "女", 32, "13800138002", "2024-02-20", "中医内科", "刘医生",
             "风寒感冒", "恶寒发热，头痛身痛，鼻塞流清涕", "舌苔薄白", "脉浮紧", 1, "四诊记录不完整，缺少脉象详细描述"),
            ("WZ20240310001", "王五", "男", 56, "13800138003", "2024-03-10", "针灸科", "赵医生",
             "腰椎间盘突出", "腰痛连及下肢，活动受限，夜间加重", "舌暗紫有瘀斑", "脉弦涩", 0, None),
            ("WZ20240405001", "赵六", "女", 28, "13800138004", "2024-04-05", "中医妇科", "孙医生",
             "月经不调", "经期延后，经量少色淡，伴小腹冷痛", "舌淡苔薄白", "脉细弱", 1, "主诉症状记录不完整"),
            ("WZ20240512001", "钱七", "男", 5, "13800138005", "2024-05-12", "中医儿科", "周医生",
             "小儿咳嗽", "咳嗽频作，痰白清稀，伴鼻塞流涕", "舌淡红苔白滑", "脉浮滑", 0, None),
        ]

        consultation_ids = []
        for c in consultations:
            cursor = await db.execute(
                """
                INSERT INTO consultation_records (
                    consultation_no, patient_name, patient_gender, patient_age,
                    patient_phone, visit_date, department, doctor_name, diagnosis,
                    symptoms, tongue, pulse, has_abnormal, abnormal_reason
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                c
            )
            consultation_ids.append(cursor.lastrowid)
        print(f"✓ 创建 {len(consultation_ids)} 条问诊档案")
        await db.commit()

        prescriptions = [
            (consultation_ids[0], "CF20240115001", "张三", "男", 45, "陈医生", "2024-01-15",
             "脾胃虚弱",
             "党参15g、白术12g、茯苓12g、炙甘草6g\n陈皮9g、半夏9g、木香6g、砂仁6g",
             "7剂，每日1剂", "水煎服，早晚分服，饭后温服",
             "忌生冷油腻，避免劳累", 0, None),
            (consultation_ids[1], "CF20240220001", "李四", "女", 32, "刘医生", "2024-02-20",
             "风寒感冒",
             "麻黄9g、桂枝9g、杏仁9g、炙甘草6g\n生姜3片、大枣3枚",
             "5剂，每日1剂", "水煎服，温服取汗，避风寒",
             "服药后加盖衣被，取微汗即可，不可大汗", 1, "缺少患者身份证复印件，处方签字不清晰"),
            (consultation_ids[2], "CF20240310001", "王五", "男", 56, "赵医生", "2024-03-10",
             "腰椎间盘突出",
             "当归15g、川芎9g、赤芍12g、桃仁30g、红花9g\n牛膝12g、地龙9g、羌活9g、炙甘草6g",
             "10剂，每日1剂", "水煎服，饭后服，配合针灸治疗",
             "卧床休息，避免弯腰负重，注意腰部保暖", 1, "附子用量30g超出常规剂量范围（3-15g），需医生确认"),
            (consultation_ids[3], "CF20240405001", "赵六", "女", 28, "孙医生", "2024-04-05",
             "月经不调",
             "当归12g、熟地15g、白芍12g、川芎9g\n黄芪15g、党参12g、益母草15g、香附9g",
             "15剂，每日1剂", "水煎服，经期停服，经后继续",
             "保持心情舒畅，忌生冷饮食，避免熬夜", 1, "舌象脉象记录缺失，诊断依据不足"),
            (consultation_ids[4], "CF20240512001", "钱七", "男", 5, "周医生", "2024-05-12",
             "小儿咳嗽",
             "麻黄6g、杏仁6g、炙甘草3g、紫苏叶6g\n防风6g、桔梗6g、前胡6g",
             "3剂，每日1剂", "水煎服，少量频服，温服为主",
             "多喝温水，避免受风，饮食宜清淡", 0, None),
        ]

        prescription_ids = []
        for p in prescriptions:
            cursor = await db.execute(
                """
                INSERT INTO prescriptions (
                    consultation_id, prescription_no, patient_name, patient_gender,
                    patient_age, doctor_name, prescription_date, diagnosis,
                    herbs, dosage, frequency, notes, has_abnormal, abnormal_reason
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                p
            )
            prescription_ids.append(cursor.lastrowid)
        print(f"✓ 创建 {len(prescription_ids)} 条处方")
        await db.commit()

        base_date = datetime.now()

        transfer_data = [
            {
                "transfer_no": "ZF202401150001",
                "prescription_id": prescription_ids[0],
                "consultation_id": consultation_ids[0],
                "status": "验收通过",
                "current_handler_role": "reviewer",
                "current_handler_id": user_map["reviewer"]["id"],
                "version": 4,
                "abnormal_type": None,
                "abnormal_reason": None,
                "evidence": None,
                "supplement_content": None,
                "original_value": None,
                "is_overdue": False,
                "is_returned": False,
                "returned_reason": None,
                "created_by": user_map["registrar"]["id"],
                "created_at": base_date - timedelta(days=30),
                "type": "正常流程（已归档）",
            },
            {
                "transfer_no": "ZF202402200001",
                "prescription_id": prescription_ids[1],
                "consultation_id": consultation_ids[1],
                "status": "已接单",
                "current_handler_role": "registrar",
                "current_handler_id": user_map["registrar"]["id"],
                "version": 3,
                "abnormal_type": "材料缺失",
                "abnormal_reason": "缺少患者身份证复印件，处方签字不清晰",
                "evidence": "处方扫描件第2页签字模糊，身份证附件缺失",
                "supplement_content": None,
                "original_value": "原记录：患者身份证已核验，处方签字确认",
                "is_overdue": False,
                "is_returned": True,
                "returned_reason": "材料不全，退回补正，请补充身份证复印件和处方原件",
                "created_by": user_map["registrar"]["id"],
                "created_at": base_date - timedelta(days=15),
                "type": "退回补正→待登记员补正",
            },
            {
                "transfer_no": "ZF202403100001",
                "prescription_id": prescription_ids[2],
                "consultation_id": consultation_ids[2],
                "status": "已接单",
                "current_handler_role": "reviewer",
                "current_handler_id": None,
                "version": 3,
                "abnormal_type": "剂量异常",
                "abnormal_reason": "附子用量30g超出常规剂量范围（3-15g）",
                "evidence": "处方第1行附子剂量标注30g，常规剂量为3-15g",
                "supplement_content": "医生确认：患者属沉寒痼冷，需大剂量温阳，短期使用，密切观察",
                "original_value": "原记录：附子15g",
                "is_overdue": True,
                "is_returned": False,
                "returned_reason": None,
                "created_by": user_map["registrar"]["id"],
                "created_at": base_date - timedelta(days=10),
                "type": "逾期→审核主管已办理→待复核归档",
            },
            {
                "transfer_no": "ZF202404050001",
                "prescription_id": prescription_ids[3],
                "consultation_id": consultation_ids[3],
                "status": "待接单",
                "current_handler_role": "auditor",
                "current_handler_id": None,
                "version": 1,
                "abnormal_type": "记录不完整",
                "abnormal_reason": "舌象脉象记录缺失，诊断依据不足",
                "evidence": "问诊档案四诊信息中舌象、脉象栏空白",
                "supplement_content": None,
                "original_value": None,
                "is_overdue": False,
                "is_returned": False,
                "returned_reason": None,
                "created_by": user_map["registrar"]["id"],
                "created_at": base_date - timedelta(days=5),
                "type": "待接单→待审核主管接单",
            },
            {
                "transfer_no": "ZF202405120001",
                "prescription_id": prescription_ids[4],
                "consultation_id": consultation_ids[4],
                "status": "待接单",
                "current_handler_role": "registrar",
                "current_handler_id": None,
                "version": 1,
                "abnormal_type": "历史补录",
                "abnormal_reason": "2023年度历史档案电子化补录，信息需核对",
                "evidence": "该记录为2023年12月纸质档案扫描补录，原始字迹部分模糊",
                "supplement_content": None,
                "original_value": "原记录：腰膝酸软\n补录后：腰膝酸软，伴头晕耳鸣，失眠多梦",
                "is_overdue": False,
                "is_returned": False,
                "returned_reason": None,
                "created_by": user_map["registrar"]["id"],
                "created_at": base_date - timedelta(days=2),
                "type": "待接单→待登记员接单",
            },
        ]

        transfer_ids = []
        for t in transfer_data:
            cursor = await db.execute(
                """
                INSERT INTO transfer_orders (
                    transfer_no, prescription_id, consultation_id, status,
                    current_handler_role, current_handler_id, version,
                    abnormal_type, abnormal_reason, evidence, supplement_content,
                    original_value, is_overdue, is_returned, returned_reason,
                    created_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    t["transfer_no"], t["prescription_id"], t["consultation_id"],
                    t["status"], t["current_handler_role"], t["current_handler_id"],
                    t["version"], t["abnormal_type"], t["abnormal_reason"],
                    t["evidence"], t["supplement_content"], t["original_value"],
                    1 if t["is_overdue"] else 0, 1 if t["is_returned"] else 0,
                    t["returned_reason"], t["created_by"], t["created_at"]
                )
            )
            transfer_ids.append(cursor.lastrowid)
            print(f"✓ 创建流转单 {t['transfer_no']} - {t['type']}")
        await db.commit()

        version_records = [
            {
                "transfer_id": transfer_ids[0],
                "version": 1,
                "status": "待接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "create",
                "remark": "创建处方流转单，信息完整，提交审核",
                "created_at": base_date - timedelta(days=30),
            },
            {
                "transfer_id": transfer_ids[0],
                "version": 2,
                "status": "已接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "accept",
                "remark": "登记员接单，流转至审核主管",
                "created_at": base_date - timedelta(days=29),
            },
            {
                "transfer_id": transfer_ids[0],
                "version": 3,
                "status": "已接单",
                "handler_role": "auditor",
                "handler_id": user_map["auditor"]["id"],
                "operation": "handle",
                "remark": "审核主管办理，信息完整无误，提交复核",
                "created_at": base_date - timedelta(days=28),
            },
            {
                "transfer_id": transfer_ids[0],
                "version": 4,
                "status": "验收通过",
                "handler_role": "reviewer",
                "handler_id": user_map["reviewer"]["id"],
                "operation": "archive",
                "remark": "复核负责人验收通过，归档完成",
                "created_at": base_date - timedelta(days=27),
            },
            {
                "transfer_id": transfer_ids[1],
                "version": 1,
                "status": "待接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "create",
                "remark": "创建处方流转单，发现材料缺失",
                "abnormal_reason": "缺少患者身份证复印件，处方签字不清晰",
                "original_value": "原记录：患者身份证已核验，处方签字确认",
                "created_at": base_date - timedelta(days=15),
            },
            {
                "transfer_id": transfer_ids[1],
                "version": 2,
                "status": "已接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "accept",
                "remark": "登记员接单，流转至审核主管",
                "created_at": base_date - timedelta(days=14),
            },
            {
                "transfer_id": transfer_ids[1],
                "version": 3,
                "status": "已接单",
                "handler_role": "auditor",
                "handler_id": user_map["auditor"]["id"],
                "operation": "return",
                "remark": "材料不全，退回登记员补正",
                "created_at": base_date - timedelta(days=12),
            },
            {
                "transfer_id": transfer_ids[2],
                "version": 1,
                "status": "待接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "create",
                "remark": "创建处方流转单，发现剂量异常",
                "abnormal_reason": "附子用量30g超出常规剂量范围（3-15g）",
                "evidence": "处方第1行附子剂量标注30g",
                "original_value": "原记录：附子15g",
                "created_at": base_date - timedelta(days=10),
            },
            {
                "transfer_id": transfer_ids[2],
                "version": 2,
                "status": "已接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "accept",
                "remark": "登记员接单，流转至审核主管，已联系医生确认剂量",
                "created_at": base_date - timedelta(days=9),
            },
            {
                "transfer_id": transfer_ids[2],
                "version": 3,
                "status": "已接单",
                "handler_role": "auditor",
                "handler_id": user_map["auditor"]["id"],
                "operation": "handle",
                "remark": "审核主管办理完成，提交复核负责人",
                "supplement_content": "医生确认：患者属沉寒痼冷，需大剂量温阳",
                "created_at": base_date - timedelta(days=8),
            },
            {
                "transfer_id": transfer_ids[3],
                "version": 1,
                "status": "待接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "create",
                "remark": "创建处方流转单，发现记录不完整，流转至审核主管",
                "abnormal_reason": "舌象脉象记录缺失，诊断依据不足",
                "created_at": base_date - timedelta(days=5),
            },
            {
                "transfer_id": transfer_ids[4],
                "version": 1,
                "status": "待接单",
                "handler_role": "registrar",
                "handler_id": user_map["registrar"]["id"],
                "operation": "create",
                "remark": "创建处方流转单，历史补录记录需核对",
                "abnormal_reason": "2023年度历史档案电子化补录，信息需核对",
                "original_value": "原记录：腰膝酸软\n补录后：腰膝酸软，伴头晕耳鸣",
                "created_at": base_date - timedelta(days=2),
            },
        ]

        for v in version_records:
            await db.execute(
                """
                INSERT INTO transfer_versions (
                    transfer_order_id, version, status, handler_role, handler_id,
                    operation, remark, abnormal_reason, evidence, supplement_content,
                    original_value, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    v["transfer_id"], v["version"], v["status"],
                    v["handler_role"], v["handler_id"], v["operation"],
                    v.get("remark"), v.get("abnormal_reason"),
                    v.get("evidence"), v.get("supplement_content"),
                    v.get("original_value"), v["created_at"]
                )
            )
        print(f"✓ 创建 {len(version_records)} 条版本记录")
        await db.commit()

        audit_records = [
            {
                "transfer_id": transfer_ids[0],
                "operation_type": "create",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "new_status": "待接单",
                "remark": "创建处方流转单，信息完整",
                "created_at": base_date - timedelta(days=30),
            },
            {
                "transfer_id": transfer_ids[0],
                "operation_type": "accept",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "old_status": "待接单",
                "new_status": "已接单",
                "remark": "登记员接单，流转至审核主管",
                "created_at": base_date - timedelta(days=29),
            },
            {
                "transfer_id": transfer_ids[0],
                "operation_type": "handle",
                "operator_id": user_map["auditor"]["id"],
                "operator_role": "auditor",
                "old_status": "已接单",
                "new_status": "已接单",
                "remark": "审核主管办理，确认无误，提交复核",
                "created_at": base_date - timedelta(days=28),
            },
            {
                "transfer_id": transfer_ids[0],
                "operation_type": "archive",
                "operator_id": user_map["reviewer"]["id"],
                "operator_role": "reviewer",
                "old_status": "已接单",
                "new_status": "验收通过",
                "remark": "复核负责人验收通过，归档完成",
                "created_at": base_date - timedelta(days=27),
            },
            {
                "transfer_id": transfer_ids[1],
                "operation_type": "create",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "new_status": "待接单",
                "remark": "创建处方流转单，发现材料缺失",
                "created_at": base_date - timedelta(days=15),
            },
            {
                "transfer_id": transfer_ids[1],
                "operation_type": "accept",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "old_status": "待接单",
                "new_status": "已接单",
                "remark": "登记员接单，流转至审核主管",
                "created_at": base_date - timedelta(days=14),
            },
            {
                "transfer_id": transfer_ids[1],
                "operation_type": "return",
                "operator_id": user_map["auditor"]["id"],
                "operator_role": "auditor",
                "old_status": "已接单",
                "new_status": "已接单",
                "remark": "材料不全，退回登记员补正",
                "created_at": base_date - timedelta(days=12),
            },
            {
                "transfer_id": transfer_ids[2],
                "operation_type": "create",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "new_status": "待接单",
                "remark": "创建处方流转单，发现剂量异常",
                "created_at": base_date - timedelta(days=10),
            },
            {
                "transfer_id": transfer_ids[2],
                "operation_type": "accept",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "old_status": "待接单",
                "new_status": "已接单",
                "remark": "登记员接单，流转至审核主管",
                "created_at": base_date - timedelta(days=9),
            },
            {
                "transfer_id": transfer_ids[2],
                "operation_type": "supplement",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "old_status": "已接单",
                "new_status": "已接单",
                "remark": "补正：补充医生确认说明",
                "created_at": base_date - timedelta(days=8.5),
            },
            {
                "transfer_id": transfer_ids[2],
                "operation_type": "handle",
                "operator_id": user_map["auditor"]["id"],
                "operator_role": "auditor",
                "old_status": "已接单",
                "new_status": "已接单",
                "remark": "审核主管办理完成，提交复核负责人",
                "created_at": base_date - timedelta(days=8),
            },
            {
                "transfer_id": transfer_ids[3],
                "operation_type": "create",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "new_status": "待接单",
                "remark": "创建处方流转单，发现记录不完整",
                "created_at": base_date - timedelta(days=5),
            },
            {
                "transfer_id": transfer_ids[4],
                "operation_type": "create",
                "operator_id": user_map["registrar"]["id"],
                "operator_role": "registrar",
                "new_status": "待接单",
                "remark": "创建处方流转单，历史补录需核对",
                "created_at": base_date - timedelta(days=2),
            },
        ]

        for a in audit_records:
            await db.execute(
                """
                INSERT INTO audit_trails (
                    transfer_order_id, operation_type, operator_id, operator_role,
                    old_status, new_status, remark, ip_address, user_agent,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    a["transfer_id"], a["operation_type"], a["operator_id"],
                    a["operator_role"], a.get("old_status"), a.get("new_status"),
                    a.get("remark"), "127.0.0.1", "DemoClient/1.0",
                    a["created_at"]
                )
            )
        print(f"✓ 创建 {len(audit_records)} 条审计轨迹")
        await db.commit()

        abnormal_ledger = [
            {
                "abnormal_no": "YC202401001",
                "consultation_id": consultation_ids[1],
                "prescription_id": prescription_ids[1],
                "transfer_order_id": transfer_ids[1],
                "abnormal_type": "材料缺失",
                "abnormal_reason": "缺少患者身份证复印件，处方签字不清晰",
                "evidence": "处方扫描件第2页签字模糊",
                "status": "已接单",
                "created_by": user_map["registrar"]["id"],
                "handled_by": None,
                "handled_at": None,
            },
            {
                "abnormal_no": "YC202401002",
                "consultation_id": consultation_ids[2],
                "prescription_id": prescription_ids[2],
                "transfer_order_id": transfer_ids[2],
                "abnormal_type": "剂量异常",
                "abnormal_reason": "附子用量30g超出常规剂量范围（3-15g）",
                "evidence": "处方第1行附子剂量标注",
                "status": "已接单",
                "created_by": user_map["registrar"]["id"],
                "handled_by": user_map["auditor"]["id"],
                "handled_at": base_date - timedelta(days=8),
            },
            {
                "abnormal_no": "YC202401003",
                "consultation_id": consultation_ids[3],
                "prescription_id": prescription_ids[3],
                "transfer_order_id": transfer_ids[3],
                "abnormal_type": "记录不完整",
                "abnormal_reason": "舌象脉象记录缺失，诊断依据不足",
                "evidence": "问诊档案四诊信息不完整",
                "status": "待接单",
                "created_by": user_map["registrar"]["id"],
                "handled_by": None,
                "handled_at": None,
            },
            {
                "abnormal_no": "YC202401004",
                "consultation_id": consultation_ids[4],
                "prescription_id": prescription_ids[4],
                "transfer_order_id": transfer_ids[4],
                "abnormal_type": "历史补录",
                "abnormal_reason": "2023年度历史档案电子化补录，信息需核对",
                "evidence": "历史档案扫描件字迹部分模糊",
                "status": "待接单",
                "created_by": user_map["registrar"]["id"],
                "handled_by": None,
                "handled_at": None,
            },
        ]

        for al in abnormal_ledger:
            await db.execute(
                """
                INSERT INTO abnormal_ledger (
                    abnormal_no, consultation_id, prescription_id, transfer_order_id,
                    abnormal_type, abnormal_reason, evidence, status,
                    created_by, handled_by, handled_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    al["abnormal_no"], al.get("consultation_id"), al.get("prescription_id"),
                    al.get("transfer_order_id"), al["abnormal_type"],
                    al["abnormal_reason"], al.get("evidence"), al["status"],
                    al["created_by"], al.get("handled_by"), al.get("handled_at")
                )
            )
        print(f"✓ 创建 {len(abnormal_ledger)} 条异常台账")
        await db.commit()

        print("\n=== 演示数据初始化完成 ===")
        print("\n演示账号：")
        print("  处方流转登记员：registrar1 / 123456")
        print("  处方流转审核主管：auditor1 / 123456")
        print("  中医馆复核负责人：reviewer1 / 123456")
        print("\n流转单状态覆盖：")
        print("  ✓ 已归档（待接单→登记员接单→审核主管办理→复核负责人归档）")
        print("  ✓ 退回补正→待登记员补正（审核主管退回登记员）")
        print("  ✓ 逾期→审核主管已办理→待复核归档（reviewer可归档）")
        print("  ✓ 待接单→待审核主管接单（auditor待接单）")
        print("  ✓ 待接单→待登记员接单（registrar待接单）")


if __name__ == "__main__":
    import os
    db_path = os.path.join(os.path.dirname(__file__), DATABASE_URL)
    if os.path.exists(db_path):
        print("⚠️  数据库已存在，将追加演示数据")
    asyncio.run(init_demo_data())
