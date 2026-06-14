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


def _insert_records(conn, records):
    for r in records:
        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            r,
        )


def _insert_notes(conn, notes):
    for n in notes:
        conn.execute(
            """INSERT INTO audit_notes
            (application_id, author_id, author_role, content, note_type)
            VALUES (?, ?, ?, ?, ?)""",
            n,
        )


def _insert_exceptions(conn, exceptions):
    for e in exceptions:
        conn.execute(
            """INSERT INTO exception_reasons
            (application_id, category, reason, detail, created_by, created_at, resolved)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            e,
        )


def _insert_materials(conn, app_id, materials):
    for m in materials:
        conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, file_path, status, uploaded_at, verified_at, verified_by, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (app_id, *m),
        )


def _seed_normal_flow(conn):
    apps = [
        ("王明", "中国", "E12345678", "旅游签证", "日本", "2026-07-10", "2026-07-17",
         "normal", "pending_verification", "guide_supervisor", 2,
         (NOW + timedelta(days=20)).strftime(FMT_DATE), 1, 2),
        ("李华", "中国", "E23456789", "商务签证", "韩国", "2026-07-15", "2026-07-22",
         "high", "pending_verification", "guide_supervisor", 2,
         (NOW + timedelta(days=18)).strftime(FMT_DATE), 1, 2),
        ("赵丽", "中国", "E34567890", "旅游签证", "泰国", "2026-07-20", "2026-07-27",
         "normal", "submitted", "scheduler", 1,
         (NOW + timedelta(days=25)).strftime(FMT_DATE), 4, 1),
        ("周杰", "中国", "E45678901", "留学签证", "英国", "2026-08-01", "2026-09-01",
         "urgent", "verification_passed", "guide_supervisor", 2,
         (NOW + timedelta(days=15)).strftime(FMT_DATE), 1, 3),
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

    _insert_materials(conn, 1, [
        ("identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "银行流水", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "在职证明", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("travel", "行程单", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("travel", "酒店预订单", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ])
    _insert_materials(conn, 2, [
        ("identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("identity", "身份证复印件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("financial", "在职证明", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("travel", "邀请函", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("travel", "行程单", None, "pending", None, None, None, None),
    ])
    _insert_materials(conn, 3, [
        ("identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("identity", "身份证复印件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("financial", "银行流水", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("travel", "酒店预订单", None, "uploaded", NOW.strftime(FMT), None, None, None),
    ])
    _insert_materials(conn, 4, [
        ("identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "存款证明", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("education", "录取通知书", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("education", "学费缴纳凭证", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ])

    _insert_records(conn, [
        (1, "创建申请", None, "draft", 1, "scheduler", "新建日本旅游签证申请"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "护照原件（identity）：待上传 → 已上传"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "身份证复印件（identity）：待上传 → 已上传"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "银行流水（financial）：待上传 → 已上传"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "在职证明（financial）：待上传 → 已上传"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "行程单（travel）：待上传 → 已上传"),
        (1, "材料状态变更", "draft", "draft", 1, "scheduler", "酒店预订单（travel）：待上传 → 已上传"),
        (1, "提交申请", "draft", "submitted", 1, "scheduler", "材料已齐全，提交核验"),
        (1, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配给导游主管核验"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "护照原件（identity）：已上传 → 核验通过"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "身份证复印件（identity）：已上传 → 核验通过"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "银行流水（financial）：已上传 → 核验通过"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "在职证明（financial）：已上传 → 核验通过"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "行程单（travel）：已上传 → 核验通过"),
        (1, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "酒店预订单（travel）：已上传 → 核验通过"),
        (4, "创建申请", None, "draft", 1, "scheduler", "新建英国留学签证申请"),
        (4, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (4, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (4, "核验通过", "pending_verification", "verification_passed", 2, "guide_supervisor", "留学材料齐全，核验通过"),
    ])

    _insert_notes(conn, [
        (1, 1, "scheduler", "创建签证申请 #1：王明 日本", "decision"),
        (1, 1, "scheduler", "草稿 → 提交申请：材料已齐全，提交核验", "decision"),
        (1, 1, "scheduler", "提交申请 → 开始核验：分配给导游主管核验", "decision"),
        (1, 2, "guide_supervisor", "全部 6 项材料核验通过，可进入下一步", "general"),
        (2, 1, "scheduler", "创建签证申请 #2：李华 韩国商务", "decision"),
        (2, 1, "scheduler", "材料未齐先行提交，等待补充行程单", "general"),
        (2, 2, "guide_supervisor", "注意：韩国商务签要求行程单，待补齐", "exception"),
        (3, 4, "scheduler", "创建签证申请 #3：赵丽 泰国", "decision"),
        (4, 1, "scheduler", "创建签证申请 #4：周杰 英国留学（紧急）", "decision"),
        (4, 2, "guide_supervisor", "草稿 → 提交申请 → 核验通过：留学材料齐全", "decision"),
    ])

    conn.execute(
        """INSERT INTO submission_tracking
        (application_id, submission_channel, submission_date, tracking_no, expected_result_date, actual_result_date, result_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (1, "签证中心", None, None, (NOW + timedelta(days=20)).strftime(FMT_DATE), None, "pending", "待递交"),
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
         "scheduler", 1, (NOW + timedelta(days=5)).strftime(FMT_DATE), 1, 3),
    )
    _insert_materials(conn, app_id, [
        ("identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "银行流水", None, "pending", None, None, None, None),
        ("financial", "在职证明", None, "pending", None, None, None, None),
    ])
    _insert_records(conn, [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建新加坡旅游签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验（未检查材料完整性）"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "护照原件（identity）：已上传 → 核验通过"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "身份证复印件（identity）：已上传 → 核验通过"),
        (app_id, "核验失败", "pending_verification", "verification_failed", 2, "guide_supervisor", "缺少银行流水和在职证明，无法通过核验"),
    ])
    _insert_exceptions(conn, [
        (app_id, "material", "缺少必要材料", "银行流水和在职证明未上传", 2, NOW.strftime(FMT), 0),
    ])
    _insert_notes(conn, [
        (app_id, 1, "scheduler", "创建签证申请 #5：孙伟 新加坡", "decision"),
        (app_id, 2, "guide_supervisor", "核验失败：银行流水和在职证明缺失", "exception"),
        (app_id, 2, "guide_supervisor", "已退回计调补正，要求 3 天内补齐", "correction"),
    ])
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
         overdue_date, 1, 2),
        ("吴八", "中国", "E78901234", "旅游签证", "澳大利亚",
         "2026-06-25", "2026-07-05", "high", "submitted", "scheduler", 4,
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
    _insert_materials(conn, 6, [
        ("identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("identity", "身份证复印件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("financial", "在职证明", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("travel", "美方邀请函", None, "uploaded", NOW.strftime(FMT), None, None, None),
    ])
    _insert_materials(conn, 7, [
        ("identity", "护照原件", None, "uploaded", NOW.strftime(FMT), None, None, None),
        ("identity", "身份证复印件", None, "pending", None, None, None, None),
        ("financial", "银行流水", None, "pending", None, None, None, None),
    ])
    _insert_records(conn, [
        (6, "创建申请", None, "draft", 1, "scheduler", "新建美国商务签证申请（URGENT）"),
        (6, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (6, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验给李主管"),
        (7, "创建申请", None, "draft", 4, "scheduler", "新建澳大利亚旅游签证申请"),
    ])
    _insert_exceptions(conn, [
        (6, "deadline", "申请处理超时", f"核验环节已超时3天（截止 {overdue_date}），责任人：李主管", 1, NOW.strftime(FMT), 0),
    ])
    _insert_notes(conn, [
        (6, 1, "scheduler", "创建签证申请 #6：钱七 美国商务（紧急）", "decision"),
        (6, 3, "ops_manager", f"⚠️ 已逾期 3 天，截止 {overdue_date}，当前处理人李主管未完成核验", "exception"),
        (6, 3, "ops_manager", "节点超时责任：李主管（guide_supervisor）需在今日内处理", "decision"),
        (7, 4, "scheduler", "创建签证申请 #7：吴八 澳大利亚", "decision"),
        (7, 4, "scheduler", f"临期预警：截止 {approaching_date}，仍缺少身份证和银行流水", "exception"),
    ])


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
         "scheduler", 1, (NOW + timedelta(days=10)).strftime(FMT_DATE), 1, 4),
    )
    _insert_materials(conn, app_id, [
        ("identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "银行流水", None, "rejected", NOW.strftime(FMT), NOW.strftime(FMT), 2, "余额不足 5 万人民币要求"),
        ("financial", "存款证明", None, "pending", None, None, None, None),
        ("education", "录取通知书", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ])
    _insert_records(conn, [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建加拿大留学签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "护照原件（identity）：已上传 → 核验通过"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "身份证复印件（identity）：已上传 → 核验通过"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "银行流水（financial）：已上传 → 核验驳回"),
        (app_id, "材料状态变更", "pending_verification", "pending_verification", 2, "guide_supervisor", "录取通知书（education）：已上传 → 核验通过"),
        (app_id, "核验通过", "pending_verification", "verification_passed", 2, "guide_supervisor", "材料基本齐全，银行流水余额存疑，建议运营复核"),
        (app_id, "开始复核", "verification_passed", "pending_review", 2, "guide_supervisor", "提交运营负责人复核"),
        (app_id, "退回补正", "pending_review", "returned_for_correction", 3, "ops_manager", "银行流水余额不足，需补充存款证明"),
    ])
    _insert_exceptions(conn, [
        (app_id, "material", "银行流水不符合要求", "余额不足（要求 5 万人民币），需补充存款证明", 3, NOW.strftime(FMT), 0),
        (app_id, "status", "退回补正", "银行流水余额不足，需补充存款证明", 3, NOW.strftime(FMT), 0),
    ])
    _insert_notes(conn, [
        (app_id, 1, "scheduler", "创建签证申请 #8：郑十 加拿大留学", "decision"),
        (app_id, 2, "guide_supervisor", "核验通过，但银行流水余额存疑，标记给运营复核", "general"),
        (app_id, 3, "ops_manager", "复核驳回：银行流水余额不足，需补充存款证明", "exception"),
        (app_id, 3, "ops_manager", "已退回计调补正，补正期限 5 天", "correction"),
    ])
    conn.execute(
        """INSERT INTO correction_requests
        (application_id, requested_by, requested_by_role, reason, required_materials, status, deadline, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (app_id, 3, "ops_manager", "银行流水余额不足（要求 5 万人民币），需补充存款证明", "存款证明", "pending",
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
         (NOW + timedelta(days=12)).strftime(FMT_DATE), 1, 3),
    )
    _insert_materials(conn, app_id, [
        ("identity", "护照原件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("identity", "身份证复印件", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("financial", "银行流水", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("employment", "工作合同", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
        ("employment", "德方邀请函", None, "verified", NOW.strftime(FMT), NOW.strftime(FMT), 2, None),
    ])
    _insert_records(conn, [
        (app_id, "创建申请", None, "draft", 1, "scheduler", "新建德国工作签证申请"),
        (app_id, "提交申请", "draft", "submitted", 1, "scheduler", "提交核验"),
        (app_id, "开始核验", "submitted", "pending_verification", 1, "scheduler", "分配核验"),
        (app_id, "核验通过", "pending_verification", "verification_passed", 2, "guide_supervisor", "德方工作签材料齐全"),
        (app_id, "开始复核", "verification_passed", "pending_review", 2, "guide_supervisor", "提交运营复核"),
        (app_id, "复核通过", "pending_review", "review_passed", 3, "ops_manager", "复核通过，可归档"),
    ])
    _insert_notes(conn, [
        (app_id, 1, "scheduler", "创建签证申请 #9：冯十一 德国工作签", "decision"),
        (app_id, 2, "guide_supervisor", "核验通过：工作合同、邀请函、流水全部齐全", "general"),
        (app_id, 3, "ops_manager", "复核通过，待归档", "decision"),
        (app_id, 3, "ops_manager", "状态冲突测试：此状态下计调/导游主管无法操作，只有运营负责人可归档", "exception"),
    ])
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
