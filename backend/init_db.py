import os
import sys
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.database import Base, engine, SessionLocal
from app.models import (
    User, ReleaseApplication, ProcessRecord, Attachment, AuditLog,
    BatchImportBatch, BatchImportItem, BatchProcessBatch, BatchProcessItem,
    Role, Status, Priority, ConflictType
)
from app import auth


BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOADS_DIR = os.path.join(BACKEND_DIR, "uploads")


def create_uploads_dir():
    if not os.path.exists(UPLOADS_DIR):
        os.makedirs(UPLOADS_DIR)
        print(f"[OK] 创建目录: {UPLOADS_DIR}")
    else:
        print(f"[SKIP] 目录已存在: {UPLOADS_DIR}")


def create_users(session):
    users_data = [
        {
            "username": "registrar01",
            "full_name": "发布登记员王芳",
            "email": "wangfang@example.com",
            "role": Role.REGISTRAR,
        },
        {
            "username": "auditor01",
            "full_name": "发布审核主管李强",
            "email": "liqiang@example.com",
            "role": Role.AUDITOR,
        },
        {
            "username": "reviewer01",
            "full_name": "复核负责人赵明",
            "email": "zhaoming@example.com",
            "role": Role.REVIEWER,
        },
        {
            "username": "pmassist01",
            "full_name": "项目助理陈静",
            "email": "chenjing@example.com",
            "role": Role.PM_ASSISTANT,
        },
        {
            "username": "devlead01",
            "full_name": "开发负责人周伟",
            "email": "zhouwei@example.com",
            "role": Role.DEV_LEAD,
        },
        {
            "username": "delivery01",
            "full_name": "交付经理孙磊",
            "email": "sunlei@example.com",
            "role": Role.DELIVERY_MGR,
        },
    ]
    created = []
    for ud in users_data:
        u = session.query(User).filter(User.username == ud["username"]).first()
        if u:
            print(f"[SKIP] 用户已存在: {ud['username']}")
            created.append(u)
            continue
        user = User(
            username=ud["username"],
            full_name=ud["full_name"],
            email=ud["email"],
            hashed_password=auth.get_password_hash("123456"),
            role=ud["role"],
            is_active=1,
        )
        session.add(user)
        created.append(user)
        print(f"[OK] 创建用户: {ud['username']} / {ud['full_name']} / role={ud['role'].value}")
    session.flush()
    return {u.username: u for u in created}


def create_import_batch(session, users_map):
    batch = session.query(BatchImportBatch).filter(BatchImportBatch.batch_no == "BATCH20250115001").first()
    if batch:
        print(f"[SKIP] 导入批次已存在: {batch.batch_no}")
        return batch
    diff_summary = {
        "duplicates": 1,
        "conflicts": 1,
        "overwrites_blocked": 1,
    }
    batch = BatchImportBatch(
        batch_no="BATCH20250115001",
        file_name="release_applications_20250115.xlsx",
        operator_id=users_map["pmassist01"].id,
        total_count=8,
        success_count=6,
        fail_count=2,
        duplicate_count=diff_summary["duplicates"],
        conflict_count=diff_summary["conflicts"],
        overwrite_count=diff_summary["overwrites_blocked"],
        imported_at=datetime.now() - timedelta(days=10),
    )
    session.add(batch)
    session.flush()

    items_data = [
        {"row_no": 1, "apply_no": "A1", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 2, "apply_no": "A2", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 3, "apply_no": "B1", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 4, "apply_no": "B2", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 5, "apply_no": "C1", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 6, "apply_no": "C2", "is_success": True, "conflict_type": None, "fail_reason": None},
        {"row_no": 7, "apply_no": "D1", "is_success": False, "conflict_type": ConflictType.DUPLICATE,
         "fail_reason": "申请单号重复，已被覆盖"},
        {"row_no": 8, "apply_no": "D2", "is_success": False, "conflict_type": ConflictType.CONFLICT,
         "fail_reason": "项目编码冲突，需手动处理"},
    ]
    for item in items_data:
        bi = BatchImportItem(
            batch_id=batch.id,
            row_no=item["row_no"],
            apply_no=item["apply_no"],
            is_success=item["is_success"],
            conflict_type=item["conflict_type"],
            fail_reason=item["fail_reason"],
        )
        session.add(bi)
    session.flush()
    print(f"[OK] 创建导入批次: {batch.batch_no}")
    return batch


