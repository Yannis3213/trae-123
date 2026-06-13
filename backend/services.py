import uuid
from typing import Generator, Optional, List, Any
from datetime import datetime
from sqlalchemy.orm import Session
from litestar.connection import Request
from database import (
    SessionLocal, User, DeviationOrder, Attachment, ProcessingRecord,
    AuditNote, ExceptionReason, BatchResult
)
from schemas import (
    DeviationOrderCreate, DeviationOrderUpdate, ProcessSchema,
    BatchProcessSchema, AssignSchema
)

ROLE_PERMISSIONS = {
    "客户经理": ["create", "list_my", "view", "correct", "reassign"],
    "交易专员": ["list_pool", "view", "process", "batch_process"],
    "风控经理": ["list_all", "view", "review", "audit"],
}

STATUS_FLOW = {
    "待分派": ["已转办"],
    "已转办": ["已回访", "待分派"],
    "已回访": ["已转办", "已完结"],
}

STATUS_BY_ROLE = {
    "客户经理": ["待分派"],
    "交易专员": ["已转办"],
    "风控经理": ["已回访"],
}


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_user_by_username(db: Session, username: str):
    return db.query(User).filter(User.username == username).first()


def get_user_by_id(db: Session, user_id: int):
    return db.query(User).filter(User.id == user_id).first()


def list_users(db: Session):
    return db.query(User).all()


def generate_order_no():
    now = datetime.now()
    return f"PC{now.strftime('%Y%m')}{uuid.uuid4().hex[:6].upper()}"


def check_role_permission(role: str, action: str) -> bool:
    return action in ROLE_PERMISSIONS.get(role, [])


def can_transition(from_status: str, to_status: str) -> bool:
    allowed = STATUS_FLOW.get(from_status, [])
    return to_status in allowed


def add_processing_record(
    db: Session, order_id: int, action: str, from_status: str | None,
    to_status: str | None, operator: str, operator_role: str,
    remark: str | None = None, version_before: int | None = None,
    version_after: int | None = None, original_handler: str | None = None
):
    record = ProcessingRecord(
        deviation_order_id=order_id,
        action=action,
        from_status=from_status,
        to_status=to_status,
        operator=operator,
        operator_role=operator_role,
        remark=remark,
        version_before=version_before,
        version_after=version_after,
        original_handler=original_handler,
    )
    db.add(record)


def add_audit_note(
    db: Session, order_id: int, note_type: str, content: str,
    operator: str, operator_role: str
):
    note = AuditNote(
        deviation_order_id=order_id,
        note_type=note_type,
        content=content,
        operator=operator,
        operator_role=operator_role,
    )
    db.add(note)


def create_deviation_order(db: Session, order_data: DeviationOrderCreate, creator: User):
    if not check_role_permission(creator.role, "create"):
        raise PermissionError("当前角色无创建权限")

    if order_data.import_batch_no:
        duplicate = db.query(DeviationOrder).filter(
            DeviationOrder.import_batch_no == order_data.import_batch_no,
            DeviationOrder.electricity_account == order_data.electricity_account
        ).first()
        if duplicate:
            add_audit_note(
                db, duplicate.id, "重复回填",
                f"批次[{order_data.import_batch_no}]户号[{order_data.electricity_account}]重复提交，被拦截",
                creator.username, creator.role
            )
            db.commit()
            raise ValueError(f"批次[{order_data.import_batch_no}]该用电户号已存在，不允许重复回填")

    if order_data.ledger_ref:
        conflict = db.query(DeviationOrder).filter(
            DeviationOrder.ledger_ref == order_data.ledger_ref
        ).first()
        if conflict:
            if conflict.difference_detail != order_data.difference_detail:
                add_audit_note(
                    db, conflict.id, "线上线下冲突",
                    f"台账[{order_data.ledger_ref}]线上数据与离线台账不一致，被拦截",
                    creator.username, creator.role
                )
                db.commit()
                raise ValueError(f"台账[{order_data.ledger_ref}]存在线上线下数据冲突，请核对后再提交")

    if order_data.import_batch_no and order_data.import_source == "覆盖请求":
        existing = db.query(DeviationOrder).filter(
            DeviationOrder.import_batch_no == order_data.import_batch_no
        ).first()
        if existing:
            add_audit_note(
                db, existing.id, "覆盖请求",
                f"批次[{order_data.import_batch_no}]存在有效单据，覆盖请求被拦截",
                creator.username, creator.role
            )
            db.commit()
            raise ValueError(f"批次[{order_data.import_batch_no}]已存在有效单据，不允许直接覆盖，请先处理原单据")

    order_no = generate_order_no()
    order = DeviationOrder(
        **order_data.model_dump(),
        order_no=order_no,
        status="待分派",
        created_by=creator.username,
        created_by_role=creator.role,
    )
    db.add(order)
    db.flush()

    add_processing_record(
        db, order.id, "创建", None, "待分派",
        creator.username, creator.role, "创建偏差处理单",
        None, 1
    )

    if order_data.import_batch_no:
        add_audit_note(
            db, order.id, "创建溯源",
            f"来源: {order_data.import_source or '批量导入'}, 批次: {order_data.import_batch_no}, 台账: {order_data.ledger_ref or '-'}, 差异: {order_data.difference_detail or '-'}",
            creator.username, creator.role
        )

    db.commit()
    db.refresh(order)
    return order


