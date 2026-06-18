from datetime import datetime, timezone, timedelta
from typing import Optional, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, func

from . import models, schemas, auth
from .models import (
    OrderStatusEnum, PriorityEnum, WarningLevelEnum, RoleEnum
)


STAGE_REPORT = "report"
STAGE_DISPATCH = "dispatch"
STAGE_VISIT = "visit"
STAGE_REVIEW = "review"


def generate_order_no(db: Session) -> str:
    now = datetime.now()
    prefix = f"WX{now.strftime('%Y%m%d')}"
    last = db.query(models.RepairOrder).filter(
        models.RepairOrder.order_no.like(f"{prefix}%")
    ).order_by(models.RepairOrder.order_no.desc()).first()
    if last and last.order_no:
        try:
            seq = int(last.order_no[-4:]) + 1
        except (ValueError, IndexError):
            seq = 1
    else:
        seq = 1
    return f"{prefix}{seq:04d}"


def calc_warning_level(deadline: Optional[datetime]) -> Tuple[WarningLevelEnum, bool]:
    if not deadline:
        return WarningLevelEnum.NORMAL, False
    now = datetime.now(timezone.utc)
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    is_overdue = now > deadline
    if is_overdue:
        return WarningLevelEnum.OVERDUE, True
    delta = deadline - now
    if delta <= timedelta(hours=24):
        return WarningLevelEnum.APPROACHING, False
    return WarningLevelEnum.NORMAL, False


def add_operation_log(
    db: Session,
    order_id: int,
    operator_id: int,
    operation: str,
    stage: Optional[str] = None,
    old_status: Optional[str] = None,
    new_status: Optional[str] = None,
    detail: Optional[str] = None
):
    log = models.OperationLog(
        order_id=order_id,
        operator_id=operator_id,
        operation=operation,
        stage=stage,
        old_status=old_status,
        new_status=new_status,
        detail=detail
    )
    db.add(log)


def get_editable_flags(order: models.RepairOrder, user: models.User) -> dict:
    flags = {
        "report_editable": False,
        "dispatch_editable": False,
        "visit_editable": False,
        "review_editable": False,
    }
    status = order.status
    role = user.role

    if role == RoleEnum.WINDOW_STAFF:
        if status in [OrderStatusEnum.DRAFT, OrderStatusEnum.RETURNED]:
            flags["report_editable"] = True
        if status in [OrderStatusEnum.REPAIR_COMPLETED, OrderStatusEnum.RETURNED]:
            flags["visit_editable"] = True

    elif role == RoleEnum.METER_SUPERVISOR:
        if status in [
            OrderStatusEnum.PENDING_DISPATCH,
            OrderStatusEnum.DISPATCHED,
            OrderStatusEnum.REPAIRING,
            OrderStatusEnum.RETURNED
        ]:
            flags["dispatch_editable"] = True

    elif role == RoleEnum.BUSINESS_MANAGER:
        if status == OrderStatusEnum.PENDING_REVIEW:
            flags["review_editable"] = True
        if status in [
            OrderStatusEnum.PENDING_DISPATCH,
            OrderStatusEnum.DISPATCHED,
            OrderStatusEnum.REPAIRING,
            OrderStatusEnum.REPAIR_COMPLETED,
            OrderStatusEnum.VISIT_COMPLETED
        ]:
            flags["dispatch_editable"] = True
            flags["visit_editable"] = True
            flags["report_editable"] = True

    return flags