def create_attachments(session, application, user, attachment_types):
    atts = []
    for atype in attachment_types:
        if atype == "测试报告":
            fname = f"{application.project_code}_测试报告_V1.0.pdf"
        elif atype == "审批单":
            fname = f"{application.project_code}_发布审批单.pdf"
        elif atype == "上线清单":
            fname = f"{application.project_code}_上线交付清单.xlsx"
        elif atype == "回滚预案":
            fname = f"{application.project_code}_回滚预案_v1.pdf"
        elif atype == "变更说明":
            fname = f"{application.project_code}_变更说明文档.docx"
        else:
            fname = f"{application.project_code}_{atype}.dat"
        fpath = os.path.join("uploads", fname)
        att = Attachment(
            application_id=application.id,
            file_name=fname,
            file_path=fpath,
            file_size=102400 + len(atype) * 100,
            attachment_type=atype,
            uploaded_by=user.id,
            uploaded_at=datetime.now() - timedelta(hours=len(atts) + 1),
        )
        session.add(att)
        atts.append(att)
    session.flush()
    return atts


def add_process_record(session, application, operator, from_status, to_status, remark, hours_ago, fail_reason=None):
    pr = ProcessRecord(
        application_id=application.id,
        operator_id=operator.id,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
        fail_reason=fail_reason,
        operated_at=datetime.now() - timedelta(hours=hours_ago),
    )
    session.add(pr)
    return pr


def add_audit_log(session, application, operator, action, from_status, to_status, hours_ago,
                  fail_reason=None, is_success=True, detail=None, ip_suffix=None):
    ip = f"192.168.1.{100 + (ip_suffix if ip_suffix else operator.id)}"
    al = AuditLog(
        application_id=application.id,
        operator_id=operator.id,
        action=action,
        from_status=from_status,
        to_status=to_status,
        fail_reason=fail_reason,
        is_success=is_success,
        operated_at=datetime.now() - timedelta(hours=hours_ago),
        ip_address=ip,
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark=detail if isinstance(detail, str) else None,
    )
    session.add(al)
    return al


def create_application_A1(session, users_map, import_batch):
    code = "REL-A1-20250115"
    apply_no = "A1-20250115-001"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]
    reviewer = users_map["reviewer01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="A1-用户中心V2.3正常发布-材料齐全",
        contractor="北京软通科技有限公司",
        project_manager="张经理",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="用户中心登录模块、个人信息模块升级优化，修复已知安全漏洞。",
        status=Status.REVIEWING,
        priority=Priority.URGENT,
        version_no="V2.3.0",
        plan_release_time=datetime.now() + timedelta(days=3),
        version_release={
            "change_content": "1. 登录模块升级OAuth2.0认证 2. 个人信息页UI改版 3. 修复XSS安全漏洞",
            "test_report": "测试用例128个，通过128个，覆盖率91.2%",
            "risk_assessment": "低风险，涉及用户信息模块，有灰度发布计划",
        },
        rollback_plan={
            "rollback_steps": "1. 切换流量至旧版本 2. 执行DB回滚脚本 3. 验证核心功能",
            "rollback_owner": dev_lead.full_name,
            "rollback_verify": "登录、修改个人信息、查询订单三个核心流程验证",
        },
        import_version=1,
        current_handler_id=auditor.id,
        required_attachments=["测试报告", "审批单", "上线清单"],
        apply_date=datetime.now() - timedelta(days=5),
        deadline=datetime.now() + timedelta(days=3),
        is_timeout=False,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=5),
        updated_at=datetime.now() - timedelta(hours=2),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "已完成所有内部流程，提交发布审核", 120)
    add_process_record(session, app, reviewer, Status.REVIEWING, Status.REVIEWING,
                       "已完成技术复核，代码评审通过", 48)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.REVIEWING,
                       "材料齐全，正在进行最终审核", 2)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 120)
    add_audit_log(session, app, registrar, "UPLOAD_ATTACHMENT", None, None, 118)
    add_audit_log(session, app, reviewer, "REVIEW_PASS", Status.REVIEWING, Status.REVIEWING, 48)
    add_audit_log(session, app, auditor, "CHECK_ATTACHMENTS", Status.REVIEWING, Status.REVIEWING, 24)
    add_audit_log(session, app, auditor, "ASSIGN_AUDIT", Status.REVIEWING, Status.REVIEWING, 2)

    print(f"[OK] A1 创建: {apply_no} - 状态=reviewing，材料齐全，待auditor办结")
    return app


