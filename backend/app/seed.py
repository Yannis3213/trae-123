import json
from sqlalchemy.orm import Session

from app.database import Base, engine
from app.models import User
from app.auth import hash_password
from app.config import (
    ROLE_REGISTRAR,
    ROLE_AUDIT_SUPERVISOR,
    ROLE_SCHOOL_REVIEWER,
    QUEUE_ADMISSION_CONSULTANT,
    QUEUE_ACADEMIC_DIRECTOR,
    QUEUE_SCHOOL_ADMIN,
)


def init_db():
    Base.metadata.create_all(bind=engine)


def seed_users(db: Session):
    users_data = [
        {
            "username": "registrar",
            "password": "123456",
            "full_name": "张实习（实习派遣登记员）",
            "role": ROLE_REGISTRAR,
            "queue_role": QUEUE_ADMISSION_CONSULTANT,
        },
        {
            "username": "audit",
            "password": "123456",
            "full_name": "李主管（实习派遣审核主管）",
            "role": ROLE_AUDIT_SUPERVISOR,
            "queue_role": QUEUE_ACADEMIC_DIRECTOR,
        },
        {
            "username": "school",
            "password": "123456",
            "full_name": "王校长（职业技能学校复核负责人）",
            "role": ROLE_SCHOOL_REVIEWER,
            "queue_role": QUEUE_SCHOOL_ADMIN,
        },
    ]

    for user_data in users_data:
        existing = db.query(User).filter(User.username == user_data["username"]).first()
        if not existing:
            user = User(
                username=user_data["username"],
                password_hash=hash_password(user_data["password"]),
                full_name=user_data["full_name"],
                role=user_data["role"],
                queue_role=user_data["queue_role"],
                is_active=True,
            )
            db.add(user)
    db.commit()