def order_to_detail(
    db: Session,
    order: models.RepairOrder,
    user: models.User
) -> schemas.RepairOrderDetailResponse:
    warning_level, is_overdue = calc_warning_level(order.deadline)

    flags = get_editable_flags(order, user)

    report = schemas.ReportSection(
        report_source=order.report_source,
        user_name=order.user_name,
        user_phone=order.user_phone,
        user_address=order.user_address,
        leak_type=order.leak_type,
        leak_location=order.leak_location,
        report_desc=order.report_desc,
        report_time=order.report_time,
    )
    dispatch = schemas.DispatchSection(
        assigned_to_id=order.assigned_to_id,
        dispatch_note=order.dispatch_note,
        repair_team=order.repair_team,
        repair_start_time=order.repair_start_time,
        repair_end_time=order.repair_end_time,
        repair_result=order.repair_result,
        repair_materials=order.repair_materials,
        repair_cost=order.repair_cost,
    )
    visit = schemas.VisitSection(
        visit_result=order.visit_result,
        visit_remark=order.visit_remark,
        visited_at=order.visited_at,
        user_satisfaction=order.user_satisfaction,
    )

    evidences = [
        schemas.EvidenceResponse.model_validate(e) for e in order.evidences
    ]

    op_logs = []
    for log in order.operation_logs:
        log_resp = schemas.OperationLogResponse.model_validate(log)
        log_resp.operator_name = log.operator.full_name if log.operator else None
        op_logs.append(log_resp)
    op_logs.sort(key=lambda x: x.created_at or datetime.min, reverse=True)

    return schemas.RepairOrderDetailResponse(
        id=order.id,
        order_no=order.order_no,
        status=order.status,
        priority=order.priority,
        warning_level=warning_level,
        deadline=order.deadline,
        created_at=order.created_at,
        updated_at=order.updated_at,
        archived_at=order.archived_at,
        version=order.version,
        abnormal_reason=order.abnormal_reason,
        return_reason=order.return_reason,
        report=report,
        dispatch=dispatch,
        visit=visit,
        review_note=order.review_note,
        reviewed_at=order.reviewed_at,
        **flags,
        created_by=schemas.UserResponse.model_validate(order.created_by) if order.created_by else None,
        assigned_to=schemas.UserResponse.model_validate(order.assigned_to) if order.assigned_to else None,
        evidences=evidences,
        operation_logs=op_logs,
        is_overdue=is_overdue,
    )


def order_to_list_item(order: models.RepairOrder) -> schemas.RepairOrderListResponse:
    warning_level, is_overdue = calc_warning_level(order.deadline)
    return schemas.RepairOrderListResponse(
        id=order.id,
        order_no=order.order_no,
        status=order.status,
        priority=order.priority,
        warning_level=warning_level,
        user_name=order.user_name,
        user_address=order.user_address,
        user_phone=order.user_phone,
        leak_type=order.leak_type,
        deadline=order.deadline,
        created_at=order.created_at,
        updated_at=order.updated_at,
        created_by_name=order.created_by.full_name if order.created_by else None,
        assigned_to_name=order.assigned_to.full_name if order.assigned_to else None,
        is_overdue=is_overdue,
    )


def create_order(
    db: Session,
    data: schemas.RepairOrderCreate,
    user: models.User
) -> schemas.RepairOrderDetailResponse:
    report = data.report

    order = models.RepairOrder(
        order_no=generate_order_no(db),
        status=OrderStatusEnum.DRAFT,
        priority=data.priority,
        deadline=data.deadline,
        created_by_id=user.id,
        abnormal_reason=data.abnormal_reason,
        return_reason=data.return_reason,
        report_source=report.report_source,
        user_name=report.user_name or "",
        user_phone=report.user_phone or "",
        user_address=report.user_address or "",
        leak_type=report.leak_type,
        leak_location=report.leak_location,
        report_desc=report.report_desc,
        report_time=report.report_time or datetime.now(timezone.utc),
    )
    db.add(order)
    db.flush()

    for ev in (data.evidences or []):
        evidence = models.Evidence(
            order_id=order.id,
            evidence_type=ev.evidence_type,
            file_name=ev.file_name,
            file_url=ev.file_url,
            description=ev.description,
            stage=STAGE_REPORT,
            uploaded_by=user.id,
        )
        db.add(evidence)

    add_operation_log(
        db, order.id, user.id,
        operation="创建工单", stage=STAGE_REPORT,
        old_status=None, new_status=OrderStatusEnum.DRAFT.value,
        detail="窗口人员录入报漏报修信息"
    )
    db.commit()
    db.refresh(order)
    return order_to_detail(db, order, user)


def _apply_report_section(order: models.RepairOrder, report: schemas.ReportSection):
    for field in report.model_fields_set:
        val = getattr(report, field)
        setattr(order, field, val)


def _apply_dispatch_section(order: models.RepairOrder, dispatch: schemas.DispatchSection):
    for field in dispatch.model_fields_set:
        val = getattr(dispatch, field)
        setattr(order, field, val)


def _apply_visit_section(order: models.RepairOrder, visit: schemas.VisitSection):
    for field in visit.model_fields_set:
        val = getattr(visit, field)
        setattr(order, field, val)