def create_application_A2(session, users_map, import_batch):
    code = "REL-A2-20250110"
    apply_no = "A2-20250110-002"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="A2-订单系统V2.3.1已完成发布-完整数据",
        contractor="上海华信软件股份有限公司",
        project_manager="李总监",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="订单系统V2.3.1版本发布，已完成全部流程并上线。",
        status=Status.COMPLETED,
        priority=Priority.EXTRA_URGENT,
        version_no="V2.3.1",
        plan_release_time=datetime.now() - timedelta(days=5),
        actual_release_time=datetime.now() - timedelta(days=3, hours=2),
        version_release={
            "change_content": "1. 修复订单超时自动取消问题 2. 优化支付回调稳定性 3. 新增订单导出功能",
            "test_report": "测试用例156个，通过156个，性能压测QPS达5000",
            "risk_assessment": "中风险，订单核心链路，有灰度+回滚预案",
        },
        rollback_plan={
            "rollback_steps": "1. 关闭订单创建入口 2. DB执行rollback_v2.3.1.sql 3. 应用回滚至V2.3.0 4. 冒烟验证 5. 恢复入口",
            "rollback_owner": delivery.full_name,
            "rollback_verify": "下单、支付、取消、查询四个核心场景，各10条用例",
        },
        review_summary={
            "problem_encountered": "上线初期发现订单导出大文件时内存溢出，已临时调整JVM参数",
            "solution": "调整Xmx参数至4G，增加导出分片逻辑",
            "improvement": "后续版本需增加导出限流和异步队列，避免类似问题",
        },
        import_version=3,
        current_handler_id=None,
        required_attachments=["测试报告", "审批单", "上线清单", "回滚预案"],
        apply_date=datetime.now() - timedelta(days=15),
        deadline=datetime.now() - timedelta(days=4),
        is_timeout=False,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=15),
        updated_at=datetime.now() - timedelta(days=3),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单", "回滚预案"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交发布申请，附带所有材料", 360)
    add_process_record(session, app, reviewer, Status.REVIEWING, Status.REVIEWING,
                       "技术复核通过，无风险项", 240)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.COMPLETED,
                       "材料齐全，审批通过，完成发布流程", 72)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 360)
    add_audit_log(session, app, registrar, "UPLOAD_ATTACHMENT", None, None, 358)
    add_audit_log(session, app, reviewer, "REVIEW_PASS", Status.REVIEWING, Status.REVIEWING, 240)
    add_audit_log(session, app, auditor, "APPROVE", Status.REVIEWING, Status.COMPLETED, 72)
    add_audit_log(session, app, auditor, "COMPLETE", Status.COMPLETED, Status.COMPLETED, 72)

    print(f"[OK] A2 创建: {apply_no} - 状态=completed，含完整JSON模块/审计/附件")
    return app


def create_application_B1(session, users_map, import_batch):
    code = "REL-B1-20250118"
    apply_no = "B1-20250118-003"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="B1-营销活动页发布-缺少测试报告",
        contractor="深圳创智互动传媒",
        project_manager="王PM",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="春节营销活动落地页发布，缺少测试报告附件。",
        status=Status.REVIEWING,
        priority=Priority.NORMAL,
        version_no="V1.0.0",
        plan_release_time=datetime.now() + timedelta(days=2),
        import_version=1,
        current_handler_id=auditor.id,
        required_attachments=["测试报告", "审批单", "上线清单"],
        apply_date=datetime.now() - timedelta(days=3),
        deadline=datetime.now() + timedelta(days=1),
        is_timeout=False,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=3),
        updated_at=datetime.now() - timedelta(hours=5),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["审批单", "上线清单"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交发布申请，匆忙中漏传测试报告", 72)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.REVIEWING,
                       "发现缺少测试报告，未通过材料校验", 12)
    add_process_record(session, app, registrar, Status.REVIEWING, Status.REVIEWING,
                       "正在补充测试报告，预计今日内上传", 5)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 72)
    add_audit_log(session, app, registrar, "UPLOAD_ATTACHMENT", None, None, 71)
    add_audit_log(session, app, auditor, "CHECK_ATTACHMENTS", Status.REVIEWING, Status.REVIEWING, 12,
                  fail_reason="必填附件校验失败：缺少【测试报告】", is_success=False)
    add_audit_log(session, app, auditor, "APPROVE_ATTEMPT", Status.REVIEWING, Status.REVIEWING, 11,
                  fail_reason="缺少测试报告，不允许审批通过", is_success=False)
    add_audit_log(session, app, registrar, "NOTIFY", None, None, 5)

    print(f"[OK] B1 创建: {apply_no} - 状态=reviewing，缺测试报告，校验会失败")
    return app


