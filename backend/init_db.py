import os
import sys
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

sys.path.insert(0, os.path.dirname(__file__))

from app.database import Base, engine, SessionLocal
from app.models import User, ClaimCase, Attachment, ProcessRecord, AuditNote, ExceptionReason, BatchOperation
from app.utils.helpers import (
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    STATUS_PENDING_SUPPLEMENT, STATUS_UNDER_REVIEW,
    STATUS_COMPLETED, STATUS_RETURNED,
    EVIDENCE_REPORT, EVIDENCE_SUPPLEMENT, EVIDENCE_PAYOUT
)


def init_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        users = [
            User(id=1, username="registrar1", role=ROLE_REGISTRAR, name="张登记"),
            User(id=2, username="registrar2", role=ROLE_REGISTRAR, name="李登记"),
            User(id=3, username="auditor1", role=ROLE_AUDITOR, name="王核保"),
            User(id=4, username="auditor2", role=ROLE_AUDITOR, name="赵核保"),
            User(id=5, username="reviewer1", role=ROLE_REVIEWER, name="孙负责"),
            User(id=6, username="reviewer2", role=ROLE_REVIEWER, name="周负责"),
        ]
        db.add_all(users)
        db.flush()

        now = datetime.utcnow()
        yesterday = now - timedelta(days=1)
        three_days_later = now + timedelta(days=3)
        five_days_later = now + timedelta(days=5)
        tomorrow = now + timedelta(days=1)
        two_days_ago = now - timedelta(days=2)

        cases = [
            ClaimCase(
                id=1, case_no="CL20250601000001", title="张先生交通事故理赔",
                customer_name="张三", insurance_type="车险", claim_amount=15000.00, priority="high",
                deadline=three_days_later, status=STATUS_PENDING_SUPPLEMENT, registrar="registrar1", auditor=None, reviewer=None,
                version=1, report_time=two_days_ago, report_content="张先生驾驶车辆发生追尾事故，车辆前部受损，已报交警处理。",
                supplement_notes=None, payout_amount=None, payout_time=None,
                created_at=two_days_ago, updated_at=two_days_ago
            ),
            ClaimCase(
                id=2, case_no="CL20250601000002", title="李女士住院医疗险理赔",
                customer_name="李四", insurance_type="医疗险", claim_amount=8500.00, priority="medium",
                deadline=five_days_later, status=STATUS_UNDER_REVIEW, registrar="registrar1", auditor=None, reviewer=None,
                version=2, report_time=two_days_ago, report_content="李女士因急性阑尾炎住院手术，申请医疗费用报销。",
                supplement_notes="已补齐住院费用清单、诊断证明等材料", payout_amount=None, payout_time=None,
                created_at=two_days_ago, updated_at=yesterday
            ),
            ClaimCase(
                id=3, case_no="CL20250601000003", title="王小姐家财险理赔",
                customer_name="王五", insurance_type="家财险", claim_amount=22000.00, priority="medium",
                deadline=tomorrow, status=STATUS_RETURNED, registrar="registrar2", auditor="auditor1", reviewer=None,
                version=2, report_time=two_days_ago, report_content="王小姐家因水管爆裂导致地板、家具受损。",
                supplement_notes=None, payout_amount=None, payout_time=None,
                created_at=two_days_ago, updated_at=yesterday
            ),
            ClaimCase(
                id=4, case_no="CL20250601000004", title="赵先生重疾险理赔",
                customer_name="赵六", insurance_type="重疾险", claim_amount=300000.00, priority="high",
                deadline=two_days_ago, status=STATUS_UNDER_REVIEW, registrar="registrar2", auditor="auditor1", reviewer=None,
                version=2, report_time=two_days_ago, report_content="赵先生被确诊为急性心肌梗塞，符合重疾险赔付条件。",
                supplement_notes="已提交诊断证明、住院病历、检查报告、病理报告等。", payout_amount=300000.00, payout_time=None,
                created_at=two_days_ago, updated_at=yesterday
            ),
            ClaimCase(
                id=5, case_no="CL20250601000005", title="陈女士意外险理赔",
                customer_name="陈七", insurance_type="意外险", claim_amount=5000.00, priority="low",
                deadline=five_days_later, status=STATUS_COMPLETED, registrar="registrar1", auditor="auditor1", reviewer="reviewer1",
                version=3, report_time=two_days_ago, report_content="陈女士下楼时不慎摔倒致脚踝扭伤。",
                supplement_notes="已提交医疗发票、病历", payout_amount=4800.00, payout_time=now,
                created_at=two_days_ago, updated_at=yesterday
            ),
            ClaimCase(
                id=6, case_no="CL20250601000006", title="刘先生重疾险理赔",
                customer_name="刘八", insurance_type="重疾险", claim_amount=200000.00, priority="high",
                deadline=yesterday, status=STATUS_UNDER_REVIEW, registrar="registrar1", auditor="auditor1", reviewer=None,
                version=2, report_time=two_days_ago, report_content="刘先生被确诊为恶性肿瘤。",
                supplement_notes="已提交完整材料", payout_amount=200000.00, payout_time=None,
                created_at=two_days_ago, updated_at=yesterday
            ),
        ]
        db.add_all(cases)
        db.flush()

        attachments = [
            Attachment(id=1, case_id=1, file_name="交通事故认定书.pdf", file_type="application/pdf", file_size=204800, uploaded_by="registrar1", evidence_type=EVIDENCE_REPORT),
            Attachment(id=2, case_id=1, file_name="车辆损失照片.zip", file_type="application/zip", file_size=512000, uploaded_by="registrar1", evidence_type=EVIDENCE_REPORT),
            Attachment(id=3, case_id=2, file_name="住院病历.pdf", file_type="application/pdf", file_size=307200, uploaded_by="registrar1", evidence_type=EVIDENCE_REPORT),
            Attachment(id=4, case_id=2, file_name="医疗费用清单.xlsx", file_type="application/vnd.ms-excel", file_size=51200, uploaded_by="registrar1", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=5, case_id=2, file_name="诊断证明书.pdf", file_type="application/pdf", file_size=102400, uploaded_by="registrar1", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=6, case_id=3, file_name="财产损失清单.pdf", file_type="application/pdf", file_size=102400, uploaded_by="registrar2", evidence_type=EVIDENCE_REPORT),
            Attachment(id=7, case_id=3, file_name="现场照片.jpg", file_type="image/jpeg", file_size=1024000, uploaded_by="registrar2", evidence_type=EVIDENCE_REPORT),
            Attachment(id=8, case_id=4, file_name="诊断证明书.pdf", file_type="application/pdf", file_size=153600, uploaded_by="registrar2", evidence_type=EVIDENCE_REPORT),
            Attachment(id=9, case_id=4, file_name="住院病历.pdf", file_type="application/pdf", file_size=409600, uploaded_by="registrar2", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=10, case_id=4, file_name="病理报告.pdf", file_type="application/pdf", file_size=204800, uploaded_by="registrar2", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=11, case_id=4, file_name="赔付计算书.pdf", file_type="application/pdf", file_size=102400, uploaded_by="auditor1", evidence_type=EVIDENCE_PAYOUT),
            Attachment(id=12, case_id=5, file_name="门诊病历.pdf", file_type="application/pdf", file_size=153600, uploaded_by="registrar1", evidence_type=EVIDENCE_REPORT),
            Attachment(id=13, case_id=5, file_name="医疗发票.pdf", file_type="application/pdf", file_size=51200, uploaded_by="registrar1", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=14, case_id=5, file_name="赔付计算书.pdf", file_type="application/pdf", file_size=102400, uploaded_by="auditor1", evidence_type=EVIDENCE_PAYOUT),
            Attachment(id=15, case_id=5, file_name="银行转账凭证.pdf", file_type="application/pdf", file_size=51200, uploaded_by="auditor1", evidence_type=EVIDENCE_PAYOUT),
            Attachment(id=16, case_id=6, file_name="诊断证明书.pdf", file_type="application/pdf", file_size=153600, uploaded_by="registrar1", evidence_type=EVIDENCE_REPORT),
            Attachment(id=17, case_id=6, file_name="病历资料.zip", file_type="application/zip", file_size=800000, uploaded_by="registrar1", evidence_type=EVIDENCE_SUPPLEMENT),
            Attachment(id=18, case_id=6, file_name="赔付计算书.pdf", file_type="application/pdf", file_size=102400, uploaded_by="auditor1", evidence_type=EVIDENCE_PAYOUT),
        ]
        db.add_all(attachments)
        db.flush()

        batch_operations = [
            BatchOperation(
                id=1, batch_no="BAT-APV-20250601120001", action="approve",
                operator="auditor1", operator_role=ROLE_AUDITOR,
                total_count=3, success_count=2, failed_count=1,
                remark="月底集中处理第一批核保",
                file_summary="本次批量上传 2 份赔付材料：赔付计算书.pdf、银行转账凭证.pdf",
                created_at=two_days_ago
            ),
            BatchOperation(
                id=2, batch_no="BAT-ARC-20250602140001", action="archive",
                operator="reviewer1", operator_role=ROLE_REVIEWER,
                total_count=2, success_count=1, failed_count=1,
                remark="月底集中复核归档",
                file_summary="",
                created_at=yesterday
            ),
        ]
        db.add_all(batch_operations)
        db.flush()

        attachments[10].batch_id = 1
        attachments[13].batch_id = 2
        attachments[14].batch_id = 2
        attachments[17].batch_id = 1
        db.flush()

        process_records = [
            ProcessRecord(id=1, case_id=1, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="创建张先生交通事故理赔案件", version=1),
            ProcessRecord(id=2, case_id=2, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="李女士医疗险理赔案件", version=1),
            ProcessRecord(id=3, case_id=2, operator="registrar1", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="已补齐住院费用清单、诊断证明等材料", version=2),
            ProcessRecord(id=4, case_id=3, operator="registrar2", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="王小姐家财险理赔案件", version=1),
            ProcessRecord(id=5, case_id=3, operator="registrar2", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="已提交财产损失清单和照片", version=2),
            ProcessRecord(id=6, case_id=3, operator="auditor1", operator_role=ROLE_AUDITOR, action="退回补正", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_RETURNED, remark="[BAT-RTR-20250531100001] 缺少维修发票和物业证明，需补正", version=2),
            ProcessRecord(id=7, case_id=4, operator="registrar2", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="赵先生重疾险理赔案件", version=1),
            ProcessRecord(id=8, case_id=4, operator="registrar2", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="已提交完整诊断材料", version=2),
            ProcessRecord(id=9, case_id=4, operator="auditor1", operator_role=ROLE_AUDITOR, action="批量审核通过", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_UNDER_REVIEW, remark="[BAT-APV-20250601120001] 月底集中处理第一批核保，赔付金额300000", version=2, batch_id=1),
            ProcessRecord(id=10, case_id=5, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="陈女士意外险理赔", version=1),
            ProcessRecord(id=11, case_id=5, operator="registrar1", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="已提交医疗发票和病历", version=2),
            ProcessRecord(id=12, case_id=5, operator="auditor1", operator_role=ROLE_AUDITOR, action="审核通过", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_UNDER_REVIEW, remark="材料齐全", version=2),
            ProcessRecord(id=13, case_id=5, operator="reviewer1", operator_role=ROLE_REVIEWER, action="批量复核归档", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_COMPLETED, remark="[BAT-ARC-20250602140001] 月底集中复核归档", version=3, batch_id=2),
            ProcessRecord(id=14, case_id=6, operator="registrar1", operator_role=ROLE_REGISTRAR, action="创建案件", from_status=None, to_status=STATUS_PENDING_SUPPLEMENT, remark="刘先生重疾险理赔案件", version=1),
            ProcessRecord(id=15, case_id=6, operator="registrar1", operator_role=ROLE_REGISTRAR, action="提交补正", from_status=STATUS_PENDING_SUPPLEMENT, to_status=STATUS_UNDER_REVIEW, remark="已提交材料", version=2),
            ProcessRecord(id=16, case_id=6, operator="auditor1", operator_role=ROLE_AUDITOR, action="批量审核通过", from_status=STATUS_UNDER_REVIEW, to_status=STATUS_UNDER_REVIEW, remark="[BAT-APV-20250601120001] 月底集中处理第一批核保，赔付金额200000", version=2, batch_id=1),
        ]
        db.add_all(process_records)
        db.flush()

        audit_notes = [
            AuditNote(id=1, case_id=3, operator="auditor1", note="该案件为常见理赔材料审核中，注意核对金额"),
            AuditNote(id=2, case_id=4, operator="reviewer1", note="金额较大，需重点复核"),
        ]
        db.add_all(audit_notes)
        db.flush()

        exception_reasons = [
            ExceptionReason(id=1, case_id=3, type="missing_evidence", reason="缺少维修发票和物业证明，需补正", operator="auditor1"),
            ExceptionReason(id=2, case_id=6, type="timeout", reason="案件已逾期，需尽快处理", operator="auditor1"),
        ]
        db.add_all(exception_reasons)

        db.commit()
        print("数据库初始化完成！")
        print("测试账号：")
        print("  理赔登记员: registrar1/registrar2")
        print("  核保专员: auditor1/auditor2")
        print("  业务负责人: reviewer1/reviewer2")

    except Exception as e:
        db.rollback()
        print(f"初始化失败：{e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