def validate_report_required(order: models.RepairOrder) -> Optional[str]:
    missing = []
    if not order.user_name:
        missing.append("用户姓名")
    if not order.user_phone:
        missing.append("联系电话")
    if not order.user_address:
        missing.append("用户地址")
    if not order.report_desc:
        missing.append("报修描述")
    if missing:
        return "缺少必填信息：" + "、".join(missing)
    return None


def validate_dispatch_required(order: models.RepairOrder) -> Optional[str]:
    missing = []
    if not order.assigned_to_id:
        missing.append("派单责任人")
    if not order.repair_team:
        missing.append("抢修班组")
    if not order.repair_result:
        missing.append("抢修结果")
    if missing:
        return "缺少必填信息：" + "、".join(missing)
    return None


def validate_visit_required(order: models.RepairOrder) -> Optional[str]:
    missing = []
    if not order.visit_result:
        missing.append("回访结果")
    if order.user_satisfaction is None:
        missing.append("用户满意度")
    if missing:
        return "缺少必填信息：" + "、".join(missing)
    return None


def update_order(
    db: Session,
    order_id: int,
    data: schemas.RepairOrderUpdate,
    user: models.User,
    expected_version: Optional[int] = None,
) -> Tuple[Optional[schemas.RepairOrderDetailResponse], Optional[str]]:
    order = db.query(models.RepairOrder).filter(
        models.RepairOrder.id == order_id
    ).first()
    if not order:
        return None, "工单不存在"

    if expected_version is not None and order.version != expected_version:
        return None, "CONFLICT:工单已被他人修改，请刷新后重试"

    old_status = order.status.value
    flags = get_editable_flags(order, user)

    if data.report:
        if not flags["report_editable"]:
            return None, "当前状态或角色无权限修改报漏报修信息"
        _apply_report_section(order, data.report)
        add_operation_log(
            db, order.id, user.id, "修改报漏信息",
            stage=STAGE_REPORT, detail="更新报漏报修字段"
        )

    if data.dispatch:
        if not flags["dispatch_editable"]:
            return None, "当前状态或角色无权限修改抢修派单信息"
        _apply_dispatch_section(order, data.dispatch)
        if not order.dispatched_at and data.dispatch.assigned_to_id:
            order.dispatched_at = datetime.now(timezone.utc)
        add_operation_log(
            db, order.id, user.id, "修改派单信息",
            stage=STAGE_DISPATCH, detail="更新抢修派单字段"
        )

    if data.visit:
        if not flags["visit_editable"]:
            return None, "当前状态或角色无权限修改用户回访信息"
        _apply_visit_section(order, data.visit)
        add_operation_log(
            db, order.id, user.id, "修改回访信息",
            stage=STAGE_VISIT, detail="更新用户回访字段"
        )

    if data.review_note is not None:
        order.review_note = data.review_note

    if data.priority is not None:
        order.priority = data.priority
    if data.deadline is not None:
        order.deadline = data.deadline
    if data.abnormal_reason is not None:
        order.abnormal_reason = data.abnormal_reason
    if data.return_reason is not None:
        order.return_reason = data.return_reason

    if data.evidences:
        for ev in data.evidences:
            evidence = models.Evidence(
                order_id=order.id,
                evidence_type=ev.evidence_type,
                file_name=ev.file_name,
                file_url=ev.file_url,
                description=ev.description,
                stage=ev.stage or STAGE_REPORT,
                uploaded_by=user.id,
            )
            db.add(evidence)

    if data.status and data.status != order.status:
        transition_ok, err_msg = check_status_transition(
            order, data.status, user, flags
        )
        if not transition_ok:
            return None, err_msg or "状态流转不合法"
        order.status = data.status
        add_operation_log(
            db, order.id, user.id, "状态变更",
            stage=resolve_stage(data.status),
            old_status=old_status, new_status=data.status.value,
            detail=err_msg or f"从{old_status}变更为{data.status.value}"
        )

    order.version = (order.version or 1) + 1

    db.commit()
    db.refresh(order)
    return order_to_detail(db, order, user), None


