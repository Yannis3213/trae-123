from datetime import date, timedelta, datetime
from typing import Optional
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, and_

from . import models, schemas


def get_users(db: Session, role: Optional[str] = None):
    q = db.query(models.User)
    if role:
        q = q.filter(models.User.role == role)
    return q.order_by(models.User.id).all()


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()


def _resolve_responsible_filter(q, responsible: Optional[int]):
    if not responsible:
        return q
    return q.filter(or_(
        models.HarvestRecord.field_manager == responsible,
        models.HarvestRecord.agri_tech == responsible,
        models.HarvestRecord.director == responsible,
    ))


def list_harvest_records(db: Session, params: schemas.FilterParams):
    q = db.query(models.HarvestRecord).options(
        joinedload(models.HarvestRecord.field_manager_user),
        joinedload(models.HarvestRecord.agri_tech_user),
        joinedload(models.HarvestRecord.director_user),
    )
    if params.responsible:
        q = _resolve_responsible_filter(q, params.responsible)
    if params.priority:
        q = q.filter(models.HarvestRecord.priority == params.priority)
    if params.deadline_from:
        q = q.filter(models.HarvestRecord.deadline >= params.deadline_from)
    if params.deadline_to:
        q = q.filter(models.HarvestRecord.deadline <= params.deadline_to)
    if params.status:
        q = q.filter(models.HarvestRecord.status == params.status)
    if params.role:
        q = q.filter(models.HarvestRecord.current_role == params.role)
    if params.keyword:
        kw = f"%{params.keyword}%"
        q = q.filter(or_(
            models.HarvestRecord.title.like(kw),
            models.HarvestRecord.record_no.like(kw),
            models.HarvestRecord.crop_type.like(kw),
            models.HarvestRecord.field_name.like(kw),
        ))
    return q.order_by(
        models.HarvestRecord.deadline.asc(),
        models.HarvestRecord.id.desc(),
    ).all()


def get_harvest_record(db: Session, record_id: int):
    return db.query(models.HarvestRecord).options(
        joinedload(models.HarvestRecord.field_manager_user),
        joinedload(models.HarvestRecord.agri_tech_user),
        joinedload(models.HarvestRecord.director_user),
    ).filter(models.HarvestRecord.id == record_id).first()


def create_harvest_record(db: Session, data: schemas.HarvestRecordCreate):
    today_prefix = date.today().strftime("%Y%m")
    last = (
        db.query(models.HarvestRecord)
        .filter(models.HarvestRecord.record_no.like(f"HS{today_prefix}%"))
        .order_by(models.HarvestRecord.id.desc())
        .first()
    )
    seq = 1
    if last and last.record_no:
        try:
            seq = int(last.record_no[-4:]) + 1
        except ValueError:
            seq = 1
    record_no = f"HS{today_prefix}{seq:04d}"

    record = models.HarvestRecord(
        record_no=record_no,
        title=data.title,
        crop_type=data.crop_type,
        field_name=data.field_name,
        acreage=data.acreage,
        priority=data.priority,
        field_manager=data.field_manager,
        deadline=data.deadline,
        current_role="田间管理员",
        status="待签收",
    )
    if data.appointment:
        record.appointment_date = data.appointment.appointment_date
        record.appointment_time = data.appointment.appointment_time
        record.appointment_equipment = data.appointment.appointment_equipment
        record.appointment_workers = data.appointment.appointment_workers or 0
        record.appointment_notes = data.appointment.appointment_notes
    db.add(record)
    db.flush()

    fm = get_user(db, data.field_manager)
    log = models.OperationLog(
        harvest_record_id=record.id,
        operator_id=fm.id if fm else None,
        operator_name=fm.full_name if fm else "未知用户",
        operator_role=fm.role if fm else "田间管理员",
        action="发起采收记录",
        description=f"创建采收记录：{record.title}",
        evidence_urls=[],
    )
    db.add(log)
    db.commit()
    db.refresh(record)
    return record