def create_application_B2(session, users_map, import_batch):
    code = "REL-B2-20250116"
    apply_no = "B2-20250116-004"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="B2-风控规则升级-被退回待补正",
        contractor="杭州数梦科技有限公司",
        project_manager="钱经理",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="风控决策引擎规则升级，缺少回滚预案审批单被退回补正。",
        status=Status.PENDING_CORRECTION,
        priority=Priority.URGENT,
        version_no="V1.2.0",
        plan_release_time=datetime.now() + timedelta(days=4),
        import_version=2,
        current_handler_id=registrar.id,
        required_attachments=["测试报告", "审批单", "上线清单", "回滚预案"],
        apply_date=datetime.now() - timedelta(days=7),
        deadline=datetime.now() + timedelta(days=3),
        is_timeout=False,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=7),
        updated_at=datetime.now() - timedelta(hours=20),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交风控规则升级发布", 168)
    add_process_record(session, app, reviewer, Status.REVIEWING, Status.REVIEWING,
                       "技术方案复核通过", 96)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.PENDING_CORRECTION,
                       "退回补正", 20,
                       fail_reason="缺少回滚预案审批单，请补正后重新提交")

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 168)
    add_audit_log(session, app, reviewer, "REVIEW_PASS", Status.REVIEWING, Status.REVIEWING, 96)
    add_audit_log(session, app, auditor, "CHECK_ATTACHMENTS", Status.REVIEWING, Status.REVIEWING, 25,
                  fail_reason="必填附件校验失败：缺少【回滚预案】", is_success=False)
    add_audit_log(session, app, auditor, "REJECT", Status.REVIEWING, Status.PENDING_CORRECTION, 20,
                  fail_reason="缺少回滚预案审批单，请补正后重新提交", is_success=False)
    add_audit_log(session, app, auditor, "NOTIFY_REGISTRAR", None, None, 20)

    print(f"[OK] B2 创建: {apply_no} - 状态=pending_correction，退回原因=缺少回滚预案审批单")
    return app


def create_application_C1(session, users_map, import_batch):
    code = "REL-C1-20250105"
    apply_no = "C1-20250105-005"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="C1-报表平台升级-审核超期3天",
        contractor="广州启明数据服务",
        project_manager="孙经理",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="BI报表平台性能优化升级，截止日期已过去3天，审核超期。",
        status=Status.REVIEWING,
        priority=Priority.NORMAL,
        version_no="V2.0.1",
        plan_release_time=datetime.now() - timedelta(days=2),
        import_version=1,
        current_handler_id=auditor.id,
        required_attachments=["测试报告", "审批单", "上线清单"],
        apply_date=datetime.now() - timedelta(days=15),
        deadline=datetime.now() - timedelta(days=3),
        is_timeout=True,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=15),
        updated_at=datetime.now() - timedelta(days=4),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单", "变更说明"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交报表平台升级申请", 360)
    add_process_record(session, app, reviewer, Status.REVIEWING, Status.REVIEWING,
                       "已复核，等待审核主管审批", 240)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.REVIEWING,
                       "截止日期已超3天，请尽快处理", 72)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 360)
    add_audit_log(session, app, reviewer, "REVIEW_PASS", Status.REVIEWING, Status.REVIEWING, 240)
    add_audit_log(session, app, auditor, "OVERDUE_DETECT", None, None, 96,
                  fail_reason="审核超期超过72小时", is_success=False)
    add_audit_log(session, app, auditor, "OVERDUE_ESCALATE", Status.REVIEWING, Status.REVIEWING, 72)
    add_audit_log(session, app, delivery, "CHECK_STATUS", Status.REVIEWING, Status.REVIEWING, 50)

    print(f"[OK] C1 创建: {apply_no} - 状态=reviewing，deadline=3天前，is_timeout=True")
    return app