def resolve_stage(status: OrderStatusEnum) -> str:
    if status in [OrderStatusEnum.DRAFT, OrderStatusEnum.PENDING_DISPATCH]:
        return STAGE_REPORT
    if status in [
        OrderStatusEnum.DISPATCHED,
        OrderStatusEnum.REPAIRING,
        OrderStatusEnum.REPAIR_COMPLETED
    ]:
        return STAGE_DISPATCH
    if status in [OrderStatusEnum.VISIT_COMPLETED, OrderStatusEnum.PENDING_REVIEW]:
        return STAGE_VISIT
    if status in [OrderStatusEnum.ARCHIVED, OrderStatusEnum.RETURNED]:
        return STAGE_REVIEW
    return STAGE_REPORT


def check_status_transition(
    order: models.RepairOrder,
    target: OrderStatusEnum,
    user: models.User,
    flags: dict
) -> Tuple[bool, Optional[str]]:
    current = order.status
    role = user.role

    if target == OrderStatusEnum.PENDING_DISPATCH:
        if current not in [OrderStatusEnum.DRAFT, OrderStatusEnum.RETURNED]:
            return False, f"当前状态{current.value}不能提交待派单"
        if role != RoleEnum.WINDOW_STAFF and role != RoleEnum.BUSINESS_MANAGER:
            return False, "只有窗口人员或营业经理可提交派单"
        err = validate_report_required(order)
        if err:
            return False, err
        return True, None

    if target == OrderStatusEnum.DISPATCHED:
        if current not in [
            OrderStatusEnum.PENDING_DISPATCH,
            OrderStatusEnum.RETURNED,
            OrderStatusEnum.REPAIRING
        ]:
            return False, f"当前状态{current.value}不能标记已派单"
        if role not in [RoleEnum.METER_SUPERVISOR, RoleEnum.BUSINESS_MANAGER]:
            return False, "只有抄表主管或营业经理可派单"
        if not order.assigned_to_id:
            return False, "请先指定责任人"
        return True, None

    if target == OrderStatusEnum.REPAIRING:
        if current not in [OrderStatusEnum.DISPATCHED, OrderStatusEnum.RETURNED]:
            return False, f"当前状态{current.value}不能开始抢修"
        return True, None

    if target == OrderStatusEnum.REPAIR_COMPLETED:
        if current != OrderStatusEnum.REPAIRING:
            return False, f"当前状态{current.value}不能标记抢修完成"
        err = validate_dispatch_required(order)
        if err:
            return False, err
        return True, None

    if target == OrderStatusEnum.VISIT_COMPLETED:
        if current != OrderStatusEnum.REPAIR_COMPLETED:
            return False, f"当前状态{current.value}不能标记回访完成"
        if role not in [RoleEnum.WINDOW_STAFF, RoleEnum.BUSINESS_MANAGER]:
            return False, "只有窗口人员或营业经理可回访"
        err = validate_visit_required(order)
        if err:
            return False, err
        return True, None

    if target == OrderStatusEnum.PENDING_REVIEW:
        if current != OrderStatusEnum.VISIT_COMPLETED:
            return False, f"当前状态{current.value}不能提交复核"
        return True, None

    if target == OrderStatusEnum.RETURNED:
        if role != RoleEnum.BUSINESS_MANAGER:
            return False, "只有营业经理可退回工单"
        if current not in [
            OrderStatusEnum.PENDING_REVIEW,
            OrderStatusEnum.VISIT_COMPLETED,
            OrderStatusEnum.REPAIR_COMPLETED
        ]:
            return False, f"当前状态{current.value}不能退回"
        return True, None

    if target == OrderStatusEnum.ARCHIVED:
        if role != RoleEnum.BUSINESS_MANAGER:
            return False, "只有营业经理可归档"
        if current != OrderStatusEnum.PENDING_REVIEW:
            return False, f"当前状态{current.value}不能归档"
        order.archived_at = datetime.now(timezone.utc)
        order.reviewed_at = datetime.now(timezone.utc)
        return True, None

    return False, f"未知的目标状态{target.value}"