def _apply_section_data(record: models.HarvestRecord, section: str, data):
    if not data:
        return
    if section == "appointment":
        record.appointment_date = data.appointment_date if data.appointment_date is not None else record.appointment_date
        record.appointment_time = data.appointment_time if data.appointment_time is not None else record.appointment_time
        record.appointment_equipment = data.appointment_equipment if data.appointment_equipment is not None else record.appointment_equipment
        record.appointment_workers = data.appointment_workers if data.appointment_workers is not None else record.appointment_workers
        record.appointment_notes = data.appointment_notes if data.appointment_notes is not None else record.appointment_notes
    elif section == "warehousing":
        record.grade_superior = data.grade_superior if data.grade_superior is not None else record.grade_superior
        record.grade_normal = data.grade_normal if data.grade_normal is not None else record.grade_normal
        record.grade_inferior = data.grade_inferior if data.grade_inferior is not None else record.grade_inferior
        record.warehouse_no = data.warehouse_no if data.warehouse_no is not None else record.warehouse_no
        record.warehousing_notes = data.warehousing_notes if data.warehousing_notes is not None else record.warehousing_notes
    elif section == "handover":
        record.buyer_name = data.buyer_name if data.buyer_name is not None else record.buyer_name
        record.sale_weight = data.sale_weight if data.sale_weight is not None else record.sale_weight
        record.sale_unit_price = data.sale_unit_price if data.sale_unit_price is not None else record.sale_unit_price
        record.handover_notes = data.handover_notes if data.handover_notes is not None else record.handover_notes


def update_harvest_record(db: Session, record_id: int, data: schemas.HarvestRecordUpdate, operator: Optional[models.User] = None):
    record = get_harvest_record(db, record_id)
    if not record:
        return None

    update_map = {
        "title": data.title,
        "crop_type": data.crop_type,
        "field_name": data.field_name,
        "acreage": data.acreage,
        "priority": data.priority,
        "deadline": data.deadline,
        "agri_tech": data.agri_tech,
        "director": data.director,
    }
    for k, v in update_map.items():
        if v is not None:
            setattr(record, k, v)

    _apply_section_data(record, "appointment", data.appointment)
    _apply_section_data(record, "warehousing", data.warehousing)
    _apply_section_data(record, "handover", data.handover)

    if data.evidence_urls is not None:
        new_ev = data.evidence_urls
        record.evidence_urls = list(set((record.evidence_urls or []) + new_ev))

    if operator:
        parts = []
        if data.appointment:
            parts.append("采收预约字段")
        if data.warehousing:
            parts.append("分级入库字段")
        if data.handover:
            parts.append("销售交接字段")
        if data.evidence_urls:
            parts.append(f"{len(data.evidence_urls)}条证据")
        desc_suffix = f"更新了：{'、'.join(parts) if parts else '基础信息'}"

        if record.status == "异常回传":
            unresolved_exs = (
                db.query(models.ExceptionLog)
                .filter(
                    models.ExceptionLog.harvest_record_id == record.id,
                    models.ExceptionLog.resolved.is_(False),
                )
                .all()
            )
            if unresolved_exs and data.evidence_urls:
                for ex in unresolved_exs:
                    ex.evidence_urls = list(set((ex.evidence_urls or []) + (data.evidence_urls or [])))

        db.add(models.OperationLog(
            harvest_record_id=record.id,
            operator_id=operator.id,
            operator_name=operator.full_name,
            operator_role=operator.role,
            action=f"{operator.role}补正更新",
            description=f"{operator.full_name} 对采收记录进行了补正更新（{desc_suffix}）。",
            evidence_urls=data.evidence_urls or [],
        ))

    db.commit()
    db.refresh(record)
    return record


