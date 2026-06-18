from app.database import Base, engine, SessionLocal
from app.models import User, ProgressReport, Attachment, AuditLog, Correction
from app.auth import hash_password
from datetime import datetime, timedelta
import uuid


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        if db.query(User).count() > 0:
            print("Database already seeded.")
            return

        print("Seeding database...")

        users = [
            {
                "username": "registrar",
                "password": "123456",
                "full_name": "张登记",
                "role": "progress_registrar",
                "department": "工程部"
            },
            {
                "username": "supervisor",
                "password": "123456",
                "full_name": "李审核",
                "role": "review_supervisor",
                "department": "质量部"
            },
            {
                "username": "chief",
                "password": "123456",
                "full_name": "王复核",
                "role": "review_chief",
                "department": "监理部"
            },
            {
                "username": "representative",
                "password": "123456",
                "full_name": "赵总监",
                "role": "chief_representative",
                "department": "总监理办公室"
            }
        ]

        created_users = {}
        for u in users:
            user = User(
                username=u["username"],
                password_hash=hash_password(u["password"]),
                full_name=u["full_name"],
                role=u["role"],
                department=u["department"]
            )
            db.add(user)
            db.flush()
            created_users[u["role"]] = user

        db.flush()

        sample_reports = [
            {
                "report_no": "PR-202412-0001",
                "project_name": "城东新区市政道路工程",
                "report_period": "2024年12月",
                "construction_unit": "城东建设集团有限公司",
                "supervision_unit": "安信监理咨询有限公司",
                "total_progress": "完成总工程量的65%",
                "quality_status": "质量合格，一次验收通过率98%",
                "safety_status": "无安全事故，安全文明施工达标",
                "investment_status": "本月完成投资1200万，累计完成7800万",
                "content": "本月主要完成了道路基层施工、排水管道铺设等工作。下月计划进行路面沥青铺设和人行道施工。",
                "status": "pending_review",
                "business_line": "verification",
                "is_overdue": False,
                "created_by": created_users["progress_registrar"].id,
                "submitted_at": datetime.utcnow() - timedelta(days=2),
                "anomaly_reason": None
            },
            {
                "report_no": "PR-202412-0002",
                "project_name": "高新区标准厂房建设项目",
                "report_period": "2024年12月",
                "construction_unit": "华建建筑工程有限公司",
                "supervision_unit": "安信监理咨询有限公司",
                "total_progress": "完成总工程量的45%",
                "quality_status": "主体结构质量合格",
                "safety_status": "存在2项安全隐患，已要求整改",
                "investment_status": "本月完成投资800万，累计完成4500万",
                "content": "本月完成1#厂房主体封顶，2#厂房三层梁板浇筑。因材料供应延迟，进度滞后约5天。",
                "status": "reviewed",
                "business_line": "archiving",
                "is_overdue": False,
                "created_by": created_users["progress_registrar"].id,
                "submitted_at": datetime.utcnow() - timedelta(days=5),
                "reviewed_at": datetime.utcnow() - timedelta(days=3),
                "reviewed_by": created_users["review_supervisor"].id,
                "review_comment": "审核通过，请按计划推进后续工作",
                "anomaly_reason": "材料供应延迟"
            },
            {
                "report_no": "PR-202412-0003",
                "project_name": "市民公园景观提升工程",
                "report_period": "2024年12月",
                "construction_unit": "绿景园林工程有限公司",
                "supervision_unit": "安信监理咨询有限公司",
                "total_progress": "完成总工程量的80%",
                "quality_status": "绿化种植质量优良",
                "safety_status": "无安全事故",
                "investment_status": "本月完成投资500万，累计完成3200万",
                "content": "本月完成绿化种植、园路铺装等工作。整体进度符合预期。",
                "status": "archived",
                "business_line": "archiving",
                "is_overdue": False,
                "created_by": created_users["progress_registrar"].id,
                "submitted_at": datetime.utcnow() - timedelta(days=10),
                "reviewed_at": datetime.utcnow() - timedelta(days=8),
                "reviewed_by": created_users["review_supervisor"].id,
                "review_comment": "审核通过",
                "archived_at": datetime.utcnow() - timedelta(days=5),
                "archived_by": created_users["review_chief"].id,
                "archive_comment": "符合归档要求",
                "anomaly_reason": None
            },
            {
                "report_no": "PR-202411-0099",
                "project_name": "旧城区管网改造工程",
                "report_period": "2024年11月",
                "construction_unit": "市政管道工程有限公司",
                "supervision_unit": "安信监理咨询有限公司",
                "total_progress": "完成总工程量的30%",
                "quality_status": "部分管段接口处理需整改",
                "safety_status": "存在深基坑作业安全隐患",
                "investment_status": "本月完成投资300万，累计完成1500万",
                "content": "因施工区域地下管线复杂，施工难度大，进度滞后。已要求施工单位调整方案。",
                "status": "correction_required",
                "business_line": "registration",
                "is_overdue": True,
                "overdue_reason": "施工难度超预期，进度滞后",
                "created_by": created_users["progress_registrar"].id,
                "submitted_at": datetime.utcnow() - timedelta(days=20),
                "anomaly_reason": "地下管线复杂，施工难度大"
            }
        ]

        created_reports = {}
        for r in sample_reports:
            report = ProgressReport(
                report_no=r["report_no"],
                project_name=r["project_name"],
                report_period=r["report_period"],
                construction_unit=r["construction_unit"],
                supervision_unit=r["supervision_unit"],
                total_progress=r["total_progress"],
                quality_status=r["quality_status"],
                safety_status=r["safety_status"],
                investment_status=r["investment_status"],
                content=r["content"],
                status=r["status"],
                business_line=r["business_line"],
                is_overdue=r["is_overdue"],
                overdue_reason=r.get("overdue_reason"),
                anomaly_reason=r.get("anomaly_reason"),
                created_by=r["created_by"],
                submitted_at=r.get("submitted_at"),
                reviewed_at=r.get("reviewed_at"),
                reviewed_by=r.get("reviewed_by"),
                review_comment=r.get("review_comment"),
                archived_at=r.get("archived_at"),
                archived_by=r.get("archived_by"),
                archive_comment=r.get("archive_comment"),
                created_at=r.get("submitted_at") or datetime.utcnow(),
                updated_at=datetime.utcnow()
            )
            db.add(report)
            db.flush()
            created_reports[r["report_no"]] = report

        db.flush()

        attachments = [
            {
                "report": created_reports["PR-202412-0001"],
                "file_name": "施工进度横道图.png",
                "file_path": "/tmp/attachments/sample/gantt.png",
                "file_type": "image/png",
                "file_size": 1024000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=3)
            },
            {
                "report": created_reports["PR-202412-0001"],
                "file_name": "质量检验批记录表.xlsx",
                "file_path": "/tmp/attachments/sample/quality.xlsx",
                "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "file_size": 256000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=3)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "file_name": "材料进场验收单.pdf",
                "file_path": "/tmp/attachments/sample/material.pdf",
                "file_type": "application/pdf",
                "file_size": 512000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=7)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "file_name": "安全隐患整改通知书.docx",
                "file_path": "/tmp/attachments/sample/safety.docx",
                "file_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "file_size": 128000,
                "uploaded_by": created_users["review_supervisor"].id,
                "stage": "verification",
                "created_at": datetime.utcnow() - timedelta(days=4)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "file_name": "绿化种植验收记录.pdf",
                "file_path": "/tmp/attachments/sample/planting.pdf",
                "file_type": "application/pdf",
                "file_size": 768000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=12)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "file_name": "工程变更签证单.xlsx",
                "file_path": "/tmp/attachments/sample/change.xlsx",
                "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "file_size": 89000,
                "uploaded_by": created_users["review_supervisor"].id,
                "stage": "verification",
                "created_at": datetime.utcnow() - timedelta(days=9)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "file_name": "归档审批表.pdf",
                "file_path": "/tmp/attachments/sample/archive.pdf",
                "file_type": "application/pdf",
                "file_size": 345000,
                "uploaded_by": created_users["review_chief"].id,
                "stage": "archiving",
                "created_at": datetime.utcnow() - timedelta(days=5)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "file_name": "地下管线探测报告.pdf",
                "file_path": "/tmp/attachments/sample/pipeline.pdf",
                "file_type": "application/pdf",
                "file_size": 1200000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=22)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "file_name": "深基坑支护方案.pdf",
                "file_path": "/tmp/attachments/sample/foundation.pdf",
                "file_type": "application/pdf",
                "file_size": 2100000,
                "uploaded_by": created_users["progress_registrar"].id,
                "stage": "registration",
                "created_at": datetime.utcnow() - timedelta(days=21)
            }
        ]

        created_attachments = {}
        for idx, a in enumerate(attachments):
            attachment = Attachment(
                report_id=a["report"].id,
                file_name=a["file_name"],
                file_path=a["file_path"],
                file_type=a["file_type"],
                file_size=a["file_size"],
                uploaded_by=a["uploaded_by"],
                stage=a["stage"],
                created_at=a["created_at"]
            )
            db.add(attachment)
            db.flush()
            created_attachments[f"attach_{idx}"] = attachment

        db.flush()

        audit_logs = [
            {
                "report": created_reports["PR-202412-0001"],
                "user": created_users["progress_registrar"],
                "action": "create_report",
                "new_status": "draft",
                "remark": "创建进度报告：城东新区市政道路工程",
                "created_at": datetime.utcnow() - timedelta(days=4)
            },
            {
                "report": created_reports["PR-202412-0001"],
                "user": created_users["progress_registrar"],
                "action": "upload_attachment",
                "old_status": "draft",
                "new_status": "draft",
                "remark": "上传附件：施工进度横道图.png、质量检验批记录表.xlsx",
                "created_at": datetime.utcnow() - timedelta(days=3, hours=12)
            },
            {
                "report": created_reports["PR-202412-0001"],
                "user": created_users["progress_registrar"],
                "action": "submit_report",
                "old_status": "draft",
                "new_status": "pending_review",
                "remark": "提交审核，附进度横道图及质量检验记录",
                "created_at": datetime.utcnow() - timedelta(days=2)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "user": created_users["progress_registrar"],
                "action": "create_report",
                "new_status": "draft",
                "remark": "创建进度报告：高新区标准厂房建设项目",
                "created_at": datetime.utcnow() - timedelta(days=8)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "user": created_users["progress_registrar"],
                "action": "upload_attachment",
                "old_status": "draft",
                "new_status": "draft",
                "remark": "上传附件：材料进场验收单.pdf",
                "created_at": datetime.utcnow() - timedelta(days=7)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "user": created_users["progress_registrar"],
                "action": "submit_report",
                "old_status": "draft",
                "new_status": "pending_review",
                "remark": "提交审核，附材料进场验收记录",
                "created_at": datetime.utcnow() - timedelta(days=6)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "user": created_users["review_supervisor"],
                "action": "upload_attachment",
                "old_status": "pending_review",
                "new_status": "pending_review",
                "remark": "上传核验材料：安全隐患整改通知书.docx",
                "created_at": datetime.utcnow() - timedelta(days=4)
            },
            {
                "report": created_reports["PR-202412-0002"],
                "user": created_users["review_supervisor"],
                "action": "review_approve",
                "old_status": "pending_review",
                "new_status": "reviewed",
                "remark": "审核通过，请按计划推进后续工作。注意：存在2项安全隐患已要求整改。异常原因：材料供应延迟",
                "created_at": datetime.utcnow() - timedelta(days=3)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["progress_registrar"],
                "action": "create_report",
                "new_status": "draft",
                "remark": "创建进度报告：市民公园景观提升工程",
                "created_at": datetime.utcnow() - timedelta(days=13)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["progress_registrar"],
                "action": "upload_attachment",
                "old_status": "draft",
                "new_status": "draft",
                "remark": "上传附件：绿化种植验收记录.pdf",
                "created_at": datetime.utcnow() - timedelta(days=12)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["progress_registrar"],
                "action": "submit_report",
                "old_status": "draft",
                "new_status": "pending_review",
                "remark": "提交审核，附绿化种植验收记录",
                "created_at": datetime.utcnow() - timedelta(days=11)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["review_supervisor"],
                "action": "upload_attachment",
                "old_status": "pending_review",
                "new_status": "pending_review",
                "remark": "上传核验材料：工程变更签证单.xlsx",
                "created_at": datetime.utcnow() - timedelta(days=9)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["review_supervisor"],
                "action": "review_approve",
                "old_status": "pending_review",
                "new_status": "reviewed",
                "remark": "审核通过，绿化种植质量优良，整体进度符合预期",
                "created_at": datetime.utcnow() - timedelta(days=8)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["review_chief"],
                "action": "upload_attachment",
                "old_status": "reviewed",
                "new_status": "reviewed",
                "remark": "上传归档材料：归档审批表.pdf",
                "created_at": datetime.utcnow() - timedelta(days=5, hours=2)
            },
            {
                "report": created_reports["PR-202412-0003"],
                "user": created_users["review_chief"],
                "action": "archive",
                "old_status": "reviewed",
                "new_status": "archived",
                "remark": "符合归档要求，资料完整",
                "created_at": datetime.utcnow() - timedelta(days=5)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "user": created_users["progress_registrar"],
                "action": "create_report",
                "new_status": "draft",
                "remark": "创建进度报告：旧城区管网改造工程",
                "created_at": datetime.utcnow() - timedelta(days=23)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "user": created_users["progress_registrar"],
                "action": "upload_attachment",
                "old_status": "draft",
                "new_status": "draft",
                "remark": "上传附件：地下管线探测报告.pdf、深基坑支护方案.pdf",
                "created_at": datetime.utcnow() - timedelta(days=22)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "user": created_users["progress_registrar"],
                "action": "submit_report",
                "old_status": "draft",
                "new_status": "pending_review",
                "remark": "提交审核，附管线探测报告及基坑支护方案",
                "created_at": datetime.utcnow() - timedelta(days=21)
            },
            {
                "report": created_reports["PR-202411-0099"],
                "user": created_users["review_supervisor"],
                "action": "review_reject",
                "old_status": "pending_review",
                "new_status": "correction_required",
                "remark": "安全隐患未整改，请补正后重新提交。异常原因：地下管线复杂，施工难度大",
                "created_at": datetime.utcnow() - timedelta(days=18)
            }
        ]

        for a in audit_logs:
            audit = AuditLog(
                report_id=a["report"].id,
                user_id=a["user"].id,
                action=a["action"],
                old_status=a.get("old_status"),
                new_status=a.get("new_status"),
                remark=a["remark"],
                created_at=a["created_at"]
            )
            db.add(audit)

        corrections = [
            {
                "report": created_reports["PR-202411-0099"],
                "correction_no": "COR-20241201-0001",
                "reason": "深基坑作业安全防护措施不到位",
                "content": "请补充深基坑作业安全防护方案及验收记录，附相关影像资料证明防护措施已落实",
                "anomaly_reason": "地下管线复杂，施工难度大，深基坑作业存在安全隐患",
                "raised_by": created_users["review_supervisor"].id,
                "status": "pending",
                "stage": "verification",
                "attachments": [created_attachments["attach_7"], created_attachments["attach_8"]],
                "created_at": datetime.utcnow() - timedelta(days=18)
            }
        ]

        for c in corrections:
            correction = Correction(
                report_id=c["report"].id,
                correction_no=c["correction_no"],
                reason=c["reason"],
                content=c["content"],
                anomaly_reason=c["anomaly_reason"],
                raised_by=c["raised_by"],
                status=c["status"],
                stage=c["stage"],
                raised_at=c["created_at"]
            )
            db.add(correction)
            db.flush()

            for att in c.get("attachments", []):
                att.correction_id = correction.id

        import os
        os.makedirs("/tmp/attachments/sample", exist_ok=True)
        sample_content = "This is a sample attachment file for demo purposes."
        for a in attachments:
            if not os.path.exists(a["file_path"]):
                with open(a["file_path"], "w") as f:
                    f.write(f"{sample_content}\nFile: {a['file_name']}\nReport: {a['report'].project_name}")

        db.commit()
        print("Database seeding completed successfully!")
        print("\n演示账号:")
        print("  进度登记员: registrar / 123456")
        print("  进度审核主管: supervisor / 123456")
        print("  工程监理公司复核负责人: chief / 123456")
        print("  总监代表: representative / 123456")

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