def list_deviation_orders(
    db: Session, current_user: User, status: str | None = None,
    warning_level: str | None = None, keyword: str | None = None,
    skip: int = 0, limit: int = 20
):
    query = db.query(DeviationOrder)

    if current_user.role == "客户经理":
        query = query.filter(DeviationOrder.created_by == current_user.username)
    elif current_user.role == "交易专员":
        query = query.filter(DeviationOrder.status == "已转办")
    elif current_user.role == "风控经理":
        pass
    else:
        raise PermissionError("角色无访问权限")

    if status:
        query = query.filter(DeviationOrder.status == status)
    if warning_level:
        query = query.filter(DeviationOrder.warning_level == warning_level)
    if keyword:
        query = query.filter(
            (DeviationOrder.customer_name.like(f"%{keyword}%")) |
            (DeviationOrder.order_no.like(f"%{keyword}%")) |
            (DeviationOrder.electricity_account.like(f"%{keyword}%"))
        )

    total = query.count()
    items = query.order_by(DeviationOrder.created_at.desc()).offset(skip).limit(limit).all()
    return total, items


def get_deviation_order(db: Session, order_id: int, current_user: User):
    order = db.query(DeviationOrder).filter(DeviationOrder.id == order_id).first()
    if not order:
        raise ValueError("偏差处理单不存在")

    if current_user.role == "客户经理" and order.created_by != current_user.username:
        raise PermissionError("无权限查看此单据")
    if current_user.role == "交易专员" and order.status != "已转办":
        raise PermissionError("无权限查看此单据")

    return order


def assign_order(db: Session, order_id: int, assign_data: AssignSchema, current_user: User):
    if current_user.role != "客户经理":
        raise PermissionError("只有客户经理可以分派单据")

    order = db.query(DeviationOrder).filter(DeviationOrder.id == order_id).first()
    if not order:
        raise ValueError("偏差处理单不存在")

    if order.created_by != current_user.username:
        raise PermissionError("只能分派自己创建的单据")

    if order.version != assign_data.version:
        raise ValueError("版本不匹配，请刷新后重试")

    if order.status != "待分派":
        raise ValueError(f"当前状态「{order.status}」不允许分派")

    handler = get_user_by_username(db, assign_data.handler_username)
    if not handler:
        raise ValueError("处理人不存在")

    if handler.role != "交易专员":
        raise ValueError("只能分派给交易专员")

    old_status = order.status
    old_version = order.version

    order.status = "已转办"
    order.current_handler = handler.username
    order.current_handler_role = handler.role
    order.version += 1

    add_processing_record(
        db, order.id, "分派", old_status, "已转办",
        current_user.username, current_user.role, assign_data.remark,
        old_version, order.version
    )

    db.commit()
    db.refresh(order)
    return order


