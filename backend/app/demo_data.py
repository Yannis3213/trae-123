from datetime import datetime, timedelta
import json
from .database import get_db
from .validation import STATUS_LABELS, ROLE_LABELS, EXCEPTION_TYPES


def seed_demo_data() -> None:
    now = datetime.now()
    demo_records = [
        {
            "record_no": "FJ20260601001",
            "sample_name": "牛奶-巴氏杀菌乳",
            "sample_code": "YP-2026-0601-001",
            "source": "离线台账导入",
            "applicant": "客户A-乳制品公司",
            "applicant_dept": "质量部",
            "inspection_type": "微生物复检",
            "original_result": "菌落总数超标",
            "review_result": "",
            "status": "pending",
            "current_handler": "shouyang",
            "deadline": (now + timedelta(days=3)).isoformat(),
            "materials_complete": 1,
            "missing_materials": "",
            "batch_no": "BATCH-20260601-01",
            "created_by": "shouyang",
            "remark": "正常流转示例 - 复检申请待提交检测",
        },
        {
            "record_no": "FJ20260601002",
            "sample_name": "酱油-酿造酱油",
            "sample_code": "YP-2026-0601-002",
            "source": "离线台账导入",
            "applicant": "客户B-调味品厂",
            "applicant_dept": "技术部",
            "inspection_type": "氨基酸态氮复检",
            "original_result": "氨基酸态氮低于标准",
            "review_result": "已重新检测，结果合格",
            "status": "pending",
            "current_handler": "jiance",
            "deadline": (now + timedelta(days=2)).isoformat(),
            "materials_complete": 1,
            "missing_materials": "",
            "batch_no": "BATCH-20260601-01",
            "created_by": "shouyang",
            "remark": "正常流转示例 - 已完成结果比对，待主任确认",
        },
        {
            "record_no": "FJ20260601003",
            "sample_name": "食用油-大豆油",
            "sample_code": "YP-2026-0601-003",
            "source": "手动录入",
            "applicant": "客户C-油脂公司",
            "applicant_dept": "品控部",
            "inspection_type": "酸价复检",
            "original_result": "酸价偏高",
            "review_result": "",
            "status": "pending",
            "current_handler": "shouyang",
            "deadline": (now + timedelta(days=5)).isoformat(),
            "materials_complete": 0,
            "missing_materials": "复检申请表、原始检测报告",
            "batch_no": "BATCH-20260601-02",
            "created_by": "shouyang",
            "remark": "异常示例 - 材料缺失，无法推进到已复查",
            "exception_type": "material",
            "exception_reason": "复检申请表、原始检测报告尚未上传",
        },
        {
            "record_no": "FJ20260601004",
            "sample_name": "白酒-浓香型",
            "sample_code": "YP-2026-0601-004",
            "source": "手动录入",
            "applicant": "客户D-酒业公司",
            "applicant_dept": "质检部",
            "inspection_type": "酒精度复检",
            "original_result": "酒精度不合格",
            "review_result": "复检结果与原始报告一致",
            "status": "pending",
            "current_handler": "jiance",
            "deadline": (now - timedelta(days=1)).isoformat(),
            "materials_complete": 1,
            "missing_materials": "",
            "batch_no": "BATCH-20260601-02",
            "created_by": "shouyang",
            "remark": "异常示例 - 已超期，主任无法直接确认结果",
            "exception_type": "timeline",
            "exception_reason": "超过办理时限1天，需先申请延期",
        },
        {
            "record_no": "FJ20260601005",
            "sample_name": "矿泉水-瓶装饮用",
            "sample_code": "YP-2026-0601-005",
            "source": "离线台账导入",
            "applicant": "客户E-饮品公司",
            "applicant_dept": "质量部",
            "inspection_type": "铜绿假单胞菌复检",
            "original_result": "检出铜绿假单胞菌",
            "review_result": "",
            "status": "exception",
            "current_handler": "shouyang",
            "deadline": (now + timedelta(days=7)).isoformat(),
            "materials_complete": 0,
            "missing_materials": "样品留样记录",
            "batch_no": "BATCH-20260601-02",
            "created_by": "shouyang",
            "remark": "状态冲突示例 - 退回补正中，检测工程师无法操作",
            "exception_type": "status",
            "exception_reason": "被主任退回补正，待收样员补充材料",
        },
        {
            "record_no": "FJ20260601006",
            "sample_name": "大米-籼米",
            "sample_code": "YP-2026-0601-006",
            "source": "离线台账导入",
            "applicant": "客户F-粮食公司",
            "applicant_dept": "品管部",
            "inspection_type": "重金属镉复检",
            "original_result": "镉含量接近限值",
            "review_result": "复检合格，镉含量在限值内",
            "status": "reviewed",
            "current_handler": None,
            "deadline": (now - timedelta(days=5)).isoformat(),
            "materials_complete": 1,
            "missing_materials": "",
            "batch_no": "BATCH-20260601-01",
            "created_by": "shouyang",
            "remark": "已完成示例 - 正常流转到已复查状态",
        },
    ]

    demo_attachments = [
        {"record_no": "FJ20260601001", "filename": "复检申请表.pdf", "file_type": "application/pdf", "file_size": 102400, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601001", "filename": "原始检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601001", "filename": "样品留样记录.pdf", "file_type": "application/pdf", "file_size": 51200, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601001", "filename": "检测标准依据.pdf", "file_type": "application/pdf", "file_size": 153600, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601002", "filename": "复检申请表.pdf", "file_type": "application/pdf", "file_size": 102400, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601002", "filename": "原始检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601002", "filename": "样品留样记录.pdf", "file_type": "application/pdf", "file_size": 51200, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601002", "filename": "检测标准依据.pdf", "file_type": "application/pdf", "file_size": 153600, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601002", "filename": "复检检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601002", "filename": "结果比对记录表.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 25600, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601004", "filename": "复检申请表.pdf", "file_type": "application/pdf", "file_size": 102400, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601004", "filename": "原始检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601004", "filename": "样品留样记录.pdf", "file_type": "application/pdf", "file_size": 51200, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601004", "filename": "检测标准依据.pdf", "file_type": "application/pdf", "file_size": 153600, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601004", "filename": "复检检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601004", "filename": "结果比对记录表.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 25600, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601006", "filename": "复检申请表.pdf", "file_type": "application/pdf", "file_size": 102400, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601006", "filename": "原始检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601006", "filename": "样品留样记录.pdf", "file_type": "application/pdf", "file_size": 51200, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601006", "filename": "检测标准依据.pdf", "file_type": "application/pdf", "file_size": 153600, "uploaded_by": "shouyang"},
        {"record_no": "FJ20260601006", "filename": "复检检测报告.pdf", "file_type": "application/pdf", "file_size": 204800, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601006", "filename": "结果比对记录表.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 25600, "uploaded_by": "jiance"},
        {"record_no": "FJ20260601006", "filename": "主任确认意见书.pdf", "file_type": "application/pdf", "file_size": 76800, "uploaded_by": "zhuren"},
    ]

    demo_audit_notes = [
        {"record_no": "FJ20260601002", "note": "结果比对完成，复检结果合格，建议主任确认", "operator": "jiance", "operator_role": "engineer"},
        {"record_no": "FJ20260601003", "note": "客户仅提供了样品，复检申请表和原始报告待补充", "operator": "shouyang", "operator_role": "receiver"},
        {"record_no": "FJ20260601005", "note": "主任退回，缺少样品留样记录，请补正后重新提交", "operator": "zhuren", "operator_role": "director"},
        {"record_no": "FJ20260601006", "note": "已完成全部复检流程，镉含量在国标限值内，同意复检结论", "operator": "zhuren", "operator_role": "director"},
    ]

    demo_logs = [
        {
            "record_no": "FJ20260601006",
            "action": "创建复检记录",
            "from_status": None,
            "to_status": "pending",
            "operator": "shouyang",
            "operator_role": "receiver",
            "result": "success",
            "note": "从离线台账导入批次 BATCH-20260601-01",
        },
        {
            "record_no": "FJ20260601006",
            "action": "提交检测",
            "from_status": "pending",
            "to_status": "pending",
            "operator": "shouyang",
            "operator_role": "receiver",
            "result": "success",
            "note": "材料齐全，移交检测工程师",
        },
        {
            "record_no": "FJ20260601006",
            "action": "结果比对",
            "from_status": "pending",
            "to_status": "pending",
            "operator": "jiance",
            "operator_role": "engineer",
            "result": "success",
            "evidence": "复检检测报告.pdf、结果比对记录表.xlsx",
            "note": "复检合格，镉含量符合GB2762-2022要求",
        },
        {
            "record_no": "FJ20260601006",
            "action": "确认结果",
            "from_status": "pending",
            "to_status": "reviewed",
            "operator": "zhuren",
            "operator_role": "director",
            "result": "success",
            "evidence": "主任确认意见书.pdf",
            "note": "同意复检结论，流程结束",
        },
    ]

    demo_batches = [
        {
            "batch_no": "BATCH-20260601-01",
            "source": "离线台账导入",
            "total_count": 3,
            "success_count": 3,
            "failed_count": 0,
            "imported_by": "shouyang",
            "remark": "首次导入乳制品、调味品、粮食类复检记录",
        },
        {
            "batch_no": "BATCH-20260601-02",
            "source": "混合导入",
            "total_count": 3,
            "success_count": 3,
            "failed_count": 0,
            "imported_by": "shouyang",
            "remark": "第二批导入，含异常数据用于演示",
        },
    ]

    with get_db() as conn:
        for r in demo_records:
            existing = conn.execute(
                "SELECT id FROM review_records WHERE record_no = ?", (r["record_no"],)
            ).fetchone()
            if not existing:
                conn.execute(
                    """INSERT INTO review_records
                       (batch_no, record_no, sample_name, sample_code, source, applicant,
                        applicant_dept, inspection_type, original_result, review_result,
                        status, current_handler, deadline, materials_complete, missing_materials,
                        created_by, remark, exception_type, exception_reason)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        r["batch_no"], r["record_no"], r["sample_name"], r["sample_code"],
                        r["source"], r["applicant"], r["applicant_dept"], r["inspection_type"],
                        r["original_result"], r["review_result"], r["status"], r["current_handler"],
                        r["deadline"], r["materials_complete"], r["missing_materials"],
                        r["created_by"], r["remark"], r.get("exception_type"), r.get("exception_reason"),
                    ),
                )

        for a in demo_attachments:
            rec = conn.execute(
                "SELECT id FROM review_records WHERE record_no = ?", (a["record_no"],)
            ).fetchone()
            if rec:
                existing_att = conn.execute(
                    "SELECT id FROM attachments WHERE record_id = ? AND filename = ?",
                    (rec["id"], a["filename"]),
                ).fetchone()
                if not existing_att:
                    conn.execute(
                        """INSERT INTO attachments (record_id, filename, file_type, file_size, uploaded_by)
                           VALUES (?, ?, ?, ?, ?)""",
                        (rec["id"], a["filename"], a["file_type"], a["file_size"], a["uploaded_by"]),
                    )

        for n in demo_audit_notes:
            rec = conn.execute(
                "SELECT id FROM review_records WHERE record_no = ?", (n["record_no"],)
            ).fetchone()
            if rec:
                conn.execute(
                    """INSERT INTO audit_notes (record_id, note, operator, operator_role)
                       VALUES (?, ?, ?, ?)""",
                    (rec["id"], n["note"], n["operator"], n["operator_role"]),
                )

        for l in demo_logs:
            rec = conn.execute(
                "SELECT id FROM review_records WHERE record_no = ?", (l["record_no"],)
            ).fetchone()
            if rec:
                conn.execute(
                    """INSERT INTO processing_logs
                       (record_id, action, from_status, to_status, operator, operator_role, result,
                        exception_type, exception_reason, evidence_submitted, note)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        rec["id"], l["action"], l["from_status"], l["to_status"],
                        l["operator"], l["operator_role"], l["result"],
                        l.get("exception_type"), l.get("exception_reason"),
                        l.get("evidence"), l.get("note"),
                    ),
                )

        for b in demo_batches:
            existing = conn.execute(
                "SELECT id FROM import_batches WHERE batch_no = ?", (b["batch_no"],)
            ).fetchone()
            if not existing:
                conn.execute(
                    """INSERT INTO import_batches
                       (batch_no, source, total_count, success_count, failed_count, imported_by, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (b["batch_no"], b["source"], b["total_count"], b["success_count"],
                     b["failed_count"], b["imported_by"], b["remark"]),
                )