def seed_sample_dispatches(db: Session):
    from app.models import DispatchOrder, AuditLog, Batch, BatchImportRecord
    from app.config import (
        STATUS_PENDING_SIGN,
        STATUS_ABNORMAL_RETURN,
        STATUS_SIGN_COMPLETED,
        MAIN_STATUS_ENTERPRISE_INTERNSHIP,
        MAIN_STATUS_POSITION_MATCH,
        MAIN_STATUS_RETURN_VISIT,
        MAIN_STATUS_COMPLETED,
        ACTION_CORRECT,
        ACTION_PROCESS,
        ACTION_ARCHIVE,
    )

    count = db.query(DispatchOrder).count()
    if count > 0:
        return

    users = {
        "registrar": db.query(User).filter(User.username == "registrar").first(),
        "audit": db.query(User).filter(User.username == "audit").first(),
        "school": db.query(User).filter(User.username == "school").first(),
    }

    samples = [
        {
            "order_no": "DQ20240001",
            "student_name": "刘同学",
            "student_id": "20220101",
            "school_name": "阳光职业技能学校",
            "major": "计算机应用",
            "enterprise_name": "星辰科技有限公司",
            "position_name": "前端开发实习生",
            "internship_start": "2024-03-01",
            "internship_end": "2024-09-01",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_PENDING_SIGN,
            "main_status": MAIN_STATUS_ENTERPRISE_INTERNSHIP,
            "current_step": ACTION_CORRECT,
            "source": "manual",
            "version": 1,
            "handler_id": users["registrar"].id,
        },
        {
            "order_no": "DQ20240002",
            "student_name": "陈同学",
            "student_id": "20220102",
            "school_name": "阳光职业技能学校",
            "major": "电子商务",
            "enterprise_name": "华贸电商集团",
            "position_name": "运营实习生",
            "internship_start": "2024-03-15",
            "internship_end": "2024-09-15",
            "return_visit_evidence": "回访录音20240601.mp3",
            "return_visit_evaluation": "工作认真，适应力强",
            "status": STATUS_SIGN_COMPLETED,
            "main_status": MAIN_STATUS_COMPLETED,
            "current_step": ACTION_ARCHIVE,
            "source": "manual",
            "version": 3,
            "handler_id": users["school"].id,
        },
        {
            "order_no": "DQ20240003",
            "student_name": "赵同学",
            "student_id": "20220103",
            "school_name": "阳光职业技能学校",
            "major": "数控技术",
            "enterprise_name": "精工机械厂",
            "position_name": "数控操作实习生",
            "internship_start": "2024-02-01",
            "internship_end": "2024-08-01",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_ABNORMAL_RETURN,
            "main_status": MAIN_STATUS_RETURN_VISIT,
            "current_step": ACTION_PROCESS,
            "abnormal_reason": "缺回访评价证据：招生顾问提交的实习派遣单缺少回访评价材料，需补充回访录音和企业评价表",
            "source": "manual",
            "version": 2,
            "handler_id": users["audit"].id,
        },
        {
            "order_no": "DQ20240004",
            "student_name": "孙同学",
            "student_id": "20220104",
            "school_name": "阳光职业技能学校",
            "major": "会计电算化",
            "enterprise_name": "恒信会计师事务所",
            "position_name": "审计助理实习生",
            "internship_start": "2024-04-01",
            "internship_end": "2024-10-01",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_PENDING_SIGN,
            "main_status": MAIN_STATUS_POSITION_MATCH,
            "current_step": ACTION_PROCESS,
            "source": "batch_import",
            "version": 1,
            "handler_id": users["audit"].id,
        },
        {
            "order_no": "DQ20240005",
            "student_name": "周同学",
            "student_id": "20220105",
            "school_name": "阳光职业技能学校",
            "major": "机电一体化",
            "enterprise_name": "合力电气设备公司",
            "position_name": "电气维修实习生",
            "internship_start": "2024-01-15",
            "internship_end": "2024-07-15",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_ABNORMAL_RETURN,
            "main_status": MAIN_STATUS_POSITION_MATCH,
            "current_step": ACTION_CORRECT,
            "abnormal_reason": "岗位与专业不匹配：电气维修岗位与机电一体化专业匹配度不足，需重新匹配岗位",
            "source": "manual",
            "version": 2,
            "handler_id": users["registrar"].id,
        },
        {
            "order_no": "DQ20240006",
            "student_name": "吴同学",
            "student_id": "20220106",
            "school_name": "阳光职业技能学校",
            "major": "学前教育",
            "enterprise_name": "阳光幼儿园",
            "position_name": "幼教实习生",
            "internship_start": "2024-05-01",
            "internship_end": "2024-11-01",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_PENDING_SIGN,
            "main_status": MAIN_STATUS_RETURN_VISIT,
            "current_step": ACTION_ARCHIVE,
            "source": "manual",
            "version": 1,
            "handler_id": users["school"].id,
        },
        {
            "order_no": "DQ20240007",
            "student_name": "郑同学",
            "student_id": "20220107",
            "school_name": "阳光职业技能学校",
            "major": "护理专业",
            "enterprise_name": "仁爱社区医院",
            "position_name": "护士实习生",
            "internship_start": "2024-02-15",
            "internship_end": "2024-08-15",
            "return_visit_evidence": "https://example.com/visit-report-dq7.pdf",
            "return_visit_evaluation": "专业技能扎实，沟通能力良好",
            "status": STATUS_PENDING_SIGN,
            "main_status": MAIN_STATUS_RETURN_VISIT,
            "current_step": ACTION_ARCHIVE,
            "source": "manual",
            "version": 1,
            "handler_id": users["school"].id,
        },
        {
            "order_no": "DQ20240008",
            "student_name": "冯同学",
            "student_id": "20220108",
            "school_name": "阳光职业技能学校",
            "major": "汽车维修",
            "enterprise_name": "快修哥汽车服务中心",
            "position_name": "汽车维修实习生",
            "internship_start": "2024-03-10",
            "internship_end": "2024-09-10",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_ABNORMAL_RETURN,
            "main_status": MAIN_STATUS_RETURN_VISIT,
            "current_step": ACTION_PROCESS,
            "abnormal_reason": "逾期未提交回访评价材料，已超过回访提交期限3天，请尽快补正",
            "source": "manual",
            "version": 2,
            "handler_id": users["audit"].id,
        },
        {
            "order_no": "DQ20240009",
            "student_name": "许同学",
            "student_id": "20220109",
            "school_name": "阳光职业技能学校",
            "major": "物流管理",
            "enterprise_name": "顺丰速运分拨中心",
            "position_name": "仓管实习生",
            "internship_start": "2024-04-15",
            "internship_end": "2024-10-15",
            "return_visit_evidence": "",
            "return_visit_evaluation": "",
            "status": STATUS_PENDING_SIGN,
            "main_status": MAIN_STATUS_POSITION_MATCH,
            "current_step": ACTION_PROCESS,
            "source": "manual",
            "version": 1,
            "handler_id": users["audit"].id,
        },
        {
            "order_no": "DQ20240010",
            "student_name": "蒋同学",
            "student_id": "20220110",
            "school_name": "阳光职业技能学校",
            "major": "市场营销",
            "enterprise_name": "优品超市连锁",
            "position_name": "销售实习生",
            "internship_start": "2024-05-15",
            "internship_end": "2024-11-15",
            "return_visit_evidence": "微信聊天记录截图_20240610.png, 企业评价表_20240610.pdf",
            "return_visit_evaluation": "销售业绩突出，团队协作能力强",
            "status": STATUS_SIGN_COMPLETED,
            "main_status": MAIN_STATUS_COMPLETED,
            "current_step": ACTION_ARCHIVE,
            "source": "manual",
            "version": 4,
            "handler_id": users["school"].id,
        },
    ]

    for s in samples:
        dispatch = DispatchOrder(**s)
        db.add(dispatch)
    db.commit()

    batch_samples = [
        {
            "batch_no": "BATCH-2024-001",
            "batch_name": "2024年春季实习派遣第一批（招生顾问提交）",
            "source": "manual_import",
            "total_count": 8,
            "success_count": 3,
            "failed_count": 3,
            "duplicate_count": 2,
            "created_by": users["registrar"].id,
            "remark": "招生顾问批量导入，包含2条重复单号、3条失败样例（缺材料/逾期/退回/并发冲突）",
        },
    ]
    for b in batch_samples:
        db.add(Batch(**b))
    db.commit()

    dispatches = db.query(DispatchOrder).all()
    batch = db.query(Batch).first()

    for d in dispatches:
        handler_role_map = {
            ACTION_CORRECT: "实习派遣登记员",
            ACTION_PROCESS: "实习派遣审核主管",
            ACTION_ARCHIVE: "职业技能学校复核负责人",
        }
        handler_role = handler_role_map.get(d.current_step, "未知角色")

        audit = AuditLog(
            dispatch_id=d.id,
            user_id=d.handler_id,
            action="create",
            action_label="创建实习派遣单",
            previous_status=None,
            new_status=d.status,
            previous_main_status=None,
            new_main_status=d.main_status,
            remark=f"系统初始化示例数据，当前环节：{d.current_step}，处理角色：{handler_role}",
            version=1,
        )
        db.add(audit)

        if d.version > 1:
            for v in range(2, d.version + 1):
                audit = AuditLog(
                    dispatch_id=d.id,
                    user_id=d.handler_id,
                    action="update",
                    action_label="更新实习派遣单",
                    previous_status=d.status,
                    new_status=d.status,
                    previous_main_status=d.main_status,
                    new_main_status=d.main_status,
                    remark=f"版本升级 v{v-1} → v{v}，{handler_role}操作",
                    version=v,
                )
                db.add(audit)

    if batch:
        batch_records = [
            BatchImportRecord(
                batch_id=batch.id,
                row_index=1,
                raw_data=json.dumps({
                    "order_no": "DQ20240001",
                    "student_name": "刘同学",
                    "student_id": "20220101",
                    "enterprise_name": "星辰科技有限公司",
                    "position_name": "前端开发实习生",
                    "_note": "重复回填测试样例-完全一致",
                }, ensure_ascii=False),
                status="duplicate",
                error_message="重复回填拦截：派遣单号 DQ20240001 已存在，数据完全一致，跳过导入",
                order_no="DQ20240001",
            ),
            BatchImportRecord(
                batch_id=batch.id,
                row_index=2,
                raw_data=json.dumps({
                    "order_no": "DQ20240001",
                    "student_name": "刘同学",
                    "student_id": "20220101",
                    "enterprise_name": "原企业名称(已变更)",
                    "position_name": "前端开发实习生",
                    "_note": "重复回填差异样例",
                }, ensure_ascii=False),
                status="duplicate",
                error_message="重复回填拦截：派遣单号 DQ20240001 已存在，差异：企业名称: '星辰科技有限公司' → '原企业名称(已变更)'",
                order_no="DQ20240001",
            ),
            BatchImportRecord(
                batch_id=batch.id,
                row_index=3,
                raw_data=json.dumps({
                    "order_no": "DQ-ERR-001",
                    "student_name": "",
                    "student_id": "",
                    "school_name": "阳光职业技能学校",
                    "major": "",
                    "enterprise_name": "缺材料测试企业",
                    "position_name": "测试岗位",
                    "_note": "缺材料失败样例",
                }, ensure_ascii=False),
                status="failed",
                error_message="缺材料：学生姓名不能为空；学号不能为空；专业不能为空",
                order_no="DQ-ERR-001",
            ),
            BatchImportRecord(
                batch_id=batch.id,
                row_index=4,
                raw_data=json.dumps({
                    "order_no": "DQ-ERR-002",
                    "student_name": "逾期测试同学",
                    "student_id": "20229999",
                    "school_name": "阳光职业技能学校",
                    "major": "会计电算化",
                    "enterprise_name": "恒信会计师事务所",
                    "position_name": "审计助理",
                    "internship_start": "2023-01-01",
                    "internship_end": "2023-06-30",
                    "_note": "逾期失败样例",
                }, ensure_ascii=False),
                status="failed",
                error_message="逾期：实习结束时间 2023-06-30 已超过当前日期，实习派遣单已过期，无法导入",
                order_no="DQ-ERR-002",
            ),
            BatchImportRecord(
                batch_id=batch.id,
                row_index=5,
                raw_data=json.dumps({
                    "order_no": "DQ-ERR-003",
                    "student_name": "退回测试同学",
                    "student_id": "20229998",
                    "school_name": "阳光职业技能学校",
                    "major": "机电一体化",
                    "enterprise_name": "合力电气设备公司",
                    "position_name": "电气维修实习生",
                    "_note": "退回失败样例",
                }, ensure_ascii=False),
                status="failed",
                error_message="退回：该岗位与专业不匹配，已被审核主管退回，需重新匹配岗位后再提交",
                order_no="DQ-ERR-003",
            ),
        ]
        for r in batch_records:
            db.add(r)

        try:
            conflict_record = BatchImportRecord(
                batch_id=batch.id,
                row_index=6,
                raw_data=json.dumps({
                    "order_no": "DQ20240004",
                    "student_name": "孙同学",
                    "student_id": "20220104",
                    "school_name": "阳光职业技能学校",
                    "major": "会计电算化",
                    "enterprise_name": "恒信会计师事务所",
                    "position_name": "审计助理实习生",
                    "_note": "并发冲突样例",
                    "_expected_version": 0,
                }, ensure_ascii=False),
                status="failed",
                error_message="并发冲突：派遣单 DQ20240004 已被其他用户更新，当前版本 v1，您操作的是 v0，请刷新后重试",
                order_no="DQ20240004",
            )
            db.add(conflict_record)
        except Exception:
            pass

    db.commit()