def process_order(db: Session, order_id: int, process_data: ProcessSchema, current_user: User):
    order = db.query(DeviationOrder).filter(DeviationOrder.id == order_id).first()
    if not order:
        raise ValueError("偏差处理单不存在")

    if order.version != process_data.version:
        raise ValueError("版本不匹配，请刷新后重试")

    if order.current_handler != current_user.username and current_user.role != "风控经理":
        raise PermissionError("您不是当前处理人")

    if current_user.role == "交易专员":
        if order.status != "已转办":
            raise ValueError(f"交易专员无法处理「{order.status}」状态的单据")

        if process_data.action == "submit_review":
            if not process_data.warning_material_complete and not order.warning_material_complete:
                add_audit_note(
                    db, order.id, "材料异常", "偏差预警材料不完整，提交被拦截",
                    current_user.username, current_user.role
                )
                order.exception_reason = "偏差预警材料不完整，需补充证据"
                order.exception_type = "材料异常"
                db.commit()
                raise ValueError("材料不完整，无法提交，请先上传偏差预警材料")

            if order.review_deadline and order.review_deadline < datetime.now():
                add_audit_note(
                    db, order.id, "时限异常", "用电复盘已超期",
                    current_user.username, current_user.role
                )
                order.exception_reason = "用电复盘已超期"
                order.exception_type = "时限异常"

            old_status = order.status
            old_version = order.version

            order.warning_material_complete = process_data.warning_material_complete if process_data.warning_material_complete is not None else order.warning_material_complete
            order.review_completed = process_data.review_completed if process_data.review_completed is not None else order.review_completed
            order.review_note = process_data.review_note if process_data.review_note is not None else order.review_note

            if process_data.review_completed:
                order.status = "已回访"
                order.current_handler = None
                order.current_handler_role = None

            order.version += 1

            add_processing_record(
                db, order.id, "用电复盘处理", old_status, order.status,
                current_user.username, current_user.role, process_data.remark,
                old_version, order.version
            )

        elif process_data.action == "return":
            old_status = order.status
            old_version = order.version

            order.status = "待分派"
            order.current_handler = None
            order.current_handler_role = None
            order.exception_reason = process_data.exception_reason or "退回补正"
            order.exception_type = "流程异常"
            order.version += 1

            add_processing_record(
                db, order.id, "退回补正", old_status, "待分派",
                current_user.username, current_user.role, process_data.remark or process_data.exception_reason,
                old_version, order.version
            )
            add_audit_note(
                db, order.id, "退回补正", process_data.exception_reason or "退回补正",
                current_user.username, current_user.role
            )

        elif process_data.action == "update_material":
            old_version = order.version
            order.warning_material_complete = process_data.warning_material_complete if process_data.warning_material_complete is not None else order.warning_material_complete
            order.version += 1

            add_processing_record(
                db, order.id, "更新材料", None, None,
                current_user.username, current_user.role, process_data.remark,
                old_version, order.version
            )

        else:
            raise ValueError(f"未知操作: {process_data.action}")

    elif current_user.role == "风控经理":
        if order.status != "已回访":
            raise ValueError(f"风控经理无法复核「{order.status}」状态的单据")

        if process_data.action == "approve":
            if not process_data.compensation_evidence_complete and not order.compensation_evidence_complete:
                add_audit_note(
                    db, order.id, "证据异常", "补偿确认证据不完整，复核被拦截",
                    current_user.username, current_user.role
                )
                raise ValueError("补偿确认证据不完整，无法通过复核")

            old_status = order.status
            old_version = order.version

            order.compensation_evidence_complete = True
            order.compensation_amount = process_data.compensation_amount if process_data.compensation_amount is not None else order.compensation_amount
            order.compensation_note = process_data.compensation_note if process_data.compensation_note is not None else order.compensation_note
            order.status = "已完结"
            order.version += 1

            add_processing_record(
                db, order.id, "复核通过", old_status, "已完结",
                current_user.username, current_user.role, process_data.remark,
                old_version, order.version
            )

        elif process_data.action == "reject":
            old_status = order.status
            old_version = order.version

            original_handler = None
            for record in reversed(order.processing_records):
                if record.action in ["用电复盘处理", "批量用电复盘处理"]:
                    original_handler = record.operator
                    break

            order.status = "已转办"
            if original_handler:
                order.current_handler = original_handler
                order.current_handler_role = "交易专员"
            order.exception_reason = process_data.exception_reason or "复核不通过，退回补正"
            order.exception_type = "流程异常"
            order.version += 1

            add_processing_record(
                db, order.id, "复核退回", old_status, "已转办",
                current_user.username, current_user.role, process_data.remark or process_data.exception_reason,
                old_version, order.version, original_handler=original_handler
            )
            add_audit_note(
                db, order.id, "复核退回",
                f"退回原处理人 {original_handler or '未知'}：{process_data.exception_reason or '复核不通过'}",
                current_user.username, current_user.role
            )
            order._reject_original_handler = original_handler

        elif process_data.action == "update_compensation":
            old_version = order.version
            order.compensation_evidence_complete = process_data.compensation_evidence_complete if process_data.compensation_evidence_complete is not None else order.compensation_evidence_complete
            order.compensation_amount = process_data.compensation_amount if process_data.compensation_amount is not None else order.compensation_amount
            order.compensation_note = process_data.compensation_note if process_data.compensation_note is not None else order.compensation_note
            order.version += 1

            add_processing_record(
                db, order.id, "更新补偿信息", None, None,
                current_user.username, current_user.role, process_data.remark,
                old_version, order.version
            )

        else:
            raise ValueError(f"未知操作: {process_data.action}")

    else:
        raise PermissionError("当前角色无处理权限")

    db.commit()
    db.refresh(order)

    action_name = process_data.action
    if action_name == "submit_review":
        action_name = "用电复盘处理"
    elif action_name == "return":
        action_name = "退回补正"
    elif action_name == "approve":
        action_name = "复核通过"
    elif action_name == "reject":
        action_name = "复核退回"
    elif action_name == "update_material":
        action_name = "更新材料"
    elif action_name == "update_compensation":
        action_name = "更新补偿信息"

    reject_handler = getattr(order, '_reject_original_handler', None)

    return {
        "order": order,
        "operation": action_name,
        "handler": order.current_handler,
        "handler_role": order.current_handler_role,
        "version": order.version,
        "exception_cleanup": {
            "had_exception": True,
            "old_exception_type": "流程异常" if action_name == "复核退回" else None,
            "old_exception_reason": None,
            "cleared": False,
            "new_exception_reason": order.exception_reason if action_name == "复核退回" else None,
        } if action_name == "复核退回" else None,
    }


