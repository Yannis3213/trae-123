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
    from app.models import DispatchOrder, AuditLog

    count = db.query(DispatchOrder).count()
    if count > 0:
        return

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
            "status": "pending_sign",
            "main_status": "enterprise_internship",
            "current_step": "correct",
            "source": "manual",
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
            "status": "sign_completed",
            "main_status": "completed",
            "current_step": "archive",
            "source": "manual",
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
            "status": "abnormal_return",
            "main_status": "return_visit",
            "current_step": "process",
            "abnormal_reason": "缺回访评价证据：招生顾问提交的实习派遣单缺少回访评价材料，需补充回访录音和企业评价表",
            "source": "manual",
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
            "status": "pending_sign",
            "main_status": "position_match",
            "current_step": "process",
            "source": "batch_import",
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
            "status": "abnormal_return",
            "main_status": "position_match",
            "current_step": "correct",
            "abnormal_reason": "岗位与专业不匹配：电气维修岗位与机电一体化专业匹配度不足，需重新匹配岗位",
            "source": "manual",
        },
    ]

    for s in samples:
        dispatch = DispatchOrder(**s)
        db.add(dispatch)
    db.commit()

    dispatches = db.query(DispatchOrder).all()
    registrar = db.query(User).filter(User.username == "registrar").first()
    for d in dispatches:
        audit = AuditLog(
            dispatch_id=d.id,
            user_id=registrar.id if registrar else None,
            action="create",
            action_label="创建实习派遣单",
            previous_status=None,
            new_status=d.status,
            previous_main_status=None,
            new_main_status=d.main_status,
            remark="系统初始化示例数据",
            version=1,
        )
        db.add(audit)
    db.commit()