def create_application_C2(session, users_map, import_batch):
    code = "REL-C2-20250112"
    apply_no = "C2-20250112-006"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]
    pmassist = users_map["pmassist01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="C2-消息推送系统改造-补正超期",
        contractor="成都云联通信技术",
        project_manager="周PM",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="消息推送系统通道切换改造，补正截止日期为昨天，补正超期。",
        status=Status.PENDING_CORRECTION,
        priority=Priority.URGENT,
        version_no="V3.0.0",
        plan_release_time=datetime.now() - timedelta(days=1),
        import_version=2,
        current_handler_id=registrar.id,
        required_attachments=["测试报告", "审批单", "上线清单", "变更说明"],
        apply_date=datetime.now() - timedelta(days=14),
        deadline=datetime.now() - timedelta(days=1),
        is_timeout=True,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=14),
        updated_at=datetime.now() - timedelta(hours=25),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["审批单", "上线清单"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交消息推送改造申请", 336)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.PENDING_CORRECTION,
                       "退回补正", 48,
                       fail_reason="缺少测试报告和变更说明，请于昨日前补正")
    add_process_record(session, app, auditor, Status.PENDING_CORRECTION, Status.PENDING_CORRECTION,
                       "补正已超期24小时，通知相关人员", 1)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 336)
    add_audit_log(session, app, auditor, "REJECT", Status.REVIEWING, Status.PENDING_CORRECTION, 48,
                  fail_reason="缺少测试报告和变更说明", is_success=False)
    add_audit_log(session, app, auditor, "CORRECTION_OVERDUE", None, None, 25,
                  fail_reason="补正超期25小时", is_success=False)
    add_audit_log(session, app, auditor, "OVERDUE_ESCALATE", Status.PENDING_CORRECTION, Status.PENDING_CORRECTION, 1)
    add_audit_log(session, app, pmassist, "CHECK_TASK", None, None, 1)

    print(f"[OK] C2 创建: {apply_no} - 状态=pending_correction，补正deadline=昨天，is_timeout=True")
    return app


def create_application_D1(session, users_map, import_batch):
    code = "REL-D1-20250114"
    apply_no = "D1-20250114-007"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="D1-会员权益系统-退回补正后重新提交",
        contractor="南京新智源软件",
        project_manager="吴经理",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="会员积分权益计算规则变更，经历过一次退回补正后重新提交，正在审核中。",
        status=Status.REVIEWING,
        priority=Priority.NORMAL,
        version_no="V1.5.2",
        plan_release_time=datetime.now() + timedelta(days=2),
        version_release={
            "change_content": "1. 会员等级积分规则调整 2. 生日双倍积分功能上线",
            "test_report": "功能用例89个，压测1000并发通过",
            "risk_assessment": "低风险，有完善回滚预案",
        },
        rollback_plan={
            "rollback_steps": "1. 配置中心关闭新积分规则 2. 清除已计算的异常积分 3. 验证旧规则正常",
            "rollback_owner": dev_lead.full_name,
            "rollback_verify": "积分计算查询、兑换、等级升级三个场景",
        },
        import_version=2,
        current_handler_id=auditor.id,
        required_attachments=["测试报告", "审批单", "上线清单", "回滚预案", "变更说明"],
        apply_date=datetime.now() - timedelta(days=12),
        deadline=datetime.now() + timedelta(days=1),
        is_timeout=False,
        batch_import_id=import_batch.id,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=12),
        updated_at=datetime.now() - timedelta(hours=8),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单", "回滚预案", "变更说明"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "首次提交会员权益发布申请", 288)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.PENDING_CORRECTION,
                       "退回补正", 144,
                       fail_reason="测试报告缺少性能压测数据，回滚预案步骤不完善")
    add_process_record(session, app, registrar, Status.PENDING_CORRECTION, Status.REVIEWING,
                       "已补充压测数据，完善回滚预案步骤，重新提交", 8)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 288)
    add_audit_log(session, app, auditor, "REJECT", Status.REVIEWING, Status.PENDING_CORRECTION, 144,
                  fail_reason="测试报告缺少性能压测数据，回滚预案步骤不完善", is_success=False)
    add_audit_log(session, app, registrar, "CORRECT", Status.PENDING_CORRECTION, Status.PENDING_CORRECTION, 24)
    add_audit_log(session, app, registrar, "RESUBMIT", Status.PENDING_CORRECTION, Status.REVIEWING, 8)
    add_audit_log(session, app, auditor, "CHECK_ATTACHMENTS", Status.REVIEWING, Status.REVIEWING, 6)

    print(f"[OK] D1 创建: {apply_no} - 状态=reviewing，含 reviewing→pending_correction→reviewing 退回重提记录")
    return app