def batch_process_orders(db: Session, batch_data: BatchProcessSchema, current_user: User):
    if current_user.role != "交易专员":
        raise PermissionError("只有交易专员可以批量处理")

    batch_id = f"BATCH-{uuid.uuid4().hex[:8].upper()}"
    results = []
    success_count = 0
    fail_count = 0

    for order_id in batch_data.order_ids:
        try:
            order = db.query(DeviationOrder).filter(DeviationOrder.id == order_id).first()
            if not order:
                raise ValueError("单据不存在")

            if order.status != "已转办":
                raise ValueError(f"状态为「{order.status}」，无法批量处理")

            if order.current_handler != current_user.username:
                raise ValueError("不是当前处理人")

            if batch_data.action == "submit_review":
                if not batch_data.warning_material_complete and not order.warning_material_complete:
                    raise ValueError("偏差预警材料不完整")

                if batch_data.review_completed:
                    order.warning_material_complete = batch_data.warning_material_complete if batch_data.warning_material_complete is not None else order.warning_material_complete
                    order.review_completed = True
                    order.review_note = batch_data.review_note if batch_data.review_note is not None else order.review_note
                    order.status = "已回访"
                    order.current_handler = None
                    order.current_handler_role = None
                    order.version += 1

                    add_processing_record(
                        db, order.id, "批量用电复盘处理", "已转办", "已回访",
                        current_user.username, current_user.role, batch_data.remark,
                        order.version - 1, order.version
                    )

                results.append({
                    "order_id": order.id,
                    "order_no": order.order_no,
                    "success": True,
                    "reason": None
                })
                success_count += 1

            elif batch_data.action == "return":
                order.status = "待分派"
                order.current_handler = None
                order.current_handler_role = None
                order.exception_reason = batch_data.remark or "批量退回补正"
                order.exception_type = "流程异常"
                order.version += 1

                add_processing_record(
                    db, order.id, "批量退回补正", "已转办", "待分派",
                    current_user.username, current_user.role, batch_data.remark,
                    order.version - 1, order.version
                )
                add_audit_note(
                    db, order.id, "批量退回", batch_data.remark or "批量退回补正",
                    current_user.username, current_user.role
                )

                results.append({
                    "order_id": order.id,
                    "order_no": order.order_no,
                    "success": True,
                    "reason": None
                })
                success_count += 1

            else:
                raise ValueError(f"不支持的批量操作: {batch_data.action}")

            batch_result = BatchResult(
                batch_id=batch_id,
                deviation_order_id=order.id,
                order_no=order.order_no,
                success=True,
                reason=None,
                operator=current_user.username,
                operator_role=current_user.role,
                action=batch_data.action,
            )
            db.add(batch_result)

        except Exception as e:
            fail_count += 1
            results.append({
                "order_id": order_id,
                "order_no": order.order_no if 'order' in locals() and order else f"ID{order_id}",
                "success": False,
                "reason": str(e)
            })

            batch_result = BatchResult(
                batch_id=batch_id,
                deviation_order_id=order_id if 'order' not in locals() or not order else order.id,
                order_no=order.order_no if 'order' in locals() and order else f"ID{order_id}",
                success=False,
                reason=str(e),
                operator=current_user.username,
                operator_role=current_user.role,
                action=batch_data.action,
            )
            db.add(batch_result)

    db.commit()

    return {
        "batch_id": batch_id,
        "total": len(batch_data.order_ids),
        "success_count": success_count,
        "fail_count": fail_count,
        "results": results
    }