def process_harvest_record(db: Session, record_id: int, data: schemas.ProcessRequest):
    record = get_harvest_record(db, record_id)
    if not record:
        return None

    operator = get_user(db, data.operator_id)
    op_name = operator.full_name if operator else "未知用户"
    op_role = operator.role if operator else data.role

    action = data.action
    role = data.role

    _apply_section_data(record, "appointment", data.appointment)
    _apply_section_data(record, "warehousing", data.warehousing)
    _apply_section_data(record, "handover", data.handover)

    if data.evidence_urls:
        record.evidence_urls = (record.evidence_urls or []) + data.evidence_urls

    log_desc = data.notes or ""

    if role == "田间管理员":
        if action == "submit":
            record.current_role = "农技员"
            record.status = "待签收"
            record.appointment_booked = True
            action_text = "提交至农技员处理"
        elif action == "rectify":
            action_text = "补正采收预约/分级入库信息"
        elif action == "reassign":
            if (not operator) or record.field_manager != operator.id:
                from litestar.exceptions import HTTPException
                raise HTTPException(
                    status_code=403,
                    detail="只有原田间管理员可以进行补正后重新提交"
                )
            if operator.role != "田间管理员":
                from litestar.exceptions import HTTPException
                raise HTTPException(
                    status_code=403,
                    detail="身份不匹配，请切换到田间管理员身份后再执行补正重提"
                )
            if record.status != "异常回传":
                from litestar.exceptions import HTTPException
                raise HTTPException(
                    status_code=400,
                    detail="仅异常回传状态的单据可以进行补正重提"
                )

            record.status = "待签收"
            record.current_role = "农技员"
            record.appointment_booked = True

            unresolved_exs = (
                db.query(models.ExceptionLog)
                .filter(
                    models.ExceptionLog.harvest_record_id == record.id,
                    models.ExceptionLog.resolved.is_(False),
                )
                .all()
            )
            resolution_text = (
                data.resolution
                or data.notes
                or f"田间管理员 {op_name} 已根据异常反馈完成补正并重提至农技员。"
            )
            for ex in unresolved_exs:
                ex.resolved = True
                ex.resolved_by = op_name
                ex.resolved_at = datetime.utcnow()
                ex.resolution = resolution_text
                if data.evidence_urls:
                    ex.evidence_urls = list(set((ex.evidence_urls or []) + data.evidence_urls))

            action_text = "补正后重新提交至农技员（异常已解决）"
            log_desc = (
                (resolution_text)
                + (f" 异常原因为：{'; '.join(e.reason for e in unresolved_exs)}" if unresolved_exs else "")
            )
        else:
            action_text = action

    elif role == "农技员":
        if action == "handle":
            record.agri_tech = operator.id if operator else record.agri_tech
            record.appointment_verified = True
            record.warehousing_completed = True
            record.status = "待签收"
            record.current_role = "合作社主任"
            action_text = "完成预约核验与分级入库，提交主任确认"
        elif action == "exception":
            record.status = "异常回传"
            record.current_role = "田间管理员"
            action_text = "异常回传至田间管理员"
            if data.exception_reason:
                db.add(models.ExceptionLog(
                    harvest_record_id=record.id,
                    reporter_id=operator.id if operator else None,
                    reporter_name=op_name,
                    reporter_role=op_role,
                    reason=data.exception_reason,
                    stage=data.exception_stage or "分级入库",
                    evidence_urls=data.evidence_urls or [],
                ))
        elif action == "rectify":
            action_text = "农技员补正分级入库信息"
        else:
            action_text = action

    elif role == "合作社主任":
        if action == "confirm":
            record.director = operator.id if operator else record.director
            record.warehousing_verified = True
            record.handover_completed = True
            record.handover_verified = True
            record.status = "签收完成"
            record.current_role = "合作社主任"
            action_text = "确认签收完成，流程结束"
        elif action == "review":
            record.warehousing_verified = True
            action_text = "复核分级入库信息"
        elif action == "rectify":
            action_text = "主任补正销售交接信息"
        else:
            action_text = action
    else:
        action_text = action

    db.add(models.OperationLog(
        harvest_record_id=record.id,
        operator_id=operator.id if operator else None,
        operator_name=op_name,
        operator_role=op_role,
        action=action_text,
        description=log_desc or f"{op_name} 执行操作：{action_text}",
        evidence_urls=data.evidence_urls or [],
    ))

    db.commit()
    db.refresh(record)
    return record


BULK_ALLOWED = {
    "田间管理员": {
        "submit": "待签收",
    },
    "农技员": {
        "handle": "待签收",
    },
    "合作社主任": {
        "confirm": "签收完成",
    },
}


