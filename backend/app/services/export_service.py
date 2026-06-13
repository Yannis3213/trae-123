import csv
import io
from datetime import datetime
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.models import MedicalRecord, User
from app.services.record_service import can_access_record
from app.services.auth_service import get_warn_level
from app.core.config import RECORD_STATUS, WARN_LEVELS


def export_records(
    db: Session,
    user: User,
    status: Optional[str] = None,
    department: Optional[str] = None,
    warn_level: Optional[str] = None,
    keyword: Optional[str] = None,
) -> bytes:
    query = db.query(MedicalRecord)

    if user.role == "DEPT_SECRETARY":
        query = query.filter(MedicalRecord.department == user.department)

    if status:
        query = query.filter(MedicalRecord.status == status)

    if department:
        query = query.filter(MedicalRecord.department == department)

    if keyword:
        query = query.filter(
            or_(
                MedicalRecord.record_no.like(f"%{keyword}%"),
                MedicalRecord.patient_name.like(f"%{keyword}%"),
            )
        )

    records = query.order_by(MedicalRecord.created_at.desc()).all()

    if warn_level:
        records = [r for r in records if get_warn_level(r) == warn_level]

    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow(["病历质控系统 - 病历整改单导出"])
    writer.writerow([f"导出时间：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"])
    writer.writerow([f"筛选条件：状态={status or '全部'}, 科室={department or '全部'}, 预警={warn_level or '全部'}, 关键词={keyword or '无'}"])
    writer.writerow([f"导出数量：{len(records)} 条"])
    writer.writerow([])

    writer.writerow([
        "序号", "病历号", "患者姓名", "性别", "年龄", "科室",
        "入院诊断", "出院诊断", "入院日期", "出院日期", "主管医生",
        "当前状态", "预警级别", "退回次数",
        "质控截止日期", "整改截止日期",
        "质控医生", "质控时间", "质控意见",
        "整改通知时间", "整改通知内容",
        "整改提交时间", "整改内容",
        "复核人", "复核时间", "复核意见",
        "是否归档", "归档时间",
        "创建人", "创建时间", "最后更新时间",
    ])

    for idx, record in enumerate(records, 1):
        writer.writerow([
            idx,
            record.record_no,
            record.patient_name,
            record.gender or "",
            record.age or "",
            record.department,
            record.admitting_diagnosis or "",
            record.discharge_diagnosis or "",
            record.admission_date.strftime("%Y-%m-%d") if record.admission_date else "",
            record.discharge_date.strftime("%Y-%m-%d") if record.discharge_date else "",
            record.attending_doctor or "",
            RECORD_STATUS.get(record.status, record.status),
            WARN_LEVELS.get(get_warn_level(record), ""),
            record.reject_count,
            record.qc_deadline.strftime("%Y-%m-%d") if record.qc_deadline else "",
            record.rectification_deadline.strftime("%Y-%m-%d") if record.rectification_deadline else "",
            record.qc_doctor or "",
            record.qc_time.strftime("%Y-%m-%d %H:%M") if record.qc_time else "",
            record.qc_opinion or "",
            record.notice_time.strftime("%Y-%m-%d %H:%M") if record.notice_time else "",
            record.rectification_notice or "",
            record.rectification_submit_time.strftime("%Y-%m-%d %H:%M") if record.rectification_submit_time else "",
            record.rectification_content or "",
            record.reviewer or "",
            record.review_time.strftime("%Y-%m-%d %H:%M") if record.review_time else "",
            record.review_opinion or "",
            "是" if record.is_filed else "否",
            record.filed_time.strftime("%Y-%m-%d %H:%M") if record.filed_time else "",
            record.created_by,
            record.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            record.updated_at.strftime("%Y-%m-%d %H:%M:%S"),
        ])

    return output.getvalue().encode("utf-8-sig")