def create_application_D2(session, users_map, import_batch):
    code = "REL-D2-20250117"
    apply_no = "D2-20250117-008"
    app = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == apply_no).first()
    if app:
        print(f"[SKIP] 申请已存在: {apply_no}")
        return app
    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    dev_lead = users_map["devlead01"]
    delivery = users_map["delivery01"]

    app = ReleaseApplication(
        apply_no=apply_no,
        project_code=code,
        project_name="D2-权限系统重构-演示乐观锁版本冲突",
        contractor="武汉安恒信息安全",
        project_manager="郑经理",
        dev_lead_id=dev_lead.id,
        delivery_mgr_id=delivery.id,
        description="RBAC权限系统重构，数据库中import_version=5用于演示：如果前端拿旧版本version=3提交，将触发版本冲突被拦截。",
        status=Status.REVIEWING,
        priority=Priority.EXTRA_URGENT,
        version_no="V4.0.0",
        plan_release_time=datetime.now() + timedelta(days=5),
        version_release={
            "change_content": "1. RBAC权限模型重构 2. 细粒度权限控制 3. 权限审计日志",
            "test_report": "安全渗透测试通过，功能用例234个全部通过",
            "risk_assessment": "高风险，权限系统核心改造，灰度发布+全链路监控",
        },
        import_version=5,
        current_handler_id=auditor.id,
        required_attachments=["测试报告", "审批单", "上线清单"],
        apply_date=datetime.now() - timedelta(days=8),
        deadline=datetime.now() + timedelta(days=4),
        is_timeout=False,
        batch_import_id=None,
        creator_id=registrar.id,
        created_at=datetime.now() - timedelta(days=8),
        updated_at=datetime.now() - timedelta(minutes=30),
    )
    session.add(app)
    session.flush()

    create_attachments(session, app, registrar, ["测试报告", "审批单", "上线清单"])

    add_process_record(session, app, registrar, None, Status.REVIEWING,
                       "提交权限系统重构发布", 192)
    add_process_record(session, app, reviewer, Status.REVIEWING, Status.REVIEWING,
                       "安全方案复核通过", 96)
    add_process_record(session, app, auditor, Status.REVIEWING, Status.REVIEWING,
                       "正在进行安全合规最终审核，已更新2次版本信息", 1)

    add_audit_log(session, app, registrar, "CREATE_APPLICATION", None, Status.REVIEWING, 192)
    add_audit_log(session, app, reviewer, "REVIEW_PASS", Status.REVIEWING, Status.REVIEWING, 96)
    add_audit_log(session, app, auditor, "UPDATE_APPLICATION", None, None, 48)
    add_audit_log(session, app, auditor, "UPDATE_APPLICATION", None, None, 24)
    add_audit_log(session, app, auditor, "CONCURRENT_UPDATE_SIM", None, None, 1,
                  fail_reason="模拟冲突：DB当前import_version=5，如果提交import_version=3将被拦截", is_success=False)

    print(f"[OK] D2 创建: {apply_no} - 状态=reviewing，import_version=5，用于演示旧版本提交被拦截")
    return app