def query_orders(
    db: Session,
    query: schemas.RepairOrderQuery,
    user: models.User
) -> schemas.RepairOrderListWithCount:
    q = db.query(models.RepairOrder)

    if query.role_queue:
        q = _apply_role_queue(q, query.role_queue, user)

    if query.status:
        q = q.filter(models.RepairOrder.status.in_(query.status))
    if query.priority:
        q = q.filter(models.RepairOrder.priority.in_(query.priority))
    if query.assigned_to_id:
        q = q.filter(models.RepairOrder.assigned_to_id == query.assigned_to_id)
    if query.created_by_id:
        q = q.filter(models.RepairOrder.created_by_id == query.created_by_id)
    if query.keyword:
        kw = f"%{query.keyword}%"
        q = q.filter(or_(
            models.RepairOrder.order_no.like(kw),
            models.RepairOrder.user_name.like(kw),
            models.RepairOrder.user_phone.like(kw),
            models.RepairOrder.user_address.like(kw),
            models.RepairOrder.leak_type.like(kw),
        ))
    if query.date_from:
        q = q.filter(models.RepairOrder.created_at >= query.date_from)
    if query.date_to:
        q = q.filter(models.RepairOrder.created_at <= query.date_to)
    if query.deadline_from:
        q = q.filter(models.RepairOrder.deadline >= query.deadline_from)
    if query.deadline_to:
        q = q.filter(models.RepairOrder.deadline <= query.deadline_to)

    q = q.order_by(
        models.RepairOrder.priority.desc(),
        models.RepairOrder.created_at.desc()
    )

    if query.warning_level:
        all_items = q.all()
        filtered = []
        for item in all_items:
            wl, _ = calc_warning_level(item.deadline)
            if wl.value in [w.value for w in query.warning_level]:
                filtered.append(item)
        total = len(filtered)
        offset = (query.page - 1) * query.page_size
        page_items = filtered[offset:offset + query.page_size]
        return schemas.RepairOrderListWithCount(
            total=total,
            items=[order_to_list_item(it) for it in page_items]
        )

    total = q.count()
    offset = (query.page - 1) * query.page_size
    items = q.offset(offset).limit(query.page_size).all()

    return schemas.RepairOrderListWithCount(
        total=total,
        items=[order_to_list_item(it) for it in items]
    )


def _apply_role_queue(q, queue_name: str, user: models.User):
    if queue_name == "window":
        return q.filter(
            models.RepairOrder.status.in_([
                OrderStatusEnum.DRAFT,
                OrderStatusEnum.RETURNED,
                OrderStatusEnum.REPAIR_COMPLETED,
                OrderStatusEnum.VISIT_COMPLETED,
            ])
        )
    if queue_name == "meter":
        return q.filter(
            models.RepairOrder.status.in_([
                OrderStatusEnum.PENDING_DISPATCH,
                OrderStatusEnum.DISPATCHED,
                OrderStatusEnum.REPAIRING,
                OrderStatusEnum.RETURNED,
            ])
        )
    if queue_name == "manager":
        return q.filter(
            models.RepairOrder.status.in_([
                OrderStatusEnum.PENDING_REVIEW,
                OrderStatusEnum.RETURNED,
                OrderStatusEnum.ARCHIVED,
            ])
        )
    if queue_name == "my":
        return q.filter(
            or_(
                models.RepairOrder.assigned_to_id == user.id,
                models.RepairOrder.created_by_id == user.id,
            )
        )
    return q


def get_order_detail(
    db: Session, order_id: int, user: models.User
) -> Optional[schemas.RepairOrderDetailResponse]:
    order = db.query(models.RepairOrder).filter(
        models.RepairOrder.id == order_id
    ).first()
    if not order:
        return None
    return order_to_detail(db, order, user)


