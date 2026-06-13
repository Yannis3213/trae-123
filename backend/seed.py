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
                "version": 3,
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
                "version": 4,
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
                "version": 5,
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
                "version": 6,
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
                "version": 6,
            },
            {
                "record_no": "BL20250601009",
                "patient_name": "郑伟",
                "gender": "男",
                "age": 55,
                "department": "内科",
                "admitting_diagnosis": "2型糖尿病",
                "discharge_diagnosis": "2型糖尿病、糖尿病肾病III期",
                "admission_date": now - timedelta(days=18),
                "discharge_date": now - timedelta(days=10),
                "attending_doctor": "马医生",
                "status": "QC_REJECTED",
                "current_handler": None,
                "qc_deadline": now - timedelta(days=2),
                "qc_opinion": "缺少糖化血红蛋白检测记录；糖尿病饮食指导记录不完整；出院带药说明过于简单",
                "qc_doctor": "赵医生",
                "qc_time": now - timedelta(days=3),
                "last_reject_reason": "缺少糖化血红蛋白检测记录；糖尿病饮食指导记录不完整；出院带药说明过于简单",
                "reject_count": 1,
                "created_by": "张秘书",
                "version": 3,
            },
            {
                "record_no": "BL20250601010",
                "patient_name": "何丽萍",
                "gender": "女",
                "age": 40,
                "department": "外科",
                "admitting_diagnosis": "甲状腺结节",
                "discharge_diagnosis": "结节性甲状腺肿",
                "admission_date": now - timedelta(days=22),
                "discharge_date": now - timedelta(days=14),
                "attending_doctor": "林医生",
                "status": "PENDING_RECTIFICATION",
                "current_handler": None,
                "qc_deadline": now + timedelta(days=12),
                "rectification_deadline": now + timedelta(days=2),
                "qc_opinion": "术前甲状腺功能检查记录缺失，术后病理报告未归档",
                "qc_doctor": "王医生",
                "qc_time": now - timedelta(days=8),
                "rectification_notice": "1. 请补充术前甲状腺功能检查报告；2. 术后病理报告需归档至病历中。请于整改期限内完成。",
                "notice_time": now - timedelta(days=6),
                "created_by": "李秘书",
                "version": 4,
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
            Attachment(record_id=6, file_name="治疗方案调整记录.pdf", file_type="application/pdf", file_size=380000, category="整改材料", uploaded_by="张秘书"),
            Attachment(record_id=7, file_name="手术记录.pdf", file_type="application/pdf", file_size=2048000, category="手术记录", uploaded_by="李秘书"),
            Attachment(record_id=8, file_name="大便常规报告.pdf", file_type="application/pdf", file_size=256000, category="检查报告", uploaded_by="张秘书"),
            Attachment(record_id=9, file_name="糖化血红蛋白报告.pdf", file_type="application/pdf", file_size=420000, category="检查报告", uploaded_by="张秘书"),
            Attachment(record_id=10, file_name="术前甲状腺功能检查.pdf", file_type="application/pdf", file_size=580000, category="检查报告", uploaded_by="李秘书"),
        ]
        db.add_all(attachments)

        process_logs = [
            ProcessLog(record_id=1, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=2, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=2, action="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=3, action="创建", operator="李秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=3, action="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=3, action="质控退回", operator="王医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_REJECTED", remark="病史记录不完整，缺少既往史详细描述；手术记录中手术步骤描述过于简略"),
            ProcessLog(record_id=4, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=4, action="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=4, action="质控通过", operator="王医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="病历书写规范，诊断明确，治疗方案合理"),
            ProcessLog(record_id=5, action="创建", operator="李秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=5, action="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=5, action="质控通过", operator="赵医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="病历质量基本合格，但存在以下问题需整改"),
            ProcessLog(record_id=5, action="下发整改通知", operator="赵医生", operator_role="QC_DOCTOR", from_status="QC_PASSED", to_status="PENDING_RECTIFICATION", remark="1. 术前讨论记录不完整；2. 术后病程记录频次不足；3. 出院指导记录过于简单"),
            ProcessLog(record_id=6, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=6, action="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=6, action="质控通过", operator="王医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="需补充肺功能检查结果及相关治疗记录"),
            ProcessLog(record_id=6, action="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", from_status="QC_PASSED", to_status="PENDING_RECTIFICATION", remark="请补充肺功能检查报告及治疗方案调整记录"),
            ProcessLog(record_id=6, action="提交整改", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="PENDING_RECTIFICATION", to_status="RECTIFICATION_SUBMITTED", remark="提交整改待复核"),
            ProcessLog(record_id=7, action="创建", operator="李秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=7, action="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=7, action="质控通过", operator="赵医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="病历书写规范，符合三甲医院病历质量标准"),
            ProcessLog(record_id=7, action="下发整改通知", operator="赵医生", operator_role="QC_DOCTOR", from_status="QC_PASSED", to_status="PENDING_RECTIFICATION", remark="无需整改，直接归档"),
            ProcessLog(record_id=7, action="提交整改", operator="李秘书", operator_role="DEPT_SECRETARY", from_status="PENDING_RECTIFICATION", to_status="RECTIFICATION_SUBMITTED", remark="提交整改待复核"),
            ProcessLog(record_id=7, action="复核通过", operator="刘主任", operator_role="MEDICAL_DIRECTOR", from_status="RECTIFICATION_SUBMITTED", to_status="FILED", remark="复核通过，病历质量合格，同意归档"),
            ProcessLog(record_id=8, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=8, action="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=8, action="质控通过", operator="王医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="病原学检查记录不完整"),
            ProcessLog(record_id=8, action="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", from_status="QC_PASSED", to_status="PENDING_RECTIFICATION", remark="请补充大便培养结果及药敏试验记录"),
            ProcessLog(record_id=8, action="提交整改", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="PENDING_RECTIFICATION", to_status="RECTIFICATION_SUBMITTED", remark="提交整改待复核"),
            ProcessLog(record_id=8, action="复核退回", operator="刘主任", operator_role="MEDICAL_DIRECTOR", from_status="RECTIFICATION_SUBMITTED", to_status="RECTIFICATION_REJECTED", remark="整改不彻底，缺少大便培养及药敏试验结果，需重新整改"),
            ProcessLog(record_id=9, action="创建", operator="张秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=9, action="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=9, action="质控退回", operator="赵医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_REJECTED", remark="缺少糖化血红蛋白检测记录；糖尿病饮食指导记录不完整；出院带药说明过于简单"),
            ProcessLog(record_id=10, action="创建", operator="李秘书", operator_role="DEPT_SECRETARY", from_status=None, to_status="DRAFT", remark="科室秘书创建病历整改单"),
            ProcessLog(record_id=10, action="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", from_status="DRAFT", to_status="PENDING_QC", remark="提交至质控医生审核"),
            ProcessLog(record_id=10, action="质控通过", operator="王医生", operator_role="QC_DOCTOR", from_status="PENDING_QC", to_status="QC_PASSED", remark="术前甲状腺功能检查记录缺失，术后病理报告未归档"),
            ProcessLog(record_id=10, action="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", from_status="QC_PASSED", to_status="PENDING_RECTIFICATION", remark="1. 请补充术前甲状腺功能检查报告；2. 术后病理报告需归档至病历中"),
        ]
        db.add_all(process_logs)

        audit_logs = [
            AuditLog(record_id=2, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=3, operation="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=3, operation="质控审核", operator="王医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_REJECTED", before_version=2, after_version=3),
            AuditLog(record_id=3, operation="上传附件", operator="王医生", operator_role="QC_DOCTOR", fail_reason="只有科室秘书可以上传附件"),
            AuditLog(record_id=3, operation="批量提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="无权操作该病历整改单"),
            AuditLog(record_id=4, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=4, operation="质控审核", operator="王医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=4, operation="批量质控审核", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="当前角色为科室秘书，只有质控医生可以批量质控审核"),
            AuditLog(record_id=5, operation="批量质控审核", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="当前角色为科室秘书，只有质控医生可以批量质控审核"),
            AuditLog(record_id=5, operation="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=5, operation="质控审核", operator="赵医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=5, operation="下发整改通知", operator="赵医生", operator_role="QC_DOCTOR", before_status="QC_PASSED", after_status="PENDING_RECTIFICATION", before_version=3, after_version=4),
            AuditLog(record_id=5, operation="删除附件", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="无权操作该病历整改单"),
            AuditLog(record_id=5, operation="批量提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", fail_reason="当前状态 [待整改] 不支持提交质控"),
            AuditLog(record_id=6, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=6, operation="质控审核", operator="王医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=6, operation="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", before_status="QC_PASSED", after_status="PENDING_RECTIFICATION", before_version=3, after_version=4),
            AuditLog(record_id=6, operation="提交整改", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="PENDING_RECTIFICATION", after_status="RECTIFICATION_SUBMITTED", before_version=4, after_version=5),
            AuditLog(record_id=6, operation="批量复核归档", operator="王医生", operator_role="QC_DOCTOR", fail_reason="当前角色为质控医生，只有医务部主任可以批量复核归档"),
            AuditLog(record_id=7, operation="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=7, operation="质控审核", operator="赵医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=7, operation="下发整改通知", operator="赵医生", operator_role="QC_DOCTOR", before_status="QC_PASSED", after_status="PENDING_RECTIFICATION", before_version=3, after_version=4),
            AuditLog(record_id=7, operation="提交整改", operator="李秘书", operator_role="DEPT_SECRETARY", before_status="PENDING_RECTIFICATION", after_status="RECTIFICATION_SUBMITTED", before_version=4, after_version=5),
            AuditLog(record_id=7, operation="复核归档", operator="刘主任", operator_role="MEDICAL_DIRECTOR", before_status="RECTIFICATION_SUBMITTED", after_status="FILED", before_version=5, after_version=6),
            AuditLog(record_id=7, operation="上传附件", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="无权操作该病历整改单"),
            AuditLog(record_id=7, operation="批量质控审核", operator="王医生", operator_role="QC_DOCTOR", fail_reason="当前状态 [已归档] 不支持质控审核"),
            AuditLog(record_id=8, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=8, operation="质控审核", operator="王医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=8, operation="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", before_status="QC_PASSED", after_status="PENDING_RECTIFICATION", before_version=3, after_version=4),
            AuditLog(record_id=8, operation="提交整改", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="PENDING_RECTIFICATION", after_status="RECTIFICATION_SUBMITTED", before_version=4, after_version=5),
            AuditLog(record_id=8, operation="复核归档", operator="刘主任", operator_role="MEDICAL_DIRECTOR", before_status="RECTIFICATION_SUBMITTED", after_status="RECTIFICATION_REJECTED", before_version=5, after_version=6),
            AuditLog(record_id=8, operation="提交整改", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="整改退回后重新提交需上传整改证明材料"),
            AuditLog(record_id=8, operation="批量复核归档", operator="刘主任", operator_role="MEDICAL_DIRECTOR", fail_reason="当前状态 [整改退回] 不支持复核"),
            AuditLog(record_id=9, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=9, operation="质控审核", operator="赵医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_REJECTED", before_version=2, after_version=3),
            AuditLog(record_id=9, operation="提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="缺少必填信息：admitting_diagnosis，请补充后再提交"),
            AuditLog(record_id=9, operation="批量提交质控", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="版本冲突：当前版本为 3，您提交的版本为 2，请刷新后重试"),
            AuditLog(record_id=9, operation="删除附件", operator="李秘书", operator_role="DEPT_SECRETARY", fail_reason="无权操作该病历整改单"),
            AuditLog(record_id=10, operation="提交质控", operator="李秘书", operator_role="DEPT_SECRETARY", before_status="DRAFT", after_status="PENDING_QC", before_version=1, after_version=2),
            AuditLog(record_id=10, operation="质控审核", operator="王医生", operator_role="QC_DOCTOR", before_status="PENDING_QC", after_status="QC_PASSED", before_version=2, after_version=3),
            AuditLog(record_id=10, operation="下发整改通知", operator="王医生", operator_role="QC_DOCTOR", before_status="QC_PASSED", after_status="PENDING_RECTIFICATION", before_version=3, after_version=4),
            AuditLog(record_id=10, operation="上传附件", operator="刘主任", operator_role="MEDICAL_DIRECTOR", fail_reason="只有科室秘书可以上传附件"),
            AuditLog(record_id=10, operation="批量质控审核", operator="王医生", operator_role="QC_DOCTOR", fail_reason="当前状态 [待整改] 不支持质控审核"),
            AuditLog(record_id=2, operation="批量质控审核", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="当前角色为科室秘书，只有质控医生可以批量质控审核"),
            AuditLog(record_id=3, operation="批量质控审核", operator="张秘书", operator_role="DEPT_SECRETARY", fail_reason="当前角色为科室秘书，只有质控医生可以批量质控审核"),
            AuditLog(record_id=7, operation="批量复核归档", operator="赵医生", operator_role="QC_DOCTOR", fail_reason="当前角色为质控医生，只有医务部主任可以批量复核归档"),
            AuditLog(record_id=8, operation="批量复核归档", operator="赵医生", operator_role="QC_DOCTOR", fail_reason="当前角色为质控医生，只有医务部主任可以批量复核归档"),
            AuditLog(record_id=9, operation="批量复核归档", operator="赵医生", operator_role="QC_DOCTOR", fail_reason="当前角色为质控医生，只有医务部主任可以批量复核归档"),
            AuditLog(record_id=1, operation="批量提交质控", operator="刘主任", operator_role="MEDICAL_DIRECTOR", fail_reason="当前角色为医务部主任，只有科室秘书可以批量提交质控"),
            AuditLog(record_id=2, operation="批量提交质控", operator="刘主任", operator_role="MEDICAL_DIRECTOR", fail_reason="当前角色为医务部主任，只有科室秘书可以批量提交质控"),
            AuditLog(record_id=10, operation="批量提交质控", operator="刘主任", operator_role="MEDICAL_DIRECTOR", fail_reason="当前角色为医务部主任，只有科室秘书可以批量提交质控"),
        ]
        db.add_all(audit_logs)

        exceptions = [
            ExceptionRecord(record_id=3, exception_type="质控退回", description="病史记录不完整，缺少既往史详细描述；手术记录中手术步骤描述过于简略", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=3, exception_type="批量操作失败", description="批量提交质控时拦截：无权操作该病历整改单（外科病历由内科张秘书提交）", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=3, exception_type="越权操作", description="质控医生王医生尝试上传附件被拦截：只有科室秘书可以上传附件", responsible_person="王医生", is_resolved=False),
            ExceptionRecord(record_id=4, exception_type="批量操作失败", description="批量质控审核时拦截：张秘书为科室秘书角色，只有质控医生可以批量质控审核", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=2, exception_type="批量操作失败", description="批量质控审核时拦截：当前角色为科室秘书，只有质控医生可以批量质控审核", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=3, exception_type="批量操作失败", description="批量质控审核时拦截：当前角色为科室秘书，只有质控医生可以批量质控审核", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=5, exception_type="批量操作失败", description="批量质控审核时拦截：当前角色为科室秘书，只有质控医生可以批量质控审核", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=5, exception_type="逾期未整改", description="整改通知于8天前下发，整改期限已过3天，科室仍未提交整改材料", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=5, exception_type="批量操作失败", description="批量提交质控时拦截：当前状态 [待整改] 不支持提交质控", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=5, exception_type="越权操作", description="内科张秘书尝试删除外科病历附件被拦截：无权操作该病历整改单", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=6, exception_type="批量操作失败", description="批量复核归档时拦截：当前角色为质控医生，只有医务部主任可以批量复核归档", responsible_person="王医生", is_resolved=False),
            ExceptionRecord(record_id=7, exception_type="批量操作失败", description="批量复核归档时拦截：当前角色为质控医生，只有医务部主任可以批量复核归档", responsible_person="赵医生", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="批量操作失败", description="批量复核归档时拦截：当前角色为质控医生，只有医务部主任可以批量复核归档", responsible_person="赵医生", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="批量操作失败", description="批量复核归档时拦截：当前角色为质控医生，只有医务部主任可以批量复核归档", responsible_person="赵医生", is_resolved=False),
            ExceptionRecord(record_id=7, exception_type="批量操作失败", description="批量质控审核时拦截：当前状态 [已归档] 不支持质控审核", responsible_person="王医生", is_resolved=False),
            ExceptionRecord(record_id=7, exception_type="越权操作", description="内科张秘书尝试上传附件到外科病历被拦截：无权操作该病历整改单", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="复核退回", description="整改不彻底，缺少大便培养及药敏试验结果，需重新整改", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="缺材料提交", description="首次整改时仅提供大便常规报告，未补充大便培养及药敏试验结果", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="退回补正失败", description="整改退回后重新提交时未上传整改证明材料，被后端校验拦截", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=8, exception_type="批量操作失败", description="批量复核归档时拦截：当前状态 [整改退回] 不支持复核", responsible_person="刘主任", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="质控退回", description="缺少糖化血红蛋白检测记录；糖尿病饮食指导记录不完整；出院带药说明过于简单", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="逾期未整改", description="质控退回已超过2天，科室仍未重新提交", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="退回补正失败", description="重新提交质控时缺少必填信息：入院诊断未填写完整", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="批量操作失败", description="批量提交质控时拦截：版本冲突，当前版本为 3，提交版本为 2", responsible_person="张秘书", is_resolved=False),
            ExceptionRecord(record_id=9, exception_type="越权操作", description="外科李秘书尝试删除内科病历附件被拦截：无权操作该病历整改单", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=10, exception_type="临期预警", description="整改期限仅剩2天，科室需尽快提交整改材料", responsible_person="李秘书", is_resolved=False),
            ExceptionRecord(record_id=10, exception_type="越权操作", description="医务部主任刘主任尝试上传附件被拦截：只有科室秘书可以上传附件", responsible_person="刘主任", is_resolved=False),
            ExceptionRecord(record_id=10, exception_type="批量操作失败", description="批量质控审核时拦截：当前状态 [待整改] 不支持质控审核", responsible_person="王医生", is_resolved=False),
            ExceptionRecord(record_id=1, exception_type="批量操作失败", description="批量提交质控时拦截：当前角色为医务部主任，只有科室秘书可以批量提交质控", responsible_person="刘主任", is_resolved=False),
            ExceptionRecord(record_id=2, exception_type="批量操作失败", description="批量提交质控时拦截：当前角色为医务部主任，只有科室秘书可以批量提交质控", responsible_person="刘主任", is_resolved=False),
            ExceptionRecord(record_id=10, exception_type="批量操作失败", description="批量提交质控时拦截：当前角色为医务部主任，只有科室秘书可以批量提交质控", responsible_person="刘主任", is_resolved=False),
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
        print("  演示数据分类：")
        print("    正常流转：BL20250601007（已归档，完整流程走通）")
        print("    待处理：草稿/待质控/质控通过/待整改/待复核 各有案例")
        print("    缺材料：BL20250601008（整改退回-缺药敏试验）、BL20250601009（质控退回-缺检查记录）")
        print("    逾期：BL20250601002（质控逾期）、BL20250601005（整改逾期）、BL20250601009（质控退回逾期）")
        print("    退回补正：BL20250601003（质控退回）、BL20250601008（复核退回-第2次）、BL20250601009（质控退回）")
        print("    临期预警：BL20250601010（整改临期2天）")
        print("    越权操作记录：BL20250601003/005/007/009/010（质控医生/医务部主任/跨科室秘书越权上传/删除附件）")
        print("    批量部分失败：BL20250601003/004/005/006/007/008/009/010（批量提交/质控/复核逐条拦截）")
        print("    退回补正失败：BL20250601008（缺整改材料）、BL20250601009（缺少必填信息）")
        print(f"  附件 {len(attachments)} 条、处理记录 {len(process_logs)} 条、审计日志 {len(audit_logs)} 条、异常记录 {len(exceptions)} 条")
        print(f"  其中失败审计日志 {sum(1 for a in audit_logs if a.fail_reason)} 条、未解决异常 {sum(1 for e in exceptions if not e.is_resolved)} 条")

    except Exception as e:
        db.rollback()
        print(f"Seed数据初始化失败: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    seed_data()