def create_audit_demo_data(session, users_map):
    print("\n[STEP] 补充 4 类审计链路演示数据...")

    registrar = users_map["registrar01"]
    auditor = users_map["auditor01"]
    reviewer = users_map["reviewer01"]
    pm_assistant = users_map["pmassist01"]
    dev_lead = users_map["devlead01"]
    delivery_mgr = users_map["delivery01"]

    app_A1 = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == "A1-20250115-001").first()
    app_B1 = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == "B1-20250118-003").first()
    app_C1 = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == "C1-20250105-005").first()
    app_D1 = session.query(ReleaseApplication).filter(ReleaseApplication.apply_no == "D1-20250114-007").first()

    base_time = datetime.now()

    # ========== 1. 创建失败（角色越权） ==========
    fail_create_reason = "角色[dev_lead]不允许新建申请，只有发布登记员或PM助理可以新建"
    fail_create_time = base_time - timedelta(days=4, hours=6)

    audit_1 = AuditLog(
        application_id=app_A1.id,
        operator_id=dev_lead.id,
        action="尝试新建申请",
        from_status=None,
        to_status=Status.REVIEWING,
        fail_reason=fail_create_reason,
        is_success=False,
        operated_at=fail_create_time,
        ip_address=f"192.168.1.{100 + dev_lead.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark="越权创建被拦截",
    )
    session.add(audit_1)

    proc_1 = ProcessRecord(
        application_id=app_A1.id,
        from_status=None,
        to_status=Status.REVIEWING,
        operator_id=dev_lead.id,
        remark="越权创建",
        fail_reason=fail_create_reason,
        operated_at=fail_create_time,
    )
    session.add(proc_1)
    print("[OK] 1. 创建失败(角色越权)审计记录已插入 - 针对A1申请")

    # ========== 2. 缺证据（办结被拦截） ==========
    fail_evidence_reason = "缺少必填附件：上线清单、回滚预案（办结前必须齐全）"
    fail_evidence_time = base_time - timedelta(days=2, hours=8)

    audit_2 = AuditLog(
        application_id=app_B1.id,
        operator_id=reviewer.id,
        action="状态变更",
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=fail_evidence_reason,
        is_success=False,
        operated_at=fail_evidence_time,
        ip_address=f"192.168.1.{100 + reviewer.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark="证据不足退回",
    )
    session.add(audit_2)

    proc_2 = ProcessRecord(
        application_id=app_B1.id,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        operator_id=reviewer.id,
        remark="证据不足退回",
        fail_reason=fail_evidence_reason,
        operated_at=fail_evidence_time,
    )
    session.add(proc_2)
    print("[OK] 2. 缺证据(办结被拦截)审计记录已插入 - 针对B1申请")

    # ========== 3. 状态冲突（重复办理 1 分钟内） ==========
    conflict_reason_1 = "检测到近1分钟内有重复操作，请稍后再试"
    conflict_reason_2 = "检测到近1分钟内有重复操作，请稍后再试"
    conflict_time_1 = base_time - timedelta(hours=3, minutes=5, seconds=30)
    conflict_time_2 = conflict_time_1 + timedelta(seconds=10)

    audit_3a = AuditLog(
        application_id=app_C1.id,
        operator_id=auditor.id,
        action="状态变更",
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason="重复操作检测：首次提交已在处理中",
        is_success=False,
        operated_at=conflict_time_1,
        ip_address=f"192.168.1.{100 + auditor.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark="重复办理拦截-第1次",
    )
    session.add(audit_3a)

    proc_3a = ProcessRecord(
        application_id=app_C1.id,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        operator_id=auditor.id,
        remark="重复办理拦截-第1次",
        fail_reason="重复操作检测：首次提交已在处理中",
        operated_at=conflict_time_1,
    )
    session.add(proc_3a)

    audit_3b = AuditLog(
        application_id=app_C1.id,
        operator_id=auditor.id,
        action="状态变更",
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=conflict_reason_2,
        is_success=False,
        operated_at=conflict_time_2,
        ip_address=f"192.168.1.{100 + auditor.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark="重复办理拦截-第2次(间隔10秒)",
    )
    session.add(audit_3b)

    proc_3b = ProcessRecord(
        application_id=app_C1.id,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        operator_id=auditor.id,
        remark="重复办理拦截-第2次(间隔10秒)",
        fail_reason=conflict_reason_2,
        operated_at=conflict_time_2,
    )
    session.add(proc_3b)
    print("[OK] 3. 状态冲突(重复办理)审计记录已插入 - 针对C1申请，2条间隔10秒")

    # ========== 4. 批量处理部分成功 ==========
    batch_process_time = base_time - timedelta(days=1, hours=4)

    batch = BatchProcessBatch(
        action="approve",
        operator_id=reviewer.id,
        total_count=3,
        success_count=1,
        fail_count=2,
        remark="批量尝试办理3条，缺证据+越权",
        processed_at=batch_process_time,
    )
    session.add(batch)
    session.flush()
    batch_id = batch.id

    # 第1条：成功 - A1 材料齐全状态正确
    item_1 = BatchProcessItem(
        batch_id=batch_id,
        application_id=app_A1.id,
        is_success=True,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=None,
    )
    session.add(item_1)

    # 第2条：失败 - B1 缺材料
    batch_fail_2 = "缺少必填附件：上线清单、回滚预案"
    item_2 = BatchProcessItem(
        batch_id=batch_id,
        application_id=app_B1.id,
        is_success=False,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=batch_fail_2,
    )
    session.add(item_2)

    # B1失败的双写 AuditLog + ProcessRecord
    audit_batch_2 = AuditLog(
        application_id=app_B1.id,
        operator_id=reviewer.id,
        action="批量状态变更",
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=batch_fail_2,
        is_success=False,
        operated_at=batch_process_time + timedelta(seconds=1),
        ip_address=f"192.168.1.{100 + reviewer.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark=f"批量处理失败(批次#{batch_id})",
    )
    session.add(audit_batch_2)

    proc_batch_2 = ProcessRecord(
        application_id=app_B1.id,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        operator_id=reviewer.id,
        remark=f"批量处理失败(批次#{batch_id})",
        fail_reason=batch_fail_2,
        operated_at=batch_process_time + timedelta(seconds=1),
        batch_process_id=batch_id,
    )
    session.add(proc_batch_2)

    # 第3条：失败 - D1 越权（当前处理人不是reviewer）
    batch_fail_3 = "当前处理人不是您，您无权操作"
    item_3 = BatchProcessItem(
        batch_id=batch_id,
        application_id=app_D1.id,
        is_success=False,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=batch_fail_3,
    )
    session.add(item_3)

    # D1失败的双写 AuditLog + ProcessRecord
    audit_batch_3 = AuditLog(
        application_id=app_D1.id,
        operator_id=reviewer.id,
        action="批量状态变更",
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        fail_reason=batch_fail_3,
        is_success=False,
        operated_at=batch_process_time + timedelta(seconds=2),
        ip_address=f"192.168.1.{100 + reviewer.id}",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        remark=f"批量处理失败(批次#{batch_id})",
    )
    session.add(audit_batch_3)

    proc_batch_3 = ProcessRecord(
        application_id=app_D1.id,
        from_status=Status.REVIEWING,
        to_status=Status.COMPLETED,
        operator_id=reviewer.id,
        remark=f"批量处理失败(批次#{batch_id})",
        fail_reason=batch_fail_3,
        operated_at=batch_process_time + timedelta(seconds=2),
        batch_process_id=batch_id,
    )
    session.add(proc_batch_3)

    session.flush()
    print(f"[OK] 4. 批量处理部分成功演示数据已插入 - 批次#{batch_id}：3条（1成功2失败），双写AuditLog/ProcessRecord")
    print("\n[DONE] 4 类审计链路演示数据补充完成\n")


def print_stats(session):
    print("\n" + "=" * 60)
    print("  数据库初始化完成 - 各表数据统计")
    print("=" * 60)
    stats = [
        ("users", session.query(User).count()),
        ("batch_import_batches", session.query(BatchImportBatch).count()),
        ("batch_import_items", session.query(BatchImportItem).count()),
        ("batch_process_batches", session.query(BatchProcessBatch).count()),
        ("batch_process_items", session.query(BatchProcessItem).count()),
        ("release_applications", session.query(ReleaseApplication).count()),
        ("process_records", session.query(ProcessRecord).count()),
        ("attachments", session.query(Attachment).count()),
        ("audit_logs", session.query(AuditLog).count()),
    ]
    total = 0
    for name, cnt in stats:
        total += cnt
        print(f"  {name:<25s} : {cnt:>5d} 条")
    print("-" * 60)
    print(f"  {'TOTAL':<25s} : {total:>5d} 条")
    print("=" * 60)

    print("\n  申请场景分布:")
    for app in session.query(ReleaseApplication).order_by(ReleaseApplication.apply_no).all():
        timeout_tag = " [TIMEOUT]" if app.is_timeout else ""
        priority_tag = f" [{app.priority.value.upper()}]" if app.priority else ""
        print(f"    {app.apply_no}  status={app.status.value:<20s} priority={app.priority.value if app.priority else 'N/A':<15s} v={app.import_version}{timeout_tag}{priority_tag}")
    print()


def init_database():
    print("\n" + "#" * 60)
    print("#  发布管理系统 - 数据库初始化脚本")
    print("#" * 60 + "\n")

    db_path = os.path.join(BACKEND_DIR, "app.db")
    if os.path.exists(db_path):
        print(f"[WARN] 检测到旧数据库 app.db，将删除重建")
        os.remove(db_path)

    print("\n[STEP 1/6] 创建所有数据表...")
    Base.metadata.create_all(bind=engine)
    print("[OK] 数据表创建完成")

    print("\n[STEP 2/6] 创建 uploads 目录...")
    create_uploads_dir()

    session = SessionLocal()
    try:
        print("\n[STEP 3/6] 创建 6 个演示用户...")
        users_map = create_users(session)

        print("\n[STEP 4/6] 创建导入批次...")
        import_batch = create_import_batch(session, users_map)

        print("\n[STEP 5/6] 创建 8 条演示发布申请（4类场景）...")
        create_application_A1(session, users_map, import_batch)
        create_application_A2(session, users_map, import_batch)
        create_application_B1(session, users_map, import_batch)
        create_application_B2(session, users_map, import_batch)
        create_application_C1(session, users_map, import_batch)
        create_application_C2(session, users_map, import_batch)
        create_application_D1(session, users_map, import_batch)
        create_application_D2(session, users_map, import_batch)

        print("\n[STEP 6/6] 补充 4 类审计链路演示数据...")
        create_audit_demo_data(session, users_map)

        session.commit()
        print_stats(session)
    except Exception as e:
        session.rollback()
        print(f"[ERROR] 初始化失败: {e}")
        import traceback
        traceback.print_exc()
        raise
    finally:
        session.close()


if __name__ == "__main__":
    init_database()