def bulk_process_records(db: Session, data: schemas.BulkProcessRequest):
    operator = get_user(db, data.operator_id)
    if not operator:
        return [
            {
                "id": rid,
                "success": False,
                "reason": "操作员不存在",
                "record_no": None,
                "title": None,
                "before_status": None,
                "after_status": None,
                "before_role": None,
                "after_role": None,
            }
            for rid in data.ids
        ]

    op_name = operator.full_name
    op_role = operator.role

    if op_role != data.role:
        return [
            {
                "id": rid,
                "success": False,
                "reason": f"账号身份({op_role}与操作角色({data.role})不一致",
                "record_no": None,
                "title": None,
            }
            for rid in data.ids
        ]

    role = data.role
    action = data.action
    if not BULK_ALLOWED.get(role, {}).get(action):
        return [
            {
                "id": rid,
                "success": False,
                "reason": f"{role} 不支持批量操作「{action}」",
                "record_no": None,
                "title": None,
                "before_status": None,
                "after_status": None,
                "before_role": None,
                "after_role": None,
            }
            for rid in data.ids
        ]

    results = []
    for rid in data.ids:
        record = get_harvest_record(db, rid)
        if not record:
            results.append({
                "id": rid,
                "success": False,
                "reason": "记录不存在",
                "record_no": None,
                "title": None,
                "before_status": None,
                "after_status": None,
            })
            continue

        detail = {
            "id": rid,
            "record_no": record.record_no,
            "title": record.title,
            "before_status": record.status,
            "before_role": record.current_role,
        }

        if record.status == "签收完成":
            results.append({
                **detail,
                "success": False,
                "reason": "单据已签收完成，不可重复办理",
                "after_status": record.status,
                "after_role": record.current_role,
            })
            continue

        if record.current_role != role:
            results.append({
                **detail,
                "success": False,
                "reason": f"当前办理角色为「{record.current_role}」，无需{role}办理",
                "after_status": record.status,
                "after_role": record.current_role,
            })
            continue

        if record.status != "待签收" and not (role == "田间管理员" and record.status == "异常回传" and action == "submit"):
            if record.status != "待签收":
                results.append({
                    **detail,
                    "success": False,
                    "reason": f"当前状态为「{record.status}」，不支持批量{action}",
                    "after_status": record.status,
                    "after_role": record.current_role,
                })
                continue

        prev_status = record.status
        prev_role = record.current_role

        is_exception_reassign = (
            role == "田间管理员"
            and action == "submit"
            and record.status == "异常回传"
        )

        exception_count = 0
        resolution_text = None
        exception_reasons = []

        if is_exception_reassign:
            if record.field_manager != operator.id:
                results.append({
                    **detail,
                    "success": False,
                    "reason": "只有原田间管理员可以对异常回传单补正重提",
                    "after_status": record.status,
                    "after_role": record.current_role,
                })
                continue
            if not (data.evidence_urls or data.resolution or data.notes):
                results.append({
                    **detail,
                    "success": False,
                    "reason": "异常回传单补正重提必须提供补正证据、处理说明或备注",
                    "after_status": record.status,
                    "after_role": record.current_role,
                })
                continue

            if data.evidence_urls:
                record.evidence_urls = list(set((record.evidence_urls or []) + data.evidence_urls))

            record.status = "待签收"
            record.current_role = "农技员"
            record.appointment_booked = True
            action_text = "批量补正后重新提交至农技员（异常已解决）"

            unresolved_exceptions = (
                db.query(models.ExceptionLog)
                .filter(
                    models.ExceptionLog.harvest_record_id == record.id,
                    models.ExceptionLog.resolved.is_(False),
                )
                .all()
            )
            resolution_text = data.resolution or data.notes or "批量补正后已重新提交"
            for exc in unresolved_exceptions:
                exc.resolved = True
                exc.resolved_by = op_name
                exc.resolved_at = datetime.utcnow()
                exc.resolution = resolution_text
                if data.evidence_urls:
                    exc.evidence_urls = list(set((exc.evidence_urls or []) + data.evidence_urls))

            reason_summary = "；".join([e.reason for e in unresolved_exceptions]) or "-"
            desc = (
                f"批量操作：异常回传单 {record.record_no} "
                f"由异常回传（田间管理员） → 待签收（农技员）\n"
                f"异常原因：{reason_summary}\n"
                f"处理结果：{resolution_text}"
            )
            if data.notes:
                desc = f"{desc}\n备注：{data.notes}"
            exception_count = len(unresolved_exceptions)
            exception_reasons = [e.reason for e in unresolved_exceptions]

        elif role == "田间管理员" and action == "submit":
            if data.evidence_urls:
                record.evidence_urls = list(set((record.evidence_urls or []) + data.evidence_urls))
            record.current_role = "农技员"
            record.status = "待签收"
            record.appointment_booked = True
            action_text = "批量提交至农技员处理"
            desc = f"批量操作：将{record.record_no} 由{prev_status}（{prev_role}） → 待签收（农技员）"

        elif role == "农技员" and action == "handle":
            if data.evidence_urls:
                record.evidence_urls = list(set((record.evidence_urls or []) + data.evidence_urls))
            record.agri_tech = operator.id
            record.appointment_verified = True
            record.warehousing_completed = True
            record.status = "待签收"
            record.current_role = "合作社主任"
            action_text = "批量完成处理，提交主任确认"
            desc = f"批量操作：将{record.record_no} 由{prev_status}（{prev_role}） → 待签收（合作社主任）"

        elif role == "合作社主任" and action == "confirm":
            if data.evidence_urls:
                record.evidence_urls = list(set((record.evidence_urls or []) + data.evidence_urls))
            record.director = operator.id
            record.warehousing_verified = True
            record.handover_completed = True
            record.handover_verified = True
            record.status = "签收完成"
            record.current_role = "合作社主任"
            action_text = "批量确认签收完成"
            desc = f"批量操作：将{record.record_no} 由{prev_status}（{prev_role}） → 签收完成"
        else:
            results.append({
                **detail,
                "success": False,
                "reason": f"不支持的批量操作「{action}」",
                "after_status": record.status,
                "after_role": record.current_role,
            })
            continue

        if data.notes and not is_exception_reassign:
            desc = f"{desc}\n备注：{data.notes}"

        db.add(models.OperationLog(
            harvest_record_id=record.id,
            operator_id=operator.id,
            operator_name=op_name,
            operator_role=op_role,
            action=action_text,
            description=desc,
            evidence_urls=data.evidence_urls or [],
            resolution=resolution_text,
            exception_resolved_count=exception_count,
        ))

        result_item = {
            **detail,
            "success": True,
            "reason": "办理成功",
            "after_status": record.status,
            "after_role": record.current_role,
            "before_status": prev_status,
            "before_role": prev_role,
            "type": "exception" if is_exception_reassign else "normal",
            "evidence_urls": data.evidence_urls or [],
            "resolution": resolution_text,
            "exception_resolved_count": exception_count,
            "exception_reasons": exception_reasons,
        }
        results.append(result_item)

    db.commit()
    return results