def get_statistics(db: Session, current_user: User):
    query = db.query(DeviationOrder)

    if current_user.role == "客户经理":
        query = query.filter(DeviationOrder.created_by == current_user.username)
    elif current_user.role == "交易专员":
        query = query.filter(DeviationOrder.status == "已转办")

    total = query.count()
    pending = query.filter(DeviationOrder.status == "待分派").count()
    processing = query.filter(DeviationOrder.status.in_(["已转办"])).count()
    completed = query.filter(DeviationOrder.status == "已完结").count()
    exception = query.filter(DeviationOrder.exception_type.isnot(None)).count()

    return {
        "total": total,
        "pending": pending,
        "processing": processing,
        "completed": completed,
        "exception": exception,
    }


def list_exception_reasons(db: Session):
    return db.query(ExceptionReason).all()


def get_audit_notes(db: Session, order_id: int, current_user: User):
    order = get_deviation_order(db, order_id, current_user)
    return order.audit_notes


def get_processing_records(db: Session, order_id: int, current_user: User):
    order = get_deviation_order(db, order_id, current_user)
    return sorted(order.processing_records, key=lambda r: r.created_at)


def get_batch_result(db: Session, batch_id: str, current_user: User):
    results = db.query(BatchResult).filter(BatchResult.batch_id == batch_id).all()
    if not results:
        raise ValueError("批次不存在")

    return {
        "batch_id": batch_id,
        "total": len(results),
        "success_count": sum(1 for r in results if r.success),
        "fail_count": sum(1 for r in results if not r.success),
        "results": [
            {
                "order_id": r.deviation_order_id,
                "order_no": r.order_no,
                "success": r.success,
                "reason": r.reason,
            }
            for r in results
        ]
    }


def correct_order(db: Session, order_id: int, update_data: DeviationOrderUpdate, current_user: User):
    if current_user.role != "客户经理":
        raise PermissionError("只有客户经理可以补正")

    order = db.query(DeviationOrder).filter(DeviationOrder.id == order_id).first()
    if not order:
        raise ValueError("偏差处理单不存在")

    if order.created_by != current_user.username:
        raise PermissionError("只能补正自己创建的单据")

    if order.version != update_data.version:
        raise ValueError("版本不匹配，请刷新后重试")

    if order.status != "待分派":
        raise ValueError(f"当前状态「{order.status}」不允许补正")

    old_version = order.version
    old_exception_reason = order.exception_reason
    old_exception_type = order.exception_type
    had_exception = bool(old_exception_reason or old_exception_type)

    update_dict = update_data.model_dump(exclude_unset=True)
    update_dict.pop("version", None)

    changes = []
    for key, value in update_dict.items():
        old_value = getattr(order, key, None)
        if old_value != value:
            field_name = {
                "warning_material_complete": "偏差预警材料",
                "review_deadline": "复盘时限",
                "review_completed": "复盘完成状态",
                "review_note": "复盘说明",
                "compensation_evidence_complete": "补偿确认证据",
                "compensation_amount": "补偿金额",
                "compensation_note": "补偿说明",
                "exception_reason": "异常原因",
            }.get(key, key)
            changes.append(f"{field_name}: {old_value} → {value}")
        setattr(order, key, value)

    order.version += 1
    order.exception_type = None
    order.exception_reason = None
    exception_cleared = had_exception

    record_remark = "客户经理补正材料"
    if changes:
        record_remark += "；变更内容：" + "；".join(changes)

    add_processing_record(
        db, order.id, "补正", None, None,
        current_user.username, current_user.role, record_remark,
        old_version, order.version
    )

    if old_exception_reason:
        add_audit_note(
            db, order.id, "异常清理",
            f"客户经理补正后清理异常：原异常类型[{old_exception_type}]，原异常原因[{old_exception_reason}]",
            current_user.username, current_user.role
        )

    if update_data.exception_reason and update_data.exception_reason != old_exception_reason:
        add_audit_note(
            db, order.id, "异常更新",
            f"更新异常原因：{update_data.exception_reason}",
            current_user.username, current_user.role
        )

    db.commit()
    db.refresh(order)

    return {
        "order": order,
        "operation": "补正",
        "handler": order.current_handler,
        "handler_role": order.current_handler_role,
        "version": order.version,
        "exception_cleanup": {
            "had_exception": had_exception,
            "old_exception_type": old_exception_type,
            "old_exception_reason": old_exception_reason,
            "cleared": exception_cleared,
            "new_exception_reason": update_data.exception_reason if update_data.exception_reason and update_data.exception_reason != old_exception_reason else None,
        } if had_exception else None,
    }
