from datetime import datetime, timedelta
from database import get_db, init_db, reset_db

NOW = datetime.now()
FMT = "%Y-%m-%d %H:%M:%S"
FMT_DATE = "%Y-%m-%d"


def seed():
    reset_db()
    conn = get_db()
    try:
        _seed_users(conn)
        _seed_normal_flow(conn)
        _seed_missing_material(conn)
        _seed_overdue(conn)
        _seed_returned_correction(conn)
        _seed_status_conflict(conn)
        conn.commit()
    finally:
        conn.close()


def _seed_users(conn):
    users = [
        ("scheduler_zhang", "张计调", "scheduler"),
        ("supervisor_li", "李主管", "guide_supervisor"),
        ("ops_wang", "王运营", "ops_manager"),
        ("scheduler_zhao", "赵计调", "scheduler"),
        ("supervisor_chen", "陈主管", "guide_supervisor"),
    ]
    for u in users:
        conn.execute(
            "INSERT INTO users (username, display_name, role) VALUES (?, ?, ?)", u
        )


def _seed_normal_flow(conn):
    apps = [
        ("王明", "中国", "E12345678", "旅游签证", "日本", "2026-07-10", "2026-07-17",
         "normal", "pending_verification", "guide_supervisor", 2,
         (NOW + timedelta(days=20)).strftime(FMT_DATE), 1, 1),
        ("李华", "中国", "E23456789", "商务签证", "韩国", "2026-07-15", "2026-07-22",
         "high", "pending_verification", "guide_supervisor", 2,
         (NOW + timedelta(days=18)).strftime(FMT_DATE), 1, 2),
        ("赵丽", "中国", "E34567890", "旅游签证", "泰国", "2026-07-20", "2026-07-27",
         "normal", "submitted", "scheduler", 1,
         (NOW + timedelta(days=25)).strftime(FMT_DATE), 4, 1),
        ("周杰", "中国", "E45678901", "留学签证", "英国", "2026-08-01", "2026-09-01",
         "urgent", "verification_passed", "ops_manager", 3,
         (NOW + timedelta(days=15)).strftime(FMT_DATE), 1, 2),
    ]
    for a in apps:
        conn.execute(
            """INSERT INTO visa_applications
            (applicant_name, nationality, passport_no, visa_type, destination_country,
             travel_date, return_date, priority, status, current_handler_role,
             current_handler_id, deadline, created_by, version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            a,
        )
    app_id = 1
    materials = [
        (app_id, "identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "identity", "身份证复印件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "financial", "银行流水", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "financial", "在职证明", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "travel", "行程单", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "travel", "酒店预订单", None, "uploaded", NOW.strftime(FMT), None, None, None),
    ]
    for m in materials:
        conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, file_path, status, uploaded_at, verified_at, verified_by, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            m,
        )
    records = [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建日本旅游签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "材料已齐全，提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配给导游主管核验"),
    ]
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )
    conn.execute(
        """INSERT INTO submission_tracking
        (application_id, submission_channel, submission_date, tracking_no, expected_result_date, actual_result_date, result_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (app_id, "签证中心", None, None, (NOW + timedelta(days=20)).strftime(FMT_DATE), None, "pending", "待递交"),
    )


def _seed_missing_material(conn):
    app_id = 5
    conn.execute(
        """INSERT INTO visa_applications
        (applicant_name, nationality, passport_no, visa_type, destination_country,
         travel_date, return_date, priority, status, current_handler_role,
         current_handler_id, deadline, created_by, version)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ("孙伟", "中国", "E56789012", "旅游签证", "新加坡",
         "2026-07-05", "2026-07-12", "high", "verification_failed",
         "scheduler", 1, (NOW + timedelta(days=5)).strftime(FMT_DATE), 1, 2),
    )
    materials = [
        (app_id, "identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "identity", "身份证复印件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "financial", "银行流水", None, "pending", None, None, None, None),
        (app_id, "financial", "在职证明", None, "pending", None, None, None, None),
    ]
    for m in materials:
        conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, file_path, status, uploaded_at, verified_at, verified_by, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            m,
        )
    records = [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建新加坡旅游签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "核验失败", "pending_verification", "verification_failed", 2, "guide_supervisor", "缺少银行流水和在职证明"),
    ]
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )
    conn.execute(
        """INSERT INTO exception_reasons
        (application_id, category, reason, detail, created_by, created_at, resolved)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (app_id, "material", "缺少必要材料", "银行流水和在职证明未上传", 2, NOW.strftime(FMT), 0),
    )
    conn.execute(
        """INSERT INTO correction_requests
        (application_id, requested_by, requested_by_role, reason, required_materials, status, deadline, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (app_id, 2, "guide_supervisor", "材料不完整，需补正", "银行流水,在职证明", "pending",
         (NOW + timedelta(days=3)).strftime(FMT_DATE), NOW.strftime(FMT)),
    )


def _seed_overdue(conn):
    overdue_date = (NOW - timedelta(days=3)).strftime(FMT_DATE)
    approaching_date = (NOW + timedelta(days=2)).strftime(FMT_DATE)
    apps = [
        ("钱七", "中国", "E67890123", "商务签证", "美国",
         "2026-06-20", "2026-06-30", "urgent", "pending_verification", "guide_supervisor", 2,
         overdue_date, 1, 1),
        ("吴八", "中国", "E78901234", "旅游签证", "澳大利亚",
         "2026-06-25", "2026-07-05", "high", "submitted", "scheduler", 1,
         approaching_date, 4, 1),
    ]
    for a in apps:
        conn.execute(
            """INSERT INTO visa_applications
            (applicant_name, nationality, passport_no, visa_type, destination_country,
             travel_date, return_date, priority, status, current_handler_role,
             current_handler_id, deadline, created_by, version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            a,
        )
    app_id = 6
    records = [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建美国商务签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
    ]
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )
    conn.execute(
        """INSERT INTO exception_reasons
        (application_id, category, reason, detail, created_by, created_at, resolved)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (app_id, "deadline", "申请处理超时", "核验环节已超时3天", 1, NOW.strftime(FMT), 0),
    )


def _seed_returned_correction(conn):
    app_id = 8
    conn.execute(
        """INSERT INTO visa_applications
        (applicant_name, nationality, passport_no, visa_type, destination_country,
         travel_date, return_date, priority, status, current_handler_role,
         current_handler_id, deadline, created_by, version)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ("郑十", "中国", "E89012345", "留学签证", "加拿大",
         "2026-08-15", "2026-12-15", "normal", "returned_for_correction",
         "scheduler", 1, (NOW + timedelta(days=10)).strftime(FMT_DATE), 1, 3),
    )
    materials = [
        (app_id, "identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        (app_id, "identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        (app_id, "financial", "银行流水", None, "rejected", NOW.strftime(FMT), NOW.strftime(FMT), 2, "余额不足"),
        (app_id, "financial", "存款证明", None, "pending", None, None, None, None),
        (app_id, "education", "录取通知书", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ]
    for m in materials:
        conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, file_path, status, uploaded_at, verified_at, verified_by, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            m,
        )
    records = [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建加拿大留学签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "核验通过", "pending_verification", "verification_passed", 2, "guide_supervisor", "材料基本齐全"),
        (app_id, "开始复核", "verification_passed", "pending_review", 2, "guide_supervisor", "提交运营负责人复核"),
        (app_id, "退回补正", "pending_review", "returned_for_correction", 3, "ops_manager", "银行流水余额不足，需补充存款证明"),
    ]
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )
    conn.execute(
        """INSERT INTO exception_reasons
        (application_id, category, reason, detail, created_by, created_at, resolved)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (app_id, "material", "银行流水不符合要求", "余额不足，需补充存款证明", 3, NOW.strftime(FMT), 0),
    )
    conn.execute(
        """INSERT INTO correction_requests
        (application_id, requested_by, requested_by_role, reason, required_materials, status, deadline, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (app_id, 3, "ops_manager", "银行流水余额不足，需补充存款证明", "存款证明", "pending",
         (NOW + timedelta(days=5)).strftime(FMT_DATE), NOW.strftime(FMT)),
    )


def _seed_status_conflict(conn):
    app_id = 9
    conn.execute(
        """INSERT INTO visa_applications
        (applicant_name, nationality, passport_no, visa_type, destination_country,
         travel_date, return_date, priority, status, current_handler_role,
         current_handler_id, deadline, created_by, version)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ("冯十一", "中国", "E90123456", "工作签证", "德国",
         "2026-07-25", "2027-01-25", "high", "review_passed", "ops_manager", 3,
         (NOW + timedelta(days=12)).strftime(FMT_DATE), 1, 2),
    )
    materials = [
        (app_id, "identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        (app_id, "identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        (app_id, "financial", "银行流水", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        (app_id, "employment", "工作合同", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        (app_id, "employment", "邀请函", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ]
    for m in materials:
        conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, file_path, status, uploaded_at, verified_at, verified_by, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            m,
        )
    records = [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建德国工作签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "核验通过", "pending_verification", "verification_passed", 2, "guide_supervisor", "材料齐全"),
        (app_id, "开始复核", "verification_passed", "pending_review", 2, "guide_supervisor", "提交运营复核"),
        (app_id, "复核通过", "pending_review", "review_passed", 3, "ops_manager", "复核通过，可归档"),
    ]
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )
    conn.execute(
        """INSERT INTO submission_tracking
        (application_id, submission_channel, submission_date, tracking_no, expected_result_date, actual_result_date, result_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (app_id, "签证中心", NOW.strftime(FMT_DATE), "DE20260614001",
         (NOW + timedelta(days=14)).strftime(FMT_DATE), None, "pending", "已递交签证中心"),
    )


if __name__ == "__main__":
    seed()
    print("数据库初始化并填充演示数据完成")
