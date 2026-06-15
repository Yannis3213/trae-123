import os
import sys
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import engine, Base, SessionLocal
from app.models import User, ClaimCase, Attachment, ProcessRecord, AuditNote, ExceptionReason
from app.utils.helpers import (
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    STATUS_PENDING_SUPPLEMENT, STATUS_UNDER_REVIEW,
    STATUS_COMPLETED, STATUS_RETURNED
)


def init_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()

    try:
        print("正在创建测试用户...")

        users = [
            User(username="registrar1", role=ROLE_REGISTRAR, name="张登记"),
            User(username="registrar2", role=ROLE_REGISTRAR, name="李经理"),
            User(username="auditor1", role=ROLE_AUDITOR, name="王核保"),
            User(username="auditor2", role=ROLE_AUDITOR, name="赵专员"),
            User(username="reviewer1", role=ROLE_REVIEWER, name="孙负责"),
            User(username="reviewer2", role=ROLE_REVIEWER, name="周总"),
        ]
        db.add_all(users)
        db.flush()

        print("正在创建测试案件...")

        now = datetime.utcnow()

        cases = [
            ClaimCase(
                case_no="CL2025060100001",
                title="张三 - 汽车保险理赔",
                customer_name="张三",
                insurance_type="车险",
                claim_amount=15000.00,
                priority="high",
                deadline=now + timedelta(days=7),
                status=STATUS_PENDING_SUPPLEMENT,
                registrar="registrar1",
                current_handler="registrar1",
                version=1,
                report_time=now - timedelta(days=2),
                report_content="车辆追尾事故，需赔付维修费"
            ),
            ClaimCase(
                case_no="CL2025060100002",
                title="李四 - 健康险理赔",
                customer_name="李四",
                insurance_type="健康险",
                claim_amount=8000.00,
                priority="medium",
                deadline=now + timedelta(days=15),
                status=STATUS_UNDER_REVIEW,
                registrar="registrar1",
                auditor="auditor1",
                current_handler=None,
                version=2,
                report_time=now - timedelta(days=5),
                report_content="住院医疗费用理赔申请",
                supplement_notes="已补充住院证明和费用清单"
            ),
            ClaimCase(
                case_no="CL2025060100003",
                title="王五 - 意外险理赔",
                customer_name="王五",
                insurance_type="意外险",
                claim_amount=30000.00,
                priority="high",
                deadline=now + timedelta(days=3),
                status=STATUS_UNDER_REVIEW,
                registrar="registrar2",
                auditor="auditor1",
                current_handler=None,
                version=3,
                report_time=now - timedelta(days=10),
                report_content="意外摔伤导致骨折，申请伤残赔付"
            ),
            ClaimCase(
                case_no="CL2022024004",
                title="赵六 - 家财险理赔",
                customer_name="赵六",
                insurance_type="家财险",
                claim_amount=25000.00,
                priority="medium",
                deadline=now + timedelta(days=10),
                status=STATUS_RETURNED,
                registrar="registrar2",
                auditor="auditor2",
                current_handler="registrar2",
                version=2,
                report_time=now - timedelta(days=7),
                report_content="水管爆裂导致家庭财产损失",
                supplement_notes="需要补充财产损失清单和购买凭证"
            ),
            ClaimCase(
                case_no="CL2022025005",
                title="钱七 - 寿险理赔",
                customer_name="钱七",
                insurance_type="寿险",
                claim_amount=500000.00,
                priority="high",
                deadline=now - timedelta(days=2),
                status=STATUS_COMPLETED,
                registrar="registrar1",
                auditor="auditor1",
                reviewer="reviewer1",
                current_handler=None,
                version=4,
                report_time=now - timedelta(days=30),
                report_content="重大疾病理赔申请",
                supplement_notes="已补充所有诊断证明和医疗记录",
                payout_amount=500000.00,
                payout_time=now - timedelta(days=5)
            ),
            ClaimCase(
                case_no="CL2022026006",
                title="孙八 - 旅游险理赔",
                customer_name="孙八",
                insurance_type="旅游险",
                claim_amount=5000.00,
                priority="low",
                deadline=now + timedelta(days=20),
                status=STATUS_PENDING_SUPPLEMENT,
                registrar="registrar2",
                current_handler="registrar2",
                version=1,
                report_time=now - timedelta(days=1),
                report_content="旅行期间行李丢失理赔"
            ),
        ]
        db.add_all(cases)
        db.flush()

        print("正在创建附件记录...")

        attachments = [
            Attachment(case_id=1, file_name="事故现场照片.jpg", file_type="image/jpeg", file_size=1024000, uploaded_by="registrar1", evidence_type="report"),
            Attachment(case_id=1, file_name="维修报价单.pdf", file_type="application/pdf", file_size=512000, uploaded_by="registrar1", evidence_type="report"),
            Attachment(case_id=2, file_name="住院证明.pdf", file_type="application/pdf", file_size=256000, uploaded_by="registrar1", evidence_type="report"),
            Attachment(case_id=2, file_name="费用清单.xlsx", file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file_size=128000, uploaded_by="registrar1", evidence_type="supplement"),
            Attachment(case_id=3, file_name="伤残鉴定报告.pdf", file_type="application/pdf", file_size=768000, uploaded_by="registrar2", evidence_type="report"),
            Attachment(case_id=4, file_name="现场照片.zip", file_type="application/zip", file_size=2048000, uploaded_by="registrar2", evidence_type="report"),
            Attachment(case_id=5, file_name="诊断证明.pdf", file_type="application/pdf", file_size=384000, uploaded_by="registrar1", evidence_type="report"),
            Attachment(case_id=5, file_name="理赔计算书.pdf", file_type="application/pdf", file_size=192000, uploaded_by="auditor1", evidence_type="payout"),
            Attachment(case_id=6, file_name="航空公司证明.pdf", file_type="application/pdf", file_size=128000, uploaded_by="registrar2", evidence_type="report"),
        ]
        db.add_all(attachments)

        print("正在创建处理记录...")

        records = [
            ProcessRecord(case_id=1, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建汽车保险理赔案件", version=1),
            ProcessRecord(case_id=2, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建健康险理赔案件", version=1),
            ProcessRecord(case_id=2, operator="registrar1", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="补充住院证明和费用清单", version=2),
            ProcessRecord(case_id=3, operator="registrar2", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建意外险理赔案件", version=1),
            ProcessRecord(case_id=3, operator="registrar2", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="补充伤残鉴定报告", version=2),
            ProcessRecord(case_id=3, operator="auditor1", operator_role=ROLE_AUDITOR, action="审核通过", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_UNDER_REVIEW, remark="核保审核通过，提交复核", version=3),
            ProcessRecord(case_id=4, operator="registrar2", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建家财险理赔案件", version=1),
            ProcessRecord(case_id=4, operator="registrar2", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="提交初始材料", version=2),
            ProcessRecord(case_id=4, operator="auditor2", operator_role=ROLE_AUDITOR, action="退回补正", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_RETURNED, remark="材料不齐全，需补充财产损失清单和购买凭证", version=2),
            ProcessRecord(case_id=5, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建寿险理赔案件", version=1),
            ProcessRecord(case_id=5, operator="registrar1", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="补充诊断证明", version=2),
            ProcessRecord(case_id=5, operator="auditor1", operator_role=ROLE_AUDITOR, action="审核通过", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_UNDER_REVIEW, remark="核保审核通过", version=3),
            ProcessRecord(case_id=5, operator="reviewer1", operator_role=ROLE_REVIEWER, action="复核归档", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_COMPLETED, remark="复核通过，案件办结", version=4),
            ProcessRecord(case_id=6, operator="registrar2", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建旅游险理赔案件", version=1),
        ]
        db.add_all(records)

        print("正在创建审计备注...")

        notes = [
            AuditNote(case_id=2, operator="auditor1", note="医疗费用合理，属于保障范围"),
            AuditNote(case_id=3, operator="auditor1", note="伤残等级鉴定为8级，赔付比例30%"),
            AuditNote(case_id=5, operator="reviewer1", note="材料齐全，责任明确，同意赔付"),
        ]
        db.add_all(notes)

        print("正在创建异常原因...")

        exceptions = [
            ExceptionReason(case_id=4, type="missing_evidence", reason="缺少财产损失清单和物品购买凭证", operator="auditor2"),
        ]
        db.add_all(exceptions)

        db.commit()
        print("数据库初始化完成！")
        print("测试账号：")
        print("  理赔登记员: registrar1 / 张登记")
        print("  理赔登记员: registrar2 / 李经理")
        print("  核保专员: auditor1 / 王核保")
        print("  核保专员: auditor2 / 赵专员")
        print("  业务负责人: reviewer1 / 孙负责")
        print("  业务负责人: reviewer2 / 周总")

    except Exception as e:
        db.rollback()
        print(f"初始化失败: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