def get_dashboard_stats(
    db: Session, user: models.User
) -> schemas.DashboardStats:
    now = datetime.now(timezone.utc)
    approaching_cutoff = now + timedelta(hours=24)

    all_orders = db.query(models.RepairOrder)

    total = all_orders.count()
    draft = all_orders.filter(
        models.RepairOrder.status == OrderStatusEnum.DRAFT
    ).count()
    pending_review = all_orders.filter(
        models.RepairOrder.status == OrderStatusEnum.PENDING_REVIEW
    ).count()
    archived = all_orders.filter(
        models.RepairOrder.status == OrderStatusEnum.ARCHIVED
    ).count()

    overdue = all_orders.filter(
        models.RepairOrder.deadline.isnot(None),
        models.RepairOrder.deadline < now,
        models.RepairOrder.status != OrderStatusEnum.ARCHIVED,
    ).count()

    approaching = all_orders.filter(
        models.RepairOrder.deadline.isnot(None),
        models.RepairOrder.deadline >= now,
        models.RepairOrder.deadline <= approaching_cutoff,
        models.RepairOrder.status != OrderStatusEnum.ARCHIVED,
    ).count()

    my_queue = all_orders.filter(
        or_(
            models.RepairOrder.assigned_to_id == user.id,
            models.RepairOrder.created_by_id == user.id,
        ),
        models.RepairOrder.status != OrderStatusEnum.ARCHIVED,
    ).count()

    by_priority = dict(db.query(
        models.RepairOrder.priority,
        func.count(models.RepairOrder.id)
    ).group_by(models.RepairOrder.priority).all())

    by_status = dict(db.query(
        models.RepairOrder.status,
        func.count(models.RepairOrder.id)
    ).group_by(models.RepairOrder.status).all())

    return schemas.DashboardStats(
        total_count=total,
        draft_count=draft,
        pending_review_count=pending_review,
        archived_count=archived,
        overdue_count=overdue,
        approaching_count=approaching,
        my_queue_count=my_queue,
        by_priority={k.value: v for k, v in by_priority.items()},
        by_status={k.value: v for k, v in by_status.items()},
    )


def list_users(db: Session) -> List[schemas.UserResponse]:
    users = db.query(models.User).filter(models.User.is_active == True).all()
    return [schemas.UserResponse.model_validate(u) for u in users]


def batch_process(
    db: Session,
    action_data: schemas.BatchAction,
    user: models.User
) -> schemas.BatchResult:
    results = []
    success_count = 0
    failed_count = 0

    for oid in action_data.order_ids:
        err = None
        err_type = None

        if action_data.action == "submit_review":
            data = schemas.RepairOrderUpdate(
                status=OrderStatusEnum.PENDING_REVIEW
            )
            _, err = update_order(db, oid, data, user)

        elif action_data.action == "archive":
            data = schemas.RepairOrderUpdate(status=OrderStatusEnum.ARCHIVED)
            if action_data.payload and action_data.payload.get("review_note"):
                data.review_note = action_data.payload["review_note"]
            _, err = update_order(db, oid, data, user)

        elif action_data.action == "return":
            data = schemas.RepairOrderUpdate(status=OrderStatusEnum.RETURNED)
            if action_data.payload and action_data.payload.get("return_reason"):
                data.return_reason = action_data.payload["return_reason"]
                data.abnormal_reason = action_data.payload.get("abnormal_reason")
            _, err = update_order(db, oid, data, user)

        elif action_data.action == "assign":
            payload = action_data.payload or {}
            data = schemas.RepairOrderUpdate(
                status=OrderStatusEnum.DISPATCHED,
                dispatch=schemas.DispatchSection(
                    assigned_to_id=payload.get("assigned_to_id"),
                    repair_team=payload.get("repair_team"),
                    dispatch_note=payload.get("dispatch_note"),
                )
            )
            _, err = update_order(db, oid, data, user)

        elif action_data.action == "update_priority":
            payload = action_data.payload or {}
            priority_val = payload.get("priority")
            if priority_val:
                data = schemas.RepairOrderUpdate(
                    priority=PriorityEnum(priority_val)
                )
                _, err = update_order(db, oid, data, user)
            else:
                err = "未指定优先级"

        elif action_data.action == "mark_overdue_complete":
            data = schemas.RepairOrderUpdate(
                status=OrderStatusEnum.REPAIR_COMPLETED,
                dispatch=schemas.DispatchSection(
                    repair_result="逾期补录完成",
                )
            )
            _, err = update_order(db, oid, data, user)

        else:
            err = f"未知的批量操作: {action_data.action}"

        if err:
            failed_count += 1
            err_type = _classify_error(err)
        else:
            success_count += 1

        results.append(schemas.BatchResultItem(
            order_id=oid,
            success=(err is None),
            error=err,
            error_type=err_type,
        ))

    return schemas.BatchResult(
        total=len(action_data.order_ids),
        success_count=success_count,
        failed_count=failed_count,
        results=results,
    )


def _classify_error(err: str) -> str:
    if "缺少必填" in err:
        return "missing_materials"
    if "逾期" in err or "截止" in err or "过期" in err:
        return "overdue"
    if "退回" in err or "已退回" in err:
        return "returned"
    if "CONFLICT" in err or "冲突" in err or "他人修改" in err:
        return "conflict"
    return "other"
