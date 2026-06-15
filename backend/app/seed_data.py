import json
from datetime import datetime, timedelta
from .database import get_db_context
from .utils import hash_password, generate_event_no, generate_import_batch_no, get_date_str, get_current_datetime


def seed_users(conn):
    users = [
        ("secretary", hash_password("123456"), "科室秘书", "内科", "张秘书"),
        ("doctor", hash_password("123456"), "质控医生", "质控科", "李医生"),
        ("director", hash_password("123456"), "医务部主任", "医务部", "王主任"),
    ]
    for username, pwd_hash, role, dept, name in users:
        existing = conn.execute(
            "SELECT id FROM users WHERE username = ?",
            (username,)
        ).fetchone()
        if not existing:
            conn.execute(
                "INSERT INTO users (username, password_hash, role, department, name) VALUES (?, ?, ?, ?, ?)",
                (username, pwd_hash, role, dept, name)
            )
    conn.commit()


def seed_medical_events(conn):
    users = conn.execute("SELECT id, username, role FROM users").fetchall()
    user_map = {u["username"]: u["id"] for u in users}

    secretary_id = user_map["secretary"]
    doctor_id = user_map["doctor"]
    director_id = user_map["director"]

    base_events = [
        {
            "patient_name": "张三",
            "patient_id": "P001",
            "department": "内科",
            "event_type": "不良事件",
            "event_level": "一般",
            "event_date": get_date_str(5),
            "description": "患者输液过程中出现皮疹",
            "status": "待分派",
            "created_by": secretary_id,
            "current_handler": None,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "李四",
            "patient_id": "P002",
            "department": "外科",
            "event_type": "事件上报",
            "event_level": "严重",
            "event_date": get_date_str(3),
            "description": "术后切口感染",
            "status": "已转办",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "王五",
            "patient_id": "P003",
            "department": "儿科",
            "event_type": "整改追踪",
            "event_level": "一般",
            "event_date": get_date_str(10),
            "description": "用药剂量错误",
            "status": "已回访",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "赵六",
            "patient_id": "P004",
            "department": "妇产科",
            "event_type": "不良事件",
            "event_level": "重大",
            "event_date": get_date_str(7),
            "description": "分娩过程中出现并发症",
            "status": "已归档",
            "created_by": secretary_id,
            "current_handler": director_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "孙七",
            "patient_id": "P005",
            "department": "内科",
            "event_type": "不良事件",
            "event_level": "一般",
            "event_date": get_date_str(15),
            "description": "过敏反应记录不全",
            "status": "待分派",
            "created_by": secretary_id,
            "current_handler": None,
            "is_overdue": 1,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "周八",
            "patient_id": "P006",
            "department": "外科",
            "event_type": "事件上报",
            "event_level": "严重",
            "event_date": get_date_str(20),
            "description": "手术器械遗留问题",
            "status": "已转办",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 1,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "吴九",
            "patient_id": "P007",
            "department": "急诊科",
            "event_type": "不良事件",
            "event_level": "一般",
            "event_date": get_date_str(2),
            "description": "急救设备故障",
            "status": "已退回",
            "created_by": secretary_id,
            "current_handler": secretary_id,
            "is_overdue": 0,
            "is_missing_material": 1,
            "conflict_flag": 0,
        },
        {
            "patient_name": "郑十",
            "patient_id": "P008",
            "department": "内科",
            "event_type": "整改追踪",
            "event_level": "一般",
            "event_date": get_date_str(4),
            "description": "病历书写不规范",
            "status": "已退回",
            "created_by": secretary_id,
            "current_handler": secretary_id,
            "is_overdue": 0,
            "is_missing_material": 1,
            "conflict_flag": 0,
        },
        {
            "patient_name": "冯十一",
            "patient_id": "P009",
            "department": "儿科",
            "event_type": "事件上报",
            "event_level": "严重",
            "event_date": get_date_str(6),
            "description": "疫苗接种反应",
            "status": "待分派",
            "created_by": secretary_id,
            "current_handler": None,
            "is_overdue": 0,
            "is_missing_material": 1,
            "conflict_flag": 0,
        },
        {
            "patient_name": "陈十二",
            "patient_id": "P010",
            "department": "外科",
            "event_type": "不良事件",
            "event_level": "重大",
            "event_date": get_date_str(8),
            "description": "麻醉意外",
            "status": "已转办",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 1,
        },
        {
            "patient_name": "楚十三",
            "patient_id": "P011",
            "department": "妇产科",
            "event_type": "事件上报",
            "event_level": "一般",
            "event_date": get_date_str(1),
            "description": "新生儿护理记录缺失",
            "status": "已回访",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "魏十四",
            "patient_id": "P012",
            "department": "内科",
            "event_type": "整改追踪",
            "event_level": "严重",
            "event_date": get_date_str(12),
            "description": "慢性病管理不到位",
            "status": "待分派",
            "created_by": secretary_id,
            "current_handler": None,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "蒋十五",
            "patient_id": "P013",
            "department": "急诊科",
            "event_type": "不良事件",
            "event_level": "一般",
            "event_date": get_date_str(9),
            "description": "急诊分诊错误",
            "status": "已转办",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "沈十六",
            "patient_id": "P014",
            "department": "外科",
            "event_type": "事件上报",
            "event_level": "严重",
            "event_date": get_date_str(11),
            "description": "术前评估不充分",
            "status": "已回访",
            "created_by": secretary_id,
            "current_handler": doctor_id,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
        {
            "patient_name": "韩十七",
            "patient_id": "P015",
            "department": "儿科",
            "event_type": "整改追踪",
            "event_level": "一般",
            "event_date": get_date_str(14),
            "description": "儿童用药安全问题",
            "status": "待分派",
            "created_by": secretary_id,
            "current_handler": None,
            "is_overdue": 0,
            "is_missing_material": 0,
            "conflict_flag": 0,
        },
    ]

    event_ids = []
    for event in base_events:
        event_no = generate_event_no()
        cursor = conn.execute(
            """
            INSERT INTO medical_events
            (event_no, patient_name, patient_id, department, event_type, event_level,
             event_date, description, status, created_by, current_handler,
             is_overdue, is_missing_material, conflict_flag)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_no,
                event["patient_name"],
                event["patient_id"],
                event["department"],
                event["event_type"],
                event["event_level"],
                event["event_date"],
                event["description"],
                event["status"],
                event["created_by"],
                event["current_handler"],
                event["is_overdue"],
                event["is_missing_material"],
                event["conflict_flag"],
            ),
        )
        event_ids.append(cursor.lastrowid)

    conn.commit()
    return event_ids


def seed_processing_records(conn, event_ids):
    users = conn.execute("SELECT id, username, role FROM users").fetchall()
    user_map = {u["username"]: {"id": u["id"], "role": u["role"]} for u in users}

    secretary = user_map["secretary"]
    doctor = user_map["doctor"]
    director = user_map["director"]

    records = [
        (event_ids[0], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[1], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[1], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办给质控医生", "事件需要紧急处理"),
        (event_ids[2], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[2], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办给质控医生", None),
        (event_ids[2], "回访", doctor["id"], doctor["role"], "已转办", "已回访", "完成患者回访", "患者情况稳定"),
        (event_ids[3], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[3], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办给质控医生", "重大事件"),
        (event_ids[3], "回访", doctor["id"], doctor["role"], "已转办", "已回访", "完成详细调查", "已采取整改措施"),
        (event_ids[3], "复核", director["id"], director["role"], "已回访", "已归档", "审核通过归档", "处理流程规范"),
        (event_ids[4], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[5], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[5], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[6], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[6], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[6], "退回", doctor["id"], doctor["role"], "已转办", "已退回", "材料不齐全，需补充", "缺少检查报告"),
        (event_ids[7], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[7], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[7], "退回", doctor["id"], doctor["role"], "已转办", "已退回", "描述不详细", "需要补充事件经过"),
        (event_ids[8], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[9], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[9], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", "并发冲突测试"),
        (event_ids[10], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[10], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[10], "回访", doctor["id"], doctor["role"], "已转办", "已回访", "完成回访", None),
        (event_ids[11], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[12], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[12], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[13], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
        (event_ids[13], "转办", doctor["id"], doctor["role"], "待分派", "已转办", "转办处理", None),
        (event_ids[13], "回访", doctor["id"], doctor["role"], "已转办", "已回访", "完成回访", None),
        (event_ids[14], "创建", secretary["id"], secretary["role"], None, "待分派", "初始创建", None),
    ]

    for event_id, action, operator, op_role, status_before, status_after, evidence, remark in records:
        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (event_id, action, operator, op_role, status_before, status_after, evidence, remark),
        )
    conn.commit()


def seed_audit_notes(conn, event_ids):
    users = conn.execute("SELECT id, username FROM users").fetchall()
    user_map = {u["username"]: u["id"] for u in users}

    notes = [
        (event_ids[3], "复核意见", "该事件处理流程规范，已采取有效整改措施，同意归档。", user_map["director"]),
        (event_ids[2], "回访记录", "患者及家属对处理结果满意，已进行健康教育。", user_map["doctor"]),
        (event_ids[6], "退回说明", "缺少关键检查报告，需补充后重新提交。", user_map["doctor"]),
        (event_ids[7], "退回说明", "事件经过描述不够详细，请补充时间、地点、涉及人员等信息。", user_map["doctor"]),
        (event_ids[9], "并发冲突", "该事件存在并发编辑冲突，需人工核实。", user_map["doctor"]),
        (event_ids[5], "逾期提醒", "该事件已逾期，请尽快处理。", user_map["doctor"]),
    ]

    for event_id, note_type, content, author in notes:
        conn.execute(
            "INSERT INTO audit_notes (event_id, note_type, content, author) VALUES (?, ?, ?, ?)",
            (event_id, note_type, content, author),
        )
    conn.commit()


def seed_exception_reasons(conn, event_ids):
    exceptions = [
        (event_ids[4], "逾期", "处理超时", "事件创建超过15天未处理", 0),
        (event_ids[5], "逾期", "处理超时", "事件创建超过20天未完成", 0),
        (event_ids[6], "缺材料", "缺少检查报告", "缺少患者血常规检查报告", 0),
        (event_ids[7], "缺材料", "缺少病程记录", "缺少完整的病程记录", 0),
        (event_ids[8], "缺材料", "缺少影像资料", "缺少CT检查影像资料", 0),
        (event_ids[6], "退回", "材料不齐全", "缺少关键医疗文件", 0),
        (event_ids[7], "退回", "信息不完整", "事件描述不详细", 0),
        (event_ids[9], "并发冲突", "版本冲突", "多人同时编辑导致版本冲突", 0),
    ]

    for event_id, exc_type, reason, detail, handled in exceptions:
        conn.execute(
            "INSERT INTO exception_reasons (event_id, exception_type, reason, detail, handled) VALUES (?, ?, ?, ?, ?)",
            (event_id, exc_type, reason, detail, handled),
        )
    conn.commit()


def seed_import_records(conn):
    batch_no = generate_import_batch_no()
    fail_details = json.dumps([
        {
            "row": 2,
            "event_no": "EV20260101ABC123",
            "patient_name": "测试患者1",
            "error": "患者ID格式不正确"
        },
        {
            "row": 5,
            "event_no": "EV20260102DEF456",
            "patient_name": "测试患者2",
            "error": "事件类型不在枚举范围内"
        },
    ], ensure_ascii=False)

    conn.execute(
        """
        INSERT INTO import_records
        (import_batch_no, file_name, total_count, success_count, fail_count,
         import_type, status, retry_count, fail_details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (batch_no, "events_import_20260101.csv", 10, 8, 2, "新增", "部分失败", 0, fail_details),
    )
    conn.commit()


def seed_attachments(conn, event_ids):
    users = conn.execute("SELECT id, username FROM users").fetchall()
    user_map = {u["username"]: u["id"] for u in users}
    secretary_id = user_map["secretary"]

    attachments = [
        (event_ids[0], "皮疹照片.jpg", "/uploads/rashes.jpg", 1024000, secretary_id),
        (event_ids[1], "术后记录.pdf", "/uploads/post_op.pdf", 2048000, secretary_id),
        (event_ids[3], "整改报告.docx", "/uploads/report.docx", 512000, secretary_id),
        (event_ids[10], "回访记录.pdf", "/uploads/visit.pdf", 768000, secretary_id),
    ]

    for event_id, file_name, file_path, file_size, upload_by in attachments:
        conn.execute(
            "INSERT INTO attachments (event_id, file_name, file_path, file_size, upload_by) VALUES (?, ?, ?, ?, ?)",
            (event_id, file_name, file_path, file_size, upload_by),
        )
    conn.commit()


def seed_all():
    with get_db_context() as conn:
        seed_users(conn)

        count = conn.execute("SELECT COUNT(*) as cnt FROM medical_events").fetchone()["cnt"]
        if count == 0:
            event_ids = seed_medical_events(conn)
            seed_processing_records(conn, event_ids)
            seed_audit_notes(conn, event_ids)
            seed_exception_reasons(conn, event_ids)
            seed_attachments(conn, event_ids)

        import_count = conn.execute("SELECT COUNT(*) as cnt FROM import_records").fetchone()["cnt"]
        if import_count == 0:
            seed_import_records(conn)
