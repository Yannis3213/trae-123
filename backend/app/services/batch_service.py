import json
from datetime import datetime
from sqlalchemy.orm import Session

from app.models import DispatchOrder, Batch, BatchImportRecord, User
from app.services.dispatch_service import (
    create_dispatch,
    validate_dispatch_fields,
    validate_return_visit,
    add_audit_log,
)
from app.schemas import DispatchOrderCreate
from app.config import (
    STATUS_PENDING_SIGN,
    STATUS_ABNORMAL_RETURN,
    MAIN_STATUS_ENTERPRISE_INTERNSHIP,
    ACTION_CORRECT,
)


def generate_batch_no() -> str:
    now = datetime.now()
    return f"BATCH{now.strftime('%Y%m%d%H%M%S')}"


def import_batch_from_rows(
    db: Session,
    rows: list,
    batch_name: str,
    source: str = "import",
    user: User = None,
) -> dict:
    batch_no = generate_batch_no()
    batch = Batch(
        batch_no=batch_no,
        batch_name=batch_name,
        source=source,
        total_count=len(rows),
        success_count=0,
        failed_count=0,
        duplicate_count=0,
        created_by=user.id if user else None,
        remark=f"批量导入，共 {len(rows)} 条",
    )
    db.add(batch)
    db.commit()
    db.refresh(batch)

    success_count = 0
    failed_count = 0
    duplicate_count = 0
    failed_items = []
    duplicate_items = []

    for idx, row in enumerate(rows):
        row_num = idx + 1
        order_no = row.get("order_no", "").strip() if row.get("order_no") else ""

        record = BatchImportRecord(
            batch_id=batch.id,
            row_index=row_num,
            raw_data=json.dumps(row, ensure_ascii=False),
        )

        if not order_no:
            order_no = f"TEMP{batch.id}_{row_num}"
            row["order_no"] = order_no

        existing = db.query(DispatchOrder).filter(DispatchOrder.order_no == order_no).first()
        if existing:
            if existing.status == STATUS_ABNORMAL_RETURN:
                failed_count += 1
                failed_items.append({
                    "row": row_num,
                    "order_no": order_no,
                    "student_name": row.get("student_name", ""),
                    "category": "退回",
                    "reason": f"退回：派遣单 {order_no} 当前为异常回传状态（{existing.abnormal_reason or '无原因'}），需补正后再重新导入",
                })
                record.status = "failed"
                record.error_message = f"退回：派遣单当前为异常回传状态，{existing.abnormal_reason or '无原因'}"
                record.order_no = order_no
                db.add(record)
                continue

            expected_ver = row.get("_expected_version")
            if expected_ver is not None and existing.version != int(expected_ver):
                failed_count += 1
                failed_items.append({
                    "row": row_num,
                    "order_no": order_no,
                    "student_name": row.get("student_name", ""),
                    "category": "并发冲突",
                    "reason": f"并发冲突：派遣单 {order_no} 已被其他用户更新，当前版本 v{existing.version}，您操作的是 v{expected_ver}，请刷新后重试",
                })
                record.status = "failed"
                record.error_message = f"并发冲突：当前版本 v{existing.version}，您操作的是 v{expected_ver}"
                record.order_no = order_no
                db.add(record)
                continue

            duplicate_count += 1
            duplicate_items.append({
                "row": row_num,
                "order_no": order_no,
                "student_name": row.get("student_name", ""),
                "reason": f"派遣单号 {order_no} 已存在，重复导入被拦截",
            })
            record.status = "duplicate"
            record.error_message = f"派遣单号重复：{order_no}"
            record.order_no = order_no
            db.add(record)

            diffs = compare_dispatch_diff(existing, row)
            if diffs:
                existing.diff_note = (existing.diff_note or "") + f"\n批次 {batch.batch_no} 差异：" + "; ".join(diffs)
                existing.is_duplicate = True
                db.commit()
            continue

        errors = validate_row(row)
        if errors:
            failed_count += 1
            error_str = "；".join(errors)
            category = "缺材料"
            if "逾期" in error_str and "缺材料" not in error_str:
                category = "逾期"
            elif "逾期" in error_str and "缺材料" in error_str:
                category = "缺材料"
            failed_items.append({
                "row": row_num,
                "order_no": order_no,
                "student_name": row.get("student_name", ""),
                "category": category,
                "reason": error_str,
            })
            record.status = "failed"
            record.error_message = error_str
            record.order_no = order_no
            db.add(record)
            continue

        try:
            dispatch_data = DispatchOrderCreate(
                order_no=order_no,
                student_name=row.get("student_name", ""),
                student_id=row.get("student_id", ""),
                school_name=row.get("school_name", "阳光职业技能学校"),
                major=row.get("major", ""),
                enterprise_name=row.get("enterprise_name", ""),
                position_name=row.get("position_name", ""),
                internship_start=row.get("internship_start"),
                internship_end=row.get("internship_end"),
                return_visit_evidence=row.get("return_visit_evidence"),
                return_visit_evaluation=row.get("return_visit_evaluation"),
                source="batch_import",
            )
            dispatch = create_dispatch(db, dispatch_data, user)
            dispatch.batch_id = batch.id

            return_errors = validate_return_visit(dispatch)
            if return_errors:
                dispatch.status = STATUS_ABNORMAL_RETURN
                dispatch.abnormal_reason = "；".join(return_errors)

            db.commit()
            db.refresh(dispatch)
            record.status = "success"
            record.order_no = order_no
            success_count += 1
        except Exception as e:
            failed_count += 1
            failed_items.append({
                "row": row_num,
                "order_no": order_no,
                "student_name": row.get("student_name", ""),
                "category": "系统异常",
                "reason": f"导入异常：{str(e)}",
            })
            record.status = "failed"
            record.error_message = str(e)
            record.order_no = order_no

        db.add(record)

    batch.success_count = success_count
    batch.failed_count = failed_count
    batch.duplicate_count = duplicate_count
    batch.remark = f"批量导入完成：成功 {success_count} 条，失败 {failed_count} 条，重复 {duplicate_count} 条"
    db.commit()
    db.refresh(batch)

    return {
        "batch": batch,
        "success_count": success_count,
        "failed_count": failed_count,
        "duplicate_count": duplicate_count,
        "total_count": len(rows),
        "failed_items": failed_items,
        "duplicate_items": duplicate_items,
    }