def get_operation_logs(db: Session, record_id: int):
    return (
        db.query(models.OperationLog)
        .filter(models.OperationLog.harvest_record_id == record_id)
        .order_by(models.OperationLog.created_at.desc())
        .all()
    )


def get_exception_logs(db: Session, record_id: int):
    return (
        db.query(models.ExceptionLog)
        .filter(models.ExceptionLog.harvest_record_id == record_id)
        .order_by(models.ExceptionLog.created_at.desc())
        .all()
    )


def get_all_operation_logs(db: Session, limit: int = 100):
    return (
        db.query(models.OperationLog)
        .order_by(models.OperationLog.created_at.desc())
        .limit(limit)
        .all()
    )


def compute_statistics(db: Session, today: Optional[date] = None):
    today = today or date.today()
    upcoming_end = today + timedelta(days=7)

    total_q = db.query(models.HarvestRecord)
    total = total_q.count()
    pending = total_q.filter(models.HarvestRecord.status == "待签收").count()
    exception = total_q.filter(models.HarvestRecord.status == "异常回传").count()
    completed = total_q.filter(models.HarvestRecord.status == "签收完成").count()
    overdue = total_q.filter(
        and_(models.HarvestRecord.deadline < today, models.HarvestRecord.status != "签收完成")
    ).count()
    upcoming = total_q.filter(
        and_(
            models.HarvestRecord.deadline >= today,
            models.HarvestRecord.deadline <= upcoming_end,
            models.HarvestRecord.status != "签收完成",
        )
    ).count()

    by_priority = {}
    for p, c in db.query(models.HarvestRecord.priority, models.User.id).join(
        models.User, models.HarvestRecord.field_manager == models.User.id, isouter=True
    ).with_entities(
        models.HarvestRecord.priority, models.HarvestRecord.id
    ).all():
        key = p or "未设置"
        by_priority[key] = by_priority.get(key, 0) + 1

    by_crop = {}
    for row in db.query(models.HarvestRecord.crop_type).all():
        key = row.crop_type or "其他"
        by_crop[key] = by_crop.get(key, 0) + 1

    by_status = {"待签收": pending, "异常回传": exception, "签收完成": completed}

    return schemas.StatisticsOut(
        total=total,
        pending=pending,
        exception=exception,
        completed=completed,
        overdue=overdue,
        upcoming=upcoming,
        by_priority=by_priority,
        by_crop=by_crop,
        by_status=by_status,
    )
