import uuid
import json
from datetime import datetime, timedelta

from . import database
from .auth import get_password_hash, ROLE_REGISTRAR, ROLE_SUPERVISOR, ROLE_REVIEWER


def seed_demo_data():
    database.init_db()

    existing = database.query_one("SELECT COUNT(*) as cnt FROM users")
    if existing and existing["cnt"] > 0:
        print("Seed data already exists, skipping.")
        return

    print("Seeding demo data...")

    users = [
        ("registrar", "registrar123", "张登记", ROLE_REGISTRAR),
        ("supervisor", "supervisor123", "李主管", ROLE_SUPERVISOR),
        ("reviewer", "reviewer123", "王复核", ROLE_REVIEWER),
    ]
    user_ids = {}
    for username, password, real_name, role in users:
        hashed = get_password_hash(password)
        uid = database.execute(
            "INSERT INTO users (username, password_hash, real_name, role) VALUES (?, ?, ?, ?)",
            (username, hashed, real_name, role),
        )
        user_ids[role] = uid
        print(f"  Created user: {username} / {password} ({real_name}, {role})")

    events = [
        {
            "title": "2024年春季读书分享会",
            "description": "邀请知名作家分享创作心得，与读者面对面交流",
            "event_date": "2024-03-15 14:00",
            "location": "图书馆三楼报告厅",
            "max_participants": 100,
            "status": "open",
        },
        {
            "title": "少儿绘本阅读工作坊",
            "description": "面向6-12岁儿童的绘本阅读与手工活动",
            "event_date": "2024-03-20 10:00",
            "location": "图书馆少儿活动室",
            "max_participants": 30,
            "status": "open",
        },
        {
            "title": "数字资源使用培训",
            "description": "图书馆数字资源检索与使用方法培训",
            "event_date": "2024-03-25 15:00",
            "location": "图书馆电子阅览室",
            "max_participants": 50,
            "status": "completed",
        },
    ]
    event_ids = []
    for ev in events:
        eid = database.execute(
            """INSERT INTO events (title, description, event_date, location, max_participants, status, created_by)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                ev["title"],
                ev["description"],
                ev["event_date"],
                ev["location"],
                ev["max_participants"],
                ev["status"],
                user_ids[ROLE_REGISTRAR],
            ),
        )
        event_ids.append(eid)
        print(f"  Created event: {ev['title']}")

    registrations = [
        {
            "event_id": event_ids[0],
            "reader_name": "陈小明",
            "reader_card_no": "RD20240001",
            "reader_phone": "13800138001",
            "status": "registered",
        },
        {
            "event_id": event_ids[0],
            "reader_name": "刘芳芳",
            "reader_card_no": "RD20240002",
            "reader_phone": "13800138002",
            "status": "queued",
        },
        {
            "event_id": event_ids[1],
            "reader_name": "王小朋",
            "reader_card_no": "RD20240003",
            "reader_phone": "13800138003",
            "status": "registered",
        },
        {
            "event_id": event_ids[2],
            "reader_name": "赵大海",
            "reader_card_no": "RD20240004",
            "reader_phone": "13800138004",
            "status": "registered",
        },
    ]
    reg_ids = []
    for reg in registrations:
        rid = database.execute(
            """INSERT INTO registrations (event_id, reader_name, reader_card_no, reader_phone, status, registered_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                reg["event_id"],
                reg["reader_name"],
                reg["reader_card_no"],
                reg["reader_phone"],
                reg["status"],
                datetime.now().strftime("%Y-%m-%d %H:%M:%S") if reg["status"] == "registered" else None,
            ),
        )
        reg_ids.append(rid)
        print(f"  Created registration: {reg['reader_name']} ({reg['status']})")

    database.execute(
        """INSERT INTO checkins (registration_id, event_id, checkin_method, operator_id)
           VALUES (?, ?, ?, ?)""",
        (reg_ids[0], event_ids[0], "manual", user_ids[ROLE_REGISTRAR]),
    )
    database.execute(
        """INSERT INTO checkins (registration_id, event_id, checkin_method, operator_id)
           VALUES (?, ?, ?, ?)""",
        (reg_ids[2], event_ids[1], "manual", user_ids[ROLE_REGISTRAR]),
    )

    forms_data = [
        {
            "form_no": f"RAF{datetime.now().strftime('%Y%m%d')}001",
            "registration_id": reg_ids[0],
            "event_id": event_ids[0],
            "reader_name": "陈小明",
            "reader_card_no": "RD20240001",
            "reader_phone": "13800138001",
            "activity_title": "2024年春季读书分享会",
            "activity_date": "2024-03-15 14:00",
            "form_status": "pending_review",
            "source": "online",
            "import_data": json.dumps({
                "reader_name": "陈小明",
                "reader_card_no": "RD20240001",
                "reader_phone": "13800138001",
                "activity_title": "2024年春季读书分享会",
                "activity_date": "2024-03-15 14:00",
            }, ensure_ascii=False),
            "online_data": json.dumps({
                "reader_name": "陈小明",
                "reader_card_no": "RD20240001",
                "reader_phone": "13800138001",
                "activity_title": "2024年春季读书分享会",
                "activity_date": "2024-03-15 14:00",
            }, ensure_ascii=False),
            "business_priority": 0,
            "created_by": user_ids[ROLE_REGISTRAR],
            "current_handler": user_ids[ROLE_SUPERVISOR],
            "deadline": (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S"),
            "version": 1,
        },
        {
            "form_no": f"RAF{datetime.now().strftime('%Y%m%d')}002",
            "registration_id": reg_ids[2],
            "event_id": event_ids[1],
            "reader_name": "王小朋",
            "reader_card_no": "RD20240003",
            "reader_phone": "13800138003",
            "activity_title": "少儿绘本阅读工作坊",
            "activity_date": "2024-03-20 10:00",
            "form_status": "draft",
            "source": "online",
            "import_data": json.dumps({
                "reader_name": "王小朋",
                "reader_card_no": "RD20240003",
                "reader_phone": "13800138003",
                "activity_title": "少儿绘本阅读工作坊",
                "activity_date": "2024-03-20 10:00",
            }, ensure_ascii=False),
            "online_data": json.dumps({
                "reader_name": "王小朋",
                "reader_card_no": "RD20240003",
                "reader_phone": "13800138003",
                "activity_title": "少儿绘本阅读工作坊",
                "activity_date": "2024-03-20 10:00",
            }, ensure_ascii=False),
            "business_priority": 0,
            "created_by": user_ids[ROLE_REGISTRAR],
            "current_handler": user_ids[ROLE_REGISTRAR],
            "deadline": (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S"),
            "version": 1,
        },
        {
            "form_no": f"RAF{datetime.now().strftime('%Y%m%d')}003",
            "registration_id": reg_ids[3],
            "event_id": event_ids[2],
            "reader_name": "赵大海",
            "reader_card_no": "RD20240004",
            "reader_phone": "13800138004",
            "activity_title": "数字资源使用培训",
            "activity_date": "2024-03-25 15:00",
            "form_status": "archived",
            "source": "online",
            "import_data": json.dumps({
                "reader_name": "赵大海",
                "reader_card_no": "RD20240004",
                "reader_phone": "13800138004",
                "activity_title": "数字资源使用培训",
                "activity_date": "2024-03-25 15:00",
            }, ensure_ascii=False),
            "online_data": json.dumps({
                "reader_name": "赵大海",
                "reader_card_no": "RD20240004",
                "reader_phone": "13800138004",
                "activity_title": "数字资源使用培训",
                "activity_date": "2024-03-25 15:00",
            }, ensure_ascii=False),
            "business_priority": 0,
            "created_by": user_ids[ROLE_REGISTRAR],
            "current_handler": None,
            "deadline": (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S"),
            "version": 2,
        },
        {
            "form_no": f"RAF{datetime.now().strftime('%Y%m%d')}004",
            "registration_id": reg_ids[0],
            "event_id": event_ids[0],
            "reader_name": "钱慧敏",
            "reader_card_no": "RD20240001",
            "reader_phone": "13900139005",
            "activity_title": "春季读书分享会",
            "activity_date": "2024-03-16",
            "form_status": "correction_needed",
            "source": "import",
            "has_discrepancy": 1,
            "discrepancy_fields": json.dumps([
                {
                    "field_name": "reader_name",
                    "field_label": "读者姓名",
                    "online_value": "陈小明",
                    "import_value": "钱慧敏",
                    "data_source": "registrations"
                },
                {
                    "field_name": "reader_phone",
                    "field_label": "联系电话",
                    "online_value": "13800138001",
                    "import_value": "13900139005",
                    "data_source": "registrations"
                },
                {
                    "field_name": "activity_title",
                    "field_label": "活动名称",
                    "online_value": "2024年春季读书分享会",
                    "import_value": "春季读书分享会",
                    "data_source": "events"
                },
                {
                    "field_name": "activity_date",
                    "field_label": "活动日期",
                    "online_value": "2024-03-15 14:00",
                    "import_value": "2024-03-16",
                    "data_source": "events"
                }
            ], ensure_ascii=False),
            "import_data": json.dumps({
                "reader_name": "钱慧敏",
                "reader_card_no": "RD20240001",
                "reader_phone": "13900139005",
                "activity_title": "春季读书分享会",
                "activity_date": "2024-03-16",
            }, ensure_ascii=False),
            "online_data": json.dumps({
                "reader_name": "陈小明",
                "reader_card_no": "RD20240001",
                "reader_phone": "13800138001",
                "activity_title": "2024年春季读书分享会",
                "activity_date": "2024-03-15 14:00",
            }, ensure_ascii=False),
            "import_batch_id": "BATCH20240301",
            "business_priority": 200,
            "created_by": user_ids[ROLE_REGISTRAR],
            "current_handler": user_ids[ROLE_REGISTRAR],
            "deadline": (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d %H:%M:%S"),
            "version": 1,
        },
        {
            "form_no": f"RAF{datetime.now().strftime('%Y%m%d')}005",
            "registration_id": None,
            "event_id": event_ids[0],
            "reader_name": "孙志强",
            "reader_card_no": "RD20240006",
            "reader_phone": "13800138006",
            "activity_title": "2024年春季读书分享会",
            "activity_date": "2024-03-15 14:00",
            "form_status": "reviewing",
            "source": "import",
            "import_data": json.dumps({
                "reader_name": "孙志强",
                "reader_card_no": "RD20240006",
                "reader_phone": "13800138006",
                "activity_title": "2024年春季读书分享会",
                "activity_date": "2024-03-15 14:00",
            }, ensure_ascii=False),
            "online_data": json.dumps({
                "reader_name": "孙志强",
                "reader_card_no": "RD20240006",
                "reader_phone": "13800138006",
                "activity_title": "2024年春季读书分享会",
                "activity_date": "2024-03-15 14:00",
            }, ensure_ascii=False),
            "import_batch_id": "BATCH20240301",
            "business_priority": 10,
            "created_by": user_ids[ROLE_REGISTRAR],
            "current_handler": user_ids[ROLE_REVIEWER],
            "deadline": (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S"),
            "version": 2,
        },
    ]

    form_ids = []
    for fd in forms_data:
        fid = database.execute(
            """INSERT INTO reader_activity_forms
               (form_no, registration_id, event_id, reader_name, reader_card_no, reader_phone,
                activity_title, activity_date, form_status, source, import_batch_id,
                has_discrepancy, discrepancy_fields, import_data, online_data,
                business_priority, deadline, created_by, current_handler, version)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                fd["form_no"],
                fd["registration_id"],
                fd["event_id"],
                fd["reader_name"],
                fd["reader_card_no"],
                fd["reader_phone"],
                fd["activity_title"],
                fd["activity_date"],
                fd["form_status"],
                fd["source"],
                fd.get("import_batch_id"),
                fd.get("has_discrepancy", 0),
                fd.get("discrepancy_fields"),
                fd.get("import_data"),
                fd.get("online_data"),
                fd.get("business_priority", 0),
                fd["deadline"],
                fd["created_by"],
                fd["current_handler"],
                fd["version"],
            ),
        )
        form_ids.append(fid)
        print(f"  Created activity form: {fd['form_no']} ({fd['form_status']})")

    database.execute(
        """INSERT INTO attachments (form_id, file_name, file_type, file_size, evidence_type, uploaded_by)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (form_ids[0], "签到表_陈小明.pdf", "application/pdf", 102400, "signin_evidence", user_ids[ROLE_REGISTRAR]),
    )
    database.execute(
        """INSERT INTO attachments (form_id, file_name, file_type, file_size, evidence_type, uploaded_by)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (form_ids[2], "活动总结报告.pdf", "application/pdf", 204800, "summary_report", user_ids[ROLE_SUPERVISOR]),
    )
    database.execute(
        """INSERT INTO attachments (form_id, file_name, file_type, file_size, evidence_type, uploaded_by)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (form_ids[3], "批量导入附件_钱慧敏.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
         51200, "import_evidence", user_ids[ROLE_REGISTRAR]),
    )

    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[0], "submit", "draft", "pending_review", user_ids[ROLE_REGISTRAR], "张登记", "登记完成，提交审核"),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[2], "submit", "draft", "pending_review", user_ids[ROLE_REGISTRAR], "张登记", "登记完成"),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[2], "approve", "pending_review", "reviewing", user_ids[ROLE_SUPERVISOR], "李主管", "审核通过，提交复核"),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[2], "archive", "reviewing", "archived", user_ids[ROLE_REVIEWER], "王复核", "复核通过，归档完成"),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[3], "import", None, "correction_needed", user_ids[ROLE_REGISTRAR], "张登记", "批量导入，存在差异待补正"),
    )

    database.execute(
        """INSERT INTO audit_notes (form_id, note_type, content, operator_id, operator_name)
           VALUES (?, ?, ?, ?, ?)""",
        (form_ids[2], "review", "活动资料齐全，签到记录完整，同意归档", user_ids[ROLE_REVIEWER], "王复核"),
    )
    database.execute(
        """INSERT INTO audit_notes (form_id, note_type, content, operator_id, operator_name)
           VALUES (?, ?, ?, ?, ?)""",
        (form_ids[3], "correction", "系统检测到4处数据差异，请核实补正: 读者姓名: 导入值='钱慧敏', 线上值='陈小明' (来源: registrations); 联系电话: 导入值='13900139005', 线上值='13800138001' (来源: registrations); 活动名称: 导入值='春季读书分享会', 线上值='2024年春季读书分享会' (来源: events); 活动日期: 导入值='2024-03-16', 线上值='2024-03-15 14:00' (来源: events)", user_ids[ROLE_REGISTRAR], "张登记"),
    )
    database.execute(
        """INSERT INTO audit_notes (form_id, note_type, content, operator_id, operator_name)
           VALUES (?, ?, ?, ?, ?)""",
        (form_ids[3], "review", "该证号 RD20240001 在系统中已存在报名记录，读者姓名为陈小明，导入数据显示为钱慧敏，存在明显不一致，请联系读者确认身份并补正全部4处差异", user_ids[ROLE_SUPERVISOR], "李主管"),
    )

    database.execute(
        """INSERT INTO exception_reasons (form_id, reason_type, description, detail, resolved)
           VALUES (?, ?, ?, ?, ?)""",
        (form_ids[3], "status_conflict", "导入数据与线上记录存在4处差异", "读者姓名: 导入值='钱慧敏', 线上值='陈小明' (来源: registrations); 联系电话: 导入值='13900139005', 线上值='13800138001' (来源: registrations); 活动名称: 导入值='春季读书分享会', 线上值='2024年春季读书分享会' (来源: events); 活动日期: 导入值='2024-03-16', 线上值='2024-03-15 14:00' (来源: events)", 0),
    )

    database.execute(
        """INSERT INTO processing_records (form_id, action, operator_id, operator_name, remark, from_status, to_status)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[3], "import", user_ids[ROLE_REGISTRAR], "张登记", "批量导入创建活动单，系统检测到4处数据差异", None, "correction_needed"),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, operator_id, operator_name, remark, from_status, to_status)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[3], "auto_check", None, "系统", "自动比对线上报名记录与导入数据", None, None),
    )
    database.execute(
        """INSERT INTO processing_records (form_id, action, operator_id, operator_name, remark, from_status, to_status)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (form_ids[3], "assign", user_ids[ROLE_SUPERVISOR], "李主管", "分配给登记员进行补正", "correction_needed", "correction_needed"),
    )

    database.execute(
        """INSERT INTO import_batches (batch_id, file_name, total_count, success_count, failed_count, status, imported_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        ("BATCH20240301", "读者活动名单_202403.xlsx", 3, 2, 1, "completed", user_ids[ROLE_REGISTRAR]),
    )
    database.execute(
        """INSERT INTO import_failures (batch_id, row_index, row_data, error_type, error_message)
           VALUES (?, ?, ?, ?, ?)""",
        (
            "BATCH20240301",
            2,
            '{"reader_name":"李雷","reader_card_no":"RD20240007","activity_title":"2024年春季读书分享会"}',
            "missing_evidence",
            "缺少必要的活动参与凭证字段",
        ),
    )

    print("\nSeed data completed!")
    print("\nDemo accounts:")
    print("  读者活动登记员: registrar / registrar123")
    print("  读者活动审核主管: supervisor / supervisor123")
    print("  图书馆复核负责人: reviewer / reviewer123")
    print("\n四类演示数据:")
    print("  1. 草稿状态 - 登记中 (王小朋 绘本阅读工作坊)")
    print("  2. 待审核 - 登记完成待主管审核 (陈小明 春季读书分享会)")
    print("  3. 已归档 - 完整流程走完 (赵大海 数字资源培训)")
    print("  4. 待补正 - 批量导入有差异 (钱慧敏 春季读书分享会-导入, 4处差异: 姓名/电话/活动名/日期)")
    print("\n差异演示说明:")
    print("  - 钱慧敏的活动单关联了 RD20240001 证号")
    print("  - 线上报名记录显示该证号属于陈小明")
    print("  - 导入数据与线上记录存在4处差异:")
    print("    * 读者姓名: 钱慧敏 vs 陈小明 (来源: registrations)")
    print("    * 联系电话: 13900139005 vs 13800138001 (来源: registrations)")
    print("    * 活动名称: 春季读书分享会 vs 2024年春季读书分享会 (来源: events)")
    print("    * 活动日期: 2024-03-16 vs 2024-03-15 14:00 (来源: events)")


if __name__ == "__main__":
    seed_demo_data()