def validate_row(row: dict) -> list:
    errors = []
    if not row.get("student_name"):
        errors.append("缺材料：学生姓名不能为空")
    if not row.get("student_id"):
        errors.append("缺材料：学号不能为空")
    if not row.get("enterprise_name"):
        errors.append("缺材料：企业名称不能为空")
    if not row.get("position_name"):
        errors.append("缺材料：岗位名称不能为空")
    if not row.get("major"):
        errors.append("缺材料：专业不能为空")

    end_date_str = row.get("internship_end")
    if end_date_str:
        try:
            from datetime import datetime
            end_date = datetime.strptime(str(end_date_str), "%Y-%m-%d")
            if end_date < datetime.utcnow():
                errors.append(f"逾期：实习结束时间 {end_date_str} 已超过当前日期，实习派遣单已过期，无法导入")
        except ValueError:
            pass

    return errors


def compare_dispatch_diff(existing: DispatchOrder, row: dict) -> list:
    diffs = []
    field_map = {
        "student_name": "学生姓名",
        "student_id": "学号",
        "school_name": "学校",
        "major": "专业",
        "enterprise_name": "企业名称",
        "position_name": "岗位名称",
        "internship_start": "实习开始时间",
        "internship_end": "实习结束时间",
    }
    for field, label in field_map.items():
        old_val = getattr(existing, field, "") or ""
        new_val = row.get(field, "") or ""
        if str(old_val) != str(new_val):
            diffs.append(f"{label}: '{old_val}' → '{new_val}'")
    return diffs


def get_batch_list(db: Session, page: int = 1, page_size: int = 20) -> tuple:
    query = db.query(Batch)
    total = query.count()
    items = query.order_by(Batch.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def get_batch_by_id(db: Session, batch_id: int) -> Batch:
    return db.query(Batch).filter(Batch.id == batch_id).first()


def get_batch_records(db: Session, batch_id: int, status: str = None) -> list:
    query = db.query(BatchImportRecord).filter(BatchImportRecord.batch_id == batch_id)
    if status:
        query = query.filter(BatchImportRecord.status == status)
    return query.order_by(BatchImportRecord.row_index).all()
