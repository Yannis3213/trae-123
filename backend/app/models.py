from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional

from .db import get_connection, transaction
from .schemas import Role, Status, RecordSource


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                store TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS treatment_plans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_no TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                patient_gender TEXT NOT NULL,
                patient_age INTEGER NOT NULL,
                patient_phone TEXT NOT NULL,
                diagnosis TEXT NOT NULL,
                treatment_content TEXT NOT NULL,
                estimated_fee REAL NOT NULL,
                next_visit_date TEXT,
                remarks TEXT,
                status TEXT NOT NULL,
                current_handler_role TEXT,
                created_by INTEGER NOT NULL,
                created_by_name TEXT NOT NULL,
                doctor_processed INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (created_by) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS original_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                field_name TEXT NOT NULL,
                old_value TEXT,
                new_value TEXT,
                source TEXT NOT NULL DEFAULT '原始记录',
                submitted_by INTEGER NOT NULL,
                submitted_by_name TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                FOREIGN KEY (plan_id) REFERENCES treatment_plans(id)
            );

            CREATE TABLE IF NOT EXISTS supplementary_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                field_name TEXT NOT NULL,
                old_value TEXT,
                new_value TEXT,
                source TEXT NOT NULL DEFAULT '补录记录',
                correction_reason TEXT NOT NULL,
                submitted_by INTEGER NOT NULL,
                submitted_by_name TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                FOREIGN KEY (plan_id) REFERENCES treatment_plans(id)
            );

            CREATE TABLE IF NOT EXISTS audit_trail (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                from_status TEXT,
                to_status TEXT NOT NULL,
                audit_remark TEXT,
                action_role TEXT NOT NULL,
                action_by INTEGER NOT NULL,
                action_by_name TEXT NOT NULL,
                action_at TEXT NOT NULL,
                FOREIGN KEY (plan_id) REFERENCES treatment_plans(id)
            );

            CREATE TABLE IF NOT EXISTS exception_reasons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                reason TEXT NOT NULL,
                status TEXT NOT NULL,
                raised_by INTEGER NOT NULL,
                raised_by_name TEXT NOT NULL,
                raised_at TEXT NOT NULL,
                FOREIGN KEY (plan_id) REFERENCES treatment_plans(id)
            );
            """
        )
    finally:
        conn.close()


def seed_db() -> None:
    conn = get_connection()
    try:
        cur = conn.execute("SELECT COUNT(*) FROM users")
        if cur.fetchone()[0] > 0:
            return
    finally:
        conn.close()

    now = datetime.now().isoformat()
    users = [
        ("reception01", "123456", "李前台", Role.RECEPTION, "中心门店"),
        ("doctor01", "123456", "王医生", Role.DOCTOR, "中心门店"),
        ("director01", "123456", "张院长", Role.DIRECTOR, "中心门店"),
    ]

    with transaction() as conn:
        user_ids = []
        for u in users:
            cursor = conn.execute(
                "INSERT INTO users (username, password, name, role, store, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (*u, now),
            )
            user_ids.append(cursor.lastrowid)

        reception_id = user_ids[0]
        doctor_id = user_ids[1]
        director_id = user_ids[2]

        cases = [
            {
                "plan_no": "TP-2026-0001",
                "patient_name": "陈顺利",
                "patient_gender": "男",
                "patient_age": 35,
                "patient_phone": "13800138001",
                "diagnosis": "慢性牙周炎",
                "treatment_content": "超声波洁治+牙周刮治",
                "estimated_fee": 1800.0,
                "next_visit_date": (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d"),
                "status": Status.ACCEPTANCE_PASSED,
                "current_handler_role": None,
                "doctor_processed": 1,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.PENDING_REVIEW, "口腔医生处理完成，提交院长复核", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.PENDING_REVIEW, Status.ACCEPTANCE_PASSED, "门店院长复核通过（验收通过）", Role.DIRECTOR, director_id, "张院长"),
                ],
            },
            {
                "plan_no": "TP-2026-0002",
                "patient_name": "刘缺料",
                "patient_gender": "女",
                "patient_age": 28,
                "patient_phone": "13800138002",
                "diagnosis": "左上第一磨牙龋坏",
                "treatment_content": "树脂充填修复",
                "estimated_fee": 680.0,
                "next_visit_date": None,
                "status": Status.MATERIAL_SHORTAGE,
                "current_handler_role": Role.DOCTOR,
                "doctor_processed": 1,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "exception": "进口光固化树脂材料缺货，预计3天内到货",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单处理", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.MATERIAL_SHORTAGE, "材料不足，等待补货", Role.DOCTOR, doctor_id, "王医生"),
                ],
            },
            {
                "plan_no": "TP-2026-0003",
                "patient_name": "赵超时",
                "patient_gender": "男",
                "patient_age": 45,
                "patient_phone": "13800138003",
                "diagnosis": "下颌智齿冠周炎",
                "treatment_content": "智齿拔除术",
                "estimated_fee": 1500.0,
                "next_visit_date": None,
                "status": Status.TIMEOUT,
                "current_handler_role": Role.DOCTOR,
                "doctor_processed": 1,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "exception": "患者未按时就诊，超过预约时间48小时未联系上",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单处理", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.TIMEOUT, "患者超时未到", Role.DOCTOR, doctor_id, "王医生"),
                ],
            },
            {
                "plan_no": "TP-2026-0004",
                "patient_name": "周补正",
                "patient_gender": "女",
                "patient_age": 52,
                "patient_phone": "13800138004",
                "diagnosis": "牙列缺损",
                "treatment_content": "活动义齿修复",
                "estimated_fee": 3500.0,
                "next_visit_date": (datetime.now() + timedelta(days=14)).strftime("%Y-%m-%d"),
                "status": Status.RETURNED_CORRECTION,
                "current_handler_role": Role.RECEPTION,
                "doctor_processed": 0,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "exception": "治疗内容描述不完整，缺少咬合记录细节；患者年龄信息有误",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.RETURNED_CORRECTION, "退回前台补正，信息不完整", Role.DOCTOR, doctor_id, "王医生"),
                ],
                "correction": {
                    "reason": "治疗内容描述不完整，缺少咬合记录细节；患者年龄信息有误",
                    "fields": [("treatment_content", "活动义齿修复", "活动义齿修复（待补正咬合记录）"), ("patient_age", "52", "52（待确认）")],
                },
            },
            {
                "plan_no": "TP-2026-0006",
                "patient_name": "吴待复核",
                "patient_gender": "男",
                "patient_age": 40,
                "patient_phone": "13800138006",
                "diagnosis": "上颌中切牙外伤冠折",
                "treatment_content": "根管治疗后桩核冠修复",
                "estimated_fee": 5800.0,
                "next_visit_date": (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%d"),
                "status": Status.PENDING_REVIEW,
                "current_handler_role": Role.DIRECTOR,
                "doctor_processed": 1,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单处理", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.PENDING_REVIEW, "口腔医生处理完成，提交院长复核（含根管充填记录）", Role.DOCTOR, doctor_id, "王医生"),
                ],
                "trail_exception_remark": None,
            },
            {
                "plan_no": "TP-2026-0007",
                "patient_name": "郑未处理",
                "patient_gender": "女",
                "patient_age": 36,
                "patient_phone": "13800138007",
                "diagnosis": "氟斑牙美学修复需求",
                "treatment_content": "全瓷贴面修复（上下前牙各4颗）",
                "estimated_fee": 24000.0,
                "next_visit_date": None,
                "status": Status.PENDING_ACCEPT,
                "current_handler_role": Role.DOCTOR,
                "doctor_processed": 0,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单（医生尚未接单处理）", Role.RECEPTION, reception_id, "李前台"),
                ],
                "remark_note": "此单据故意保持医生未处理状态，用于演示院长强行复核时触发：状态冲突+异常原因+审计备注的独立事务写入",
            },
            {
                "plan_no": "TP-2026-0008",
                "patient_name": "钱院长退回",
                "patient_gender": "男",
                "patient_age": 62,
                "patient_phone": "13800138008",
                "diagnosis": "全口牙列缺损",
                "treatment_content": "全口种植覆盖义齿修复",
                "estimated_fee": 68000.0,
                "next_visit_date": (datetime.now() + timedelta(days=10)).strftime("%Y-%m-%d"),
                "status": Status.RETURNED_CORRECTION,
                "current_handler_role": Role.RECEPTION,
                "doctor_processed": 0,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "exception": "院长复核不通过：种植位点CBCT评估报告未附，治疗方案缺少详细分步计划表",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单处理", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.PENDING_REVIEW, "口腔医生处理完成，提交院长复核", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.PENDING_REVIEW, Status.RETURNED_CORRECTION, "门店院长复核退回：缺少CBCT评估及分步计划", Role.DIRECTOR, director_id, "张院长"),
                ],
                "correction": {
                    "reason": "院长复核退回：缺少种植位点CBCT评估报告，治疗方案需补充详细分步计划表",
                    "fields": [
                        ("treatment_content", "全口种植覆盖义齿修复", "全口种植覆盖义齿修复（待补CBCT评估与分步计划）"),
                        ("remarks", None, "院长反馈：需附上下颌骨水平骨量CBCT截面评估，分步排期需明确植体植入/二期/取模/戴牙时间节点"),
                    ],
                },
            },
            {
                "plan_no": "TP-2026-0005",
                "patient_name": "孙冲突",
                "patient_gender": "男",
                "patient_age": 30,
                "patient_phone": "13800138005",
                "diagnosis": "牙本质过敏",
                "treatment_content": "脱敏治疗",
                "estimated_fee": 320.0,
                "next_visit_date": None,
                "status": Status.STATUS_CONFLICT,
                "current_handler_role": None,
                "doctor_processed": 0,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "exception": "数据一致性异常：单据状态为待院长复核，但 doctor_processed 标记为未处理；请管理员核查。复核备注：无",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.PENDING_REVIEW, "口腔医生处理完成，提交院长复核", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.PENDING_REVIEW, Status.STATUS_CONFLICT, "数据一致性冲突：status=待院长复核 但 doctor_processed=0。复核备注：无。流程已停止原队列", Role.DIRECTOR, director_id, "张院长"),
                ],
            },
            {
                "plan_no": "TP-2026-0009",
                "patient_name": "冯矛盾",
                "patient_gender": "男",
                "patient_age": 44,
                "patient_phone": "13800138009",
                "diagnosis": "下颌第二磨牙残根",
                "treatment_content": "微创拔除+位点保存",
                "estimated_fee": 2200.0,
                "next_visit_date": (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d"),
                "status": Status.PENDING_REVIEW,
                "current_handler_role": Role.DIRECTOR,
                "doctor_processed": 0,
                "created_by": reception_id,
                "created_by_name": "李前台",
                "trail": [
                    (None, Status.PENDING_ACCEPT, "创建治疗计划单", Role.RECEPTION, reception_id, "李前台"),
                    (Status.PENDING_ACCEPT, Status.ACCEPTED, "口腔医生接单", Role.DOCTOR, doctor_id, "王医生"),
                    (Status.ACCEPTED, Status.PENDING_REVIEW, "（模拟异常：状态误流转至待院长复核，但医生处理位未置位）", Role.DOCTOR, doctor_id, "王医生"),
                ],
                "remark_note": "此单据演示真实的数据一致性冲突：status=待院长复核 但 doctor_processed=0。院长对本单据执行复核将触发 HTTP 409，并以独立事务写入状态冲突+异常原因+审计备注。",
            },
        ]

        created_at = now
        for case in cases:
            cursor = conn.execute(
                """INSERT INTO treatment_plans
                   (plan_no, patient_name, patient_gender, patient_age, patient_phone,
                    diagnosis, treatment_content, estimated_fee, next_visit_date, remarks,
                    status, current_handler_role, created_by, created_by_name, doctor_processed,
                    created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    case["plan_no"], case["patient_name"], case["patient_gender"], case["patient_age"],
                    case["patient_phone"], case["diagnosis"], case["treatment_content"], case["estimated_fee"],
                    case["next_visit_date"], None, case["status"], case["current_handler_role"],
                    case["created_by"], case["created_by_name"], case["doctor_processed"], created_at, created_at,
                ),
            )
            plan_id = cursor.lastrowid

            for idx, (from_s, to_s, remark, role, by_id, by_name) in enumerate(case["trail"]):
                action_time = (datetime.now() - timedelta(minutes=len(case["trail"]) - idx)).isoformat()
                conn.execute(
                    """INSERT INTO audit_trail
                       (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (plan_id, from_s, to_s, remark, role, by_id, by_name, action_time),
                )
                if from_s is None:
                    for fname, init_val in [
                        ("diagnosis", case["diagnosis"]),
                        ("treatment_content", case["treatment_content"]),
                        ("estimated_fee", str(case["estimated_fee"])),
                    ]:
                        conn.execute(
                            """INSERT INTO original_records
                               (plan_id, field_name, old_value, new_value, source, submitted_by, submitted_by_name, submitted_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                            (plan_id, fname, None, init_val, RecordSource.ORIGINAL, by_id, by_name, action_time),
                        )

            if "exception" in case:
                conn.execute(
                    """INSERT INTO exception_reasons
                       (plan_id, reason, status, raised_by, raised_by_name, raised_at)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (plan_id, case["exception"], case["status"], case["trail"][-1][4], case["trail"][-1][5], created_at),
                )

            if "correction" in case:
                for fname, old_v, new_v in case["correction"]["fields"]:
                    conn.execute(
                        """INSERT INTO supplementary_records
                           (plan_id, field_name, old_value, new_value, source, correction_reason,
                            submitted_by, submitted_by_name, submitted_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (plan_id, fname, old_v, new_v, RecordSource.SUPPLEMENTARY, case["correction"]["reason"],
                         reception_id, "李前台", created_at),
                    )
