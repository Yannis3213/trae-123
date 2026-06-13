from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from app.core.database import engine, Base, SessionLocal
from app.models import User, MedicalRecord, Attachment, ProcessLog, AuditLog, ExceptionRecord


def init_db():
    Base.metadata.create_all(bind=engine)


def seed_data():
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("数据已存在，跳过seed")
            return

        users = [
            User(username="dept_sec", name="张秘书", role="DEPT_SECRETARY", department="内科"),
            User(username="dept_sec2", name="李秘书", role="DEPT_SECRETARY", department="外科"),
            User(username="qc_doc", name="王医生", role="QC_DOCTOR", department="质控科"),
            User(username="qc_doc2", name="赵医生", role="QC_DOCTOR", department="质控科"),
            User(username="med_dir", name="刘主任", role="MEDICAL_DIRECTOR", department="医务部"),
        ]
        db.add_all(users)
        db.flush()

        now = datetime.utcnow()

        records_data = [
            {
                "record_no": "BL20250601001",
                "patient_name": "陈建国",
                "gender": "男",
                "age": 65,
                "department": "内科",
                "admitting_diagnosis": "高血压病3级（极高危）",
                "discharge_diagnosis": "高血压病3级（极高危）、2型糖尿病",
                "admission_date": now - timedelta(days=20),
                "discharge_date": now - timedelta(days=12),
                "attending_doctor": "孙医生",
                "status": "DRAFT",
                "current_handler": "张秘书",
                "qc_deadline": now + timedelta(days=5),
                "created_by": "张秘书",
            },
            {
                "record_no": "BL20250601002",
                "patient_name": "李秀英",
                "gender": "女",
                "age": 58,
                "department": "内科",
                "admitting_diagnosis": "冠状动脉粥样硬化性心脏病",
                "discharge_diagnosis": "冠心病、心绞痛",
                "admission_date": now - timedelta(days=25),
                "discharge_date": now - timedelta(days=15),
                "attending_doctor": "周医生",
                "status": "PENDING_QC",
                "current_handler": None,
                "qc_deadline": now - timedelta(days=1),
                "created_by": "张秘书",
            },
            {
                "record_no": "BL20250601003",
                "patient_name": "王大力",
                "gender": "男",
                "age": 45,
                "department": "外科",
                "admitting_diagnosis": "急性阑尾炎",
                "discharge_diagnosis": "急性化脓性阑尾炎",
                "admission_date": now - timedelta(days=30),
                "discharge_date": now - timedelta(days=22),
                "attending_doctor": "吴医生",
                "status": "QC_REJECTED",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=2),
                "qc_opinion": "病史记录不完整，缺少既往史详细描述；手术记录中手术步骤描述过于简略",
                "qc_doctor": "王医生",
                "qc_time": now - timedelta(days=2),
                "last_reject_reason": "病史记录不完整，缺少既往史详细描述；手术记录中手术步骤描述过于简略",
                "reject_count": 1,
                "created_by": "李秘书",
                "version": 2,
            },
            {
                "record_no": "BL20250601004",
                "patient_name": "赵丽华",
                "gender": "女",
                "age": 72,
                "department": "内科",
                "admitting_diagnosis": "慢性阻塞性肺疾病急性加重",
                "discharge_diagnosis": "慢性阻塞性肺疾病急性加重、呼吸衰竭",
                "admission_date": now - timedelta(days=35),
                "discharge_date": now - timedelta(days=25),
                "attending_doctor": "郑医生",
                "status": "QC_PASSED",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=10),
                "qc_opinion": "病历书写规范，诊断明确，治疗方案合理",
                "qc_doctor": "王医生",
                "qc_time": now - timedelta(days=5),
                "created_by": "张秘书",
                "version": 2,
            },
            {
                "record_no": "BL20250601005",
                "patient_name": "钱伟强",
                "gender": "男",
                "age": 50,
                "department": "外科",
                "admitting_diagnosis": "胆囊结石伴胆囊炎",
                "discharge_diagnosis": "胆囊结石伴慢性胆囊炎",
                "admission_date": now - timedelta(days=40),
                "discharge_date": now - timedelta(days=30),
                "attending_doctor": "冯医生",
                "status": "PENDING_RECTIFICATION",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=15),
                "rectification_deadline": now - timedelta(days=3),
                "qc_opinion": "病历质量基本合格，但存在以下问题需整改",
                "qc_doctor": "赵医生",
                "qc_time": now - timedelta(days=10),
                "rectification_notice": "1. 术前讨论记录不完整，缺少手术风险评估内容；2. 术后病程记录频次不足；3. 出院指导记录过于简单。请于整改期限内完成整改并提交。",
                "notice_time": now - timedelta(days=8),
                "created_by": "李秘书",
                "version": 3,
            },
            {
                "record_no": "BL20250601006",
                "patient_name": "孙晓梅",
                "gender": "女",
                "age": 38,
                "department": "内科",
                "admitting_diagnosis": "支气管哮喘",
                "discharge_diagnosis": "支气管哮喘急性发作",
                "admission_date": now - timedelta(days=45),
                "discharge_date": now - timedelta(days=35),
                "attending_doctor": "陈医生",
                "status": "RECTIFICATION_SUBMITTED",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=20),
                "rectification_deadline": now + timedelta(days=5),
                "qc_opinion": "需补充肺功能检查结果及相关治疗记录",
                "qc_doctor": "王医生",
                "qc_time": now - timedelta(days=15),
                "rectification_notice": "请补充肺功能检查报告及治疗方案调整记录",
                "notice_time": now - timedelta(days=12),
                "rectification_content": "已补充肺功能检查报告（FEV1/FVC=65%），并完善了治疗方案调整记录，包括增加吸入性糖皮质激素剂量。",
                "rectification_submit_time": now - timedelta(days=1),
                "rectification_department": "内科",
                "created_by": "张秘书",
                "version": 4,
            },
            {
                "record_no": "BL20250601007",
                "patient_name": "周志强",
                "gender": "男",
                "age": 60,
                "department": "外科",
                "admitting_diagnosis": "腹股沟斜疝",
                "discharge_diagnosis": "右侧腹股沟斜疝",
                "admission_date": now - timedelta(days=50),
                "discharge_date": now - timedelta(days=42),
                "attending_doctor": "许医生",
                "status": "FILED",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=25),
                "rectification_deadline": now + timedelta(days=10),
                "qc_opinion": "病历书写规范，符合三甲医院病历质量标准",
                "qc_doctor": "赵医生",
                "qc_time": now - timedelta(days=20),
                "rectification_notice": "无需整改，直接归档",
                "notice_time": now - timedelta(days=18),
                "rectification_content": "无",
                "rectification_submit_time": now - timedelta(days=15),
                "rectification_department": "外科",
                "review_opinion": "复核通过，病历质量合格，同意归档",
                "reviewer": "刘主任",
                "review_time": now - timedelta(days=10),
                "is_filed": True,
                "filed_time": now - timedelta(days=10),
                "created_by": "李秘书",
                "version": 5,
            },
            {
                "record_no": "BL20250601008",
                "patient_name": "吴芳",
                "gender": "女",
                "age": 28,
                "department": "内科",
                "admitting_diagnosis": "急性胃肠炎",
                "discharge_diagnosis": "急性细菌性胃肠炎",
                "admission_date": now - timedelta(days=15),
                "discharge_date": now - timedelta(days=8),
                "attending_doctor": "黄医生",
                "status": "RECTIFICATION_REJECTED",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=7),
                "rectification_deadline": now + timedelta(days=3),
                "qc_opinion": "病原学检查记录不完整",
                "qc_doctor": "王医生",
                "qc_time": now - timedelta(days=6),
                "rectification_notice": "请补充大便培养结果及药敏试验记录",
                "notice_time": now - timedelta(days=5),
                "rectification_content": "补充了大便常规结果",
                "rectification_submit_time": now - timedelta(days=3),
                "rectification_department": "内科",
                "review_opinion": "整改不彻底，缺少大便培养及药敏试验结果，需重新整改",
                "reviewer": "刘主任",
                "review_time": now - timedelta(days=1),
                "last_reject_reason": "整改不彻底，缺少大便培养及药敏试验结果，需重新整改",
                "reject_count": 2,
                "created_by": "张秘书",
                "version": 5,
            },
        ]

        for rec_data in records_data:
            version = rec_data.pop("version", 1)
            record = MedicalRecord(**rec_data, version=version)
            db.add(record)

        db.flush()

        attachments = [
            Attachment(record_id=3, file_name="既往史补充说明.pdf", file_type="application/pdf", file_size=1024000, category="病史材料", uploaded_by="李秘书"),
            Attachment(record_id=6, file_name="肺功能检查报告.pdf", file_type="application/pdf", file_size=512000, category="检查报告", uploaded_by="张秘书"),
            Attachment(record_id=7, file_name="手术记录.pdf", file_type="application/pdf", file_size=2048000, category="手术记录", uploaded_by="李秘书"),
            Attachment(record_id=8, file_name="大便常规报告.pdf", file_type="application/pdf", file_size=256000, category="检查报告", uploaded_by="张秘书"),
        ]
        db.add_all(attachments)

        exceptions = [
            ExceptionRecord(record_id=3, exception_type="质控退回", description="病史记录不完整，缺少既往史详细描述；手术记录中手术步骤描述过于简略", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=5, exception_type="逾期未整改", description="整改通知于8天前下发，整改期限已过3天，科室仍未提交整改材料", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="复核退回", description="整改不彻底，缺少大便培养及药敏试验结果，需重新整改", responsible_person="张秘书", is_resolved=False),
        ]
        db.add_all(exceptions)

        db.commit()
        print("Seed数据初始化完成")
        print("账号信息：")
        print("  科室秘书（内科）：dept_sec / 张秘书")
        print("  科室秘书（外科）：dept_sec2 / 李秘书")
        print("  质控医生：qc_doc / 王医生")
        print("  质控医生：qc_doc2 / 赵医生")
        print("  医务部主任：med_dir / 刘主任")
        print(f"  共 {len(records_data)} 条演示病历整改单")

    except Exception as e:
        db.rollback()
        print(f"Seed数据初始化失败: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    seed_data()
