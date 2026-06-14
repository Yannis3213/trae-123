import datetime
from typing import List, Optional, Tuple, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

from .models import (
    EquipmentBorrowOrder, OrderStatus, RoleEnum, User, ProcessingRecord,
    Attachment, AuditNote, Reservation, Equipment, LossRecord, WarningLevel
)
from .schemas import (
    OrderCreate, OrderProcessReq, BatchProcessReq, BatchProcessResult,
    WarningQueueItem, DashboardStats
)
from .auth import AuthUser


ROLE_STATUS_ACTION_MAP = {
    RoleEnum.RECRUITER: {
        OrderStatus.RETURNED: ["resubmit"],
        OrderStatus.DRAFT: ["cancel"],
        OrderStatus.PENDING_ACCEPT: ["cancel"],
    },
    RoleEnum.ACADEMIC_DIRECTOR: {
        OrderStatus.PENDING_ACCEPT: ["accept", "return_rectify", "reject"],
        OrderStatus.ACCEPTED: ["confirm_use"],
        OrderStatus.IN_USE: ["register_return"],
        OrderStatus.RETURNED: [],
    },
    RoleEnum.SCHOOL_LEADER: {
        OrderStatus.PENDING_ACCEPTANCE: ["acceptance_pass", "acceptance_return"],
    },
}

ACTION_LABEL_MAP = {
    "accept": "接单通过",
    "return_rectify": "退回补正",
    "reject": "拒绝申请",
    "confirm_use": "确认取用",
    "register_return": "归还登记",
    "acceptance_pass": "验收通过",
    "acceptance_return": "验收退回",
    "resubmit": "补正重提",
    "cancel": "撤销申请",
}


def compute_order_permissions(order: EquipmentBorrowOrder, user: AuthUser) -> Tuple[bool, List[str]]:
    role = user.role
    is_owner = (order.created_by_id == user.id)
    is_handler = (order.current_handler_id == user.id)

    can_handle = False
    if role == RoleEnum.ACADEMIC_DIRECTOR or role == RoleEnum.SCHOOL_LEADER:
        can_handle = is_handler
    elif role == RoleEnum.RECRUITER:
        can_handle = is_owner

    available_actions: List[str] = []
    if can_handle:
        status_map = ROLE_STATUS_ACTION_MAP.get(role, {})
        available_actions = status_map.get(order.status, [])
    return can_handle, available_actions


def calc_warning_level(end_dt: datetime.datetime, now: datetime.datetime) -> WarningLevel:
    delta = end_dt - now
    days = delta.total_seconds() / 86400
    if days < 0:
        return WarningLevel.OVERDUE
    elif days <= 2:
        return WarningLevel.SOON
    return WarningLevel.NORMAL


def get_academic_director(db: Session) -> Optional[User]:
    return db.query(User).filter(User.role == RoleEnum.ACADEMIC_DIRECTOR, User.is_active == True).first()


def get_school_leader(db: Session) -> Optional[User]:
    return db.query(User).filter(User.role == RoleEnum.SCHOOL_LEADER, User.is_active == True).first()


def add_audit(db: Session, order_id: int, note_type: str, content: str, detail: dict = None, created_by: str = "系统"):
    db.add(AuditNote(
        order_id=order_id, note_type=note_type, content=content,
        detail=detail or {}, created_by=created_by,
    ))


def add_record(db: Session, order_id: int, operator_id: int, action: str,
               from_status, to_status, comment: str, version: int,
               evidence_required: bool = False, evidence_provided: bool = True,
               rectification_checked: bool = False, previous_result_checked: bool = False):
    db.add(ProcessingRecord(
        order_id=order_id, operator_id=operator_id, action=action,
        from_status=from_status, to_status=to_status, comment=comment, version=version,
        evidence_required=evidence_required, evidence_provided=evidence_provided,
        rectification_checked=rectification_checked, previous_result_checked=previous_result_checked,
    ))


def build_order_query(db: Session, current_user: AuthUser,
                      status: Optional[str] = None,
                      keyword: Optional[str] = None,
                      warning: Optional[str] = None,
                      scope: str = "all"):
    q = db.query(EquipmentBorrowOrder)
    role = current_user.role

    # ========== scope 严格按权责过滤 ==========
    # my = "我相关的"（我发起的 或 我是当前处理人的）
    # todo = "我可办理的"（我是当前处理人 且 状态是对应待办状态）
    if scope == "my":
        if role == RoleEnum.RECRUITER:
            q = q.filter(EquipmentBorrowOrder.created_by_id == current_user.id)
        elif role == RoleEnum.ACADEMIC_DIRECTOR:
            q = q.filter(or_(
                EquipmentBorrowOrder.created_by_id == current_user.id,
                EquipmentBorrowOrder.current_handler_id == current_user.id,
            ))
        elif role == RoleEnum.SCHOOL_LEADER:
            q = q.filter(or_(
                EquipmentBorrowOrder.created_by_id == current_user.id,
                EquipmentBorrowOrder.current_handler_id == current_user.id,
            ))
    elif scope == "todo":
        # 严格：必须当前处理人是自己，且状态是对应待办状态
        if role == RoleEnum.RECRUITER:
            q = q.filter(and_(
                EquipmentBorrowOrder.created_by_id == current_user.id,
                EquipmentBorrowOrder.current_handler_id == current_user.id,
                EquipmentBorrowOrder.status.in_([
                    OrderStatus.RETURNED,           # 退回补正等待重提
                    OrderStatus.DRAFT,              # 草稿可提交
                    OrderStatus.PENDING_ACCEPT,     # 极端情况下招生也可以看
                ]),
            ))
        elif role == RoleEnum.ACADEMIC_DIRECTOR:
            q = q.filter(and_(
                EquipmentBorrowOrder.current_handler_id == current_user.id,
                EquipmentBorrowOrder.status.in_([
                    OrderStatus.PENDING_ACCEPT,     # 待接单
                    OrderStatus.ACCEPTED,           # 已接单（可安排使用）
                    OrderStatus.IN_USE,             # 使用中（可归还）
                    OrderStatus.RETURNED,           # 教务也可能收到退回的二次处理
                ]),
            ))
        elif role == RoleEnum.SCHOOL_LEADER:
            q = q.filter(and_(
                EquipmentBorrowOrder.current_handler_id == current_user.id,
                EquipmentBorrowOrder.status == OrderStatus.PENDING_ACCEPTANCE,  # 待验收
            ))

    if status:
        try:
            s = OrderStatus(status)
            q = q.filter(EquipmentBorrowOrder.status == s)
        except ValueError:
            pass

    if warning:
        try:
            w = WarningLevel(warning)
            q = q.filter(EquipmentBorrowOrder.warning_level == w)
        except ValueError:
            pass

    if keyword:
        kw = f"%{keyword}%"
        q = q.filter(or_(
            EquipmentBorrowOrder.order_no.like(kw),
            EquipmentBorrowOrder.title.like(kw),
            EquipmentBorrowOrder.borrower_name.like(kw),
            EquipmentBorrowOrder.equipment_name.like(kw),
            EquipmentBorrowOrder.borrower_class.like(kw),
        ))

    return q.order_by(EquipmentBorrowOrder.updated_at.desc())


def order_to_list_item(o: EquipmentBorrowOrder):
    return o


def create_order(db: Session, data: OrderCreate, user: AuthUser) -> EquipmentBorrowOrder:
    if user.role != RoleEnum.RECRUITER:
        raise PermissionError("只有招生顾问可以创建设备借用单")

    now = datetime.datetime.now()
    order_no = f"EQB{now.strftime('%Y%m%d%H%M%S')}{now.microsecond // 1000:03d}"

    jw = get_academic_director(db)

    order = EquipmentBorrowOrder(
        order_no=order_no,
        title=data.title,
        borrower_class=data.borrower_class,
        borrower_name=data.borrower_name,
        borrower_phone=data.borrower_phone,
        equipment_name=data.equipment_name,
        equipment_model=data.equipment_model,
        quantity=data.quantity,
        expected_start=data.expected_start,
        expected_end=data.expected_end,
        purpose=data.purpose,
        evidence_urls=list(data.evidence_urls),
        status=OrderStatus.PENDING_ACCEPT,
        version=1,
        created_by_id=user.id,
        current_handler_id=jw.id if jw else None,
        warning_level=calc_warning_level(data.expected_end, now),
    )
    db.add(order)
    db.flush()

    add_record(db, order.id, user.id, "创建借用单", None, OrderStatus.PENDING_ACCEPT,
               f"招生顾问{user.full_name}发起借用申请", 1)

    for att in data.attachments:
        db.add(Attachment(
            order_id=order.id, file_name=att.file_name, file_url=att.file_url,
            file_type=att.file_type, evidence_type=att.evidence_type,
            uploaded_by_id=user.id,
        ))

    if data.reservation_equipment_id:
        db.add(Reservation(
            equipment_id=data.reservation_equipment_id,
            order_id=order.id,
            reserved_quantity=data.quantity,
            reserve_start=data.expected_start,
            reserve_end=data.expected_end,
        ))

    add_audit(db, order.id, "新单创建",
              f"借用单 {order_no} 已创建，提交教务主管审核",
              {"handler": jw.full_name if jw else "暂无教务主管"},
              created_by=user.full_name)

    db.commit()
    db.refresh(order)
    return order


class ProcessError(Exception):
    def __init__(self, message: str, code: str = "PROCESS_ERROR", audit_detail: dict = None):
        super().__init__(message)
        self.message = message
        self.code = code
        self.audit_detail = audit_detail or {}


def _raise_process_error(db: Session, order: EquipmentBorrowOrder, user: AuthUser,
                         data: OrderProcessReq, code: str, message: str,
                         extra_detail: dict = None) -> None:
    """统一拦截：写入审计备注后抛出 ProcessError，追溯闭环。"""
    import datetime as _dt
    detail = {
        "error_code": code,
        "error_message": message,
        "operator": {"id": user.id, "username": user.username,
                     "full_name": user.full_name, "role": user.role.value},
        "request_action": data.action,
        "request_version": data.version,
        "current_version": order.version,
        "current_status": order.status.value,
        "order_no": order.order_no,
        "timestamp": _dt.datetime.now().isoformat(),
    }
    if data.comment:
        detail["request_comment"] = data.comment
    if data.rectification_reason:
        detail["request_rectification"] = data.rectification_reason
    if data.return_opinion:
        detail["request_return_opinion"] = data.return_opinion
    if data.evidence_urls:
        detail["request_evidence_count"] = len(data.evidence_urls)
    if extra_detail:
        detail.update(extra_detail)
    note_type_map = {
        "VERSION_CONFLICT": "异常拦截-版本冲突",
        "PERMISSION_DENIED": "异常拦截-越权操作",
        "ROLE_MISMATCH": "异常拦截-角色不匹配",
        "STATUS_CONFLICT": "异常拦截-状态冲突",
        "MISSING_EVIDENCE": "异常拦截-缺证据/缺原因",
        "UNKNOWN_ACTION": "异常拦截-未知动作",
        "MISSING_REASON": "异常拦截-退回缺原因",
    }
    note_type = note_type_map.get(code, f"异常拦截-{code}")
    add_audit(db, order.id, note_type, message, detail, created_by=f"{user.full_name}(拦截)")
    db.commit()
    raise ProcessError(message, code=code, audit_detail=detail)


def validate_process(order: EquipmentBorrowOrder, data: OrderProcessReq, user: AuthUser, db: Session) -> Tuple[str, OrderStatus, OrderStatus, bool, bool, bool]:
    role = user.role
    action = data.action
    current_status = order.status

    if data.version != order.version:
        _raise_process_error(db, order, user, data, "VERSION_CONFLICT",
                             f"版本冲突：您提交的版本为v{data.version}，当前单据已更新至v{order.version}，请刷新后重试",
                             extra_detail={"expected_version": order.version})

    # ========== 严格按 current_handler_id 拦截 ==========
    is_owner = (order.created_by_id == user.id)
    is_handler = (order.current_handler_id == user.id)

    if role == RoleEnum.ACADEMIC_DIRECTOR or role == RoleEnum.SCHOOL_LEADER:
        if not is_handler:
            handler_name = "未分配"
            if order.current_handler:
                handler_name = f"{order.current_handler.full_name}(ID:{order.current_handler_id})"
            _raise_process_error(db, order, user, data, "PERMISSION_DENIED",
                                 f"越权操作：当前单据的处理人为 {handler_name}，您不是当前处理人，无权办理此步",
                                 extra_detail={
                                     "created_by_id": order.created_by_id,
                                     "current_handler_id": order.current_handler_id,
                                     "current_handler_name": order.current_handler.full_name if order.current_handler else None,
                                     "operator_id": user.id,
                                     "operator_role": role.value,
                                     "reason": "NOT_CURRENT_HANDLER",
                                 })

    if role == RoleEnum.RECRUITER:
        if action in ("resubmit",):
            if not is_owner:
                _raise_process_error(db, order, user, data, "PERMISSION_DENIED",
                                     "越权操作：您只能补正自己发起的借用单",
                                     extra_detail={"created_by_id": order.created_by_id,
                                                   "operator_id": user.id,
                                                   "reason": "NOT_OWNER"})
        elif action in ("cancel",):
            if not is_owner:
                _raise_process_error(db, order, user, data, "PERMISSION_DENIED",
                                     "越权操作：您只能撤销自己发起的借用单",
                                     extra_detail={"created_by_id": order.created_by_id,
                                                   "operator_id": user.id,
                                                   "reason": "NOT_OWNER"})

    needs_evidence = False
    # 动作-角色-状态映射
    action_map = {
        # 教务主管
        "accept": (RoleEnum.ACADEMIC_DIRECTOR, OrderStatus.PENDING_ACCEPT, OrderStatus.ACCEPTED, True),
        "return_rectify": (RoleEnum.ACADEMIC_DIRECTOR, OrderStatus.PENDING_ACCEPT, OrderStatus.RETURNED, True),
        "reject": (RoleEnum.ACADEMIC_DIRECTOR, OrderStatus.PENDING_ACCEPT, OrderStatus.REJECTED, False),
        "confirm_use": (RoleEnum.ACADEMIC_DIRECTOR, OrderStatus.ACCEPTED, OrderStatus.IN_USE, True),
        "register_return": (RoleEnum.ACADEMIC_DIRECTOR, OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE, True),
        # 校务负责人
        "acceptance_pass": (RoleEnum.SCHOOL_LEADER, OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTANCE_PASSED, True),
        "acceptance_return": (RoleEnum.SCHOOL_LEADER, OrderStatus.PENDING_ACCEPTANCE, OrderStatus.RETURNED, True),
        # 招生顾问 - 补正
        "resubmit": (RoleEnum.RECRUITER, OrderStatus.RETURNED, OrderStatus.PENDING_ACCEPT, True),
        "cancel": (RoleEnum.RECRUITER, OrderStatus.PENDING_ACCEPT, OrderStatus.CANCELLED, False),
    }

    if action not in action_map:
        _raise_process_error(db, order, user, data, "UNKNOWN_ACTION", f"未知处理动作: {action}")

    allowed_role, from_status, to_status, need_ev = action_map[action]
    needs_evidence = need_ev

    if role != allowed_role:
        _raise_process_error(db, order, user, data, "ROLE_MISMATCH",
                             f"角色不匹配：{action} 需要 {allowed_role.value} 角色，当前为 {role.value}",
                             extra_detail={"required_role": allowed_role.value, "actual_role": role.value})

    if current_status != from_status:
        _raise_process_error(db, order, user, data, "STATUS_CONFLICT",
                             f"状态冲突：当前单据为【{current_status.value}】，{action} 要求从【{from_status.value}】开始流转",
                             extra_detail={"expected_from_status": from_status.value,
                                           "actual_status": current_status.value})

    if needs_evidence:
        all_evidence = list(data.evidence_urls) + list(order.evidence_urls)
        all_evidence = [u for u in all_evidence if u]
        if len(data.attachments) > 0:
            all_evidence.extend(["attachment"])
        if not all_evidence:
            if action in ("return_rectify", "acceptance_return"):
                if not data.return_opinion or not data.rectification_reason:
                    _raise_process_error(db, order, user, data, "MISSING_EVIDENCE",
                                         "退回时必须填写退回意见和补正原因")
            elif action == "resubmit":
                if not data.rectification_reason or len(all_evidence) == 0:
                    _raise_process_error(db, order, user, data, "MISSING_EVIDENCE",
                                         "补正重提必须填写补正原因并补充证据材料")
            else:
                _raise_process_error(db, order, user, data, "MISSING_EVIDENCE",
                                     "缺少必要的证据材料（实训方案/签到/照片等）")

    if action in ("return_rectify", "acceptance_return"):
        if not data.return_opinion:
            _raise_process_error(db, order, user, data, "MISSING_REASON", "退回必须填写退回意见")
        if not data.rectification_reason:
            _raise_process_error(db, order, user, data, "MISSING_REASON", "退回必须填写补正原因")

    if action == "resubmit":
        if not data.rectification_reason:
            _raise_process_error(db, order, user, data, "MISSING_REASON", "重新提交必须填写补正说明")

    prev_check_ok = True
    if action in ("confirm_use", "register_return", "acceptance_pass"):
        last = db.query(ProcessingRecord).filter(ProcessingRecord.order_id == order.id) \
            .order_by(ProcessingRecord.processed_at.desc()).first()
        if last and last.to_status != current_status:
            prev_check_ok = False
            add_audit(db, order.id, "上一结果校验异常",
                      f"动作{action}期望上一步是{current_status.value}，但最后记录为{last.to_status.value}",
                      {"last_action": last.action, "last_to": last.to_status.value})

    rect_check_ok = True
    if action == "resubmit" and order.rectification_reason:
        rect_check_ok = len(data.rectification_reason) > 0 and len(data.evidence_urls) + len(data.attachments) > 0

    action_display = {
        "accept": "接单通过",
        "return_rectify": "退回补正",
        "reject": "拒绝申请",
        "confirm_use": "确认取用",
        "register_return": "归还登记",
        "acceptance_pass": "验收通过",
        "acceptance_return": "验收退回",
        "resubmit": "补正重提",
        "cancel": "撤销申请",
    }.get(action, action)

    return action_display, current_status, to_status, needs_evidence, prev_check_ok, rect_check_ok


def process_order(db: Session, order_id: int, data: OrderProcessReq, user: AuthUser) -> EquipmentBorrowOrder:
    order = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == order_id).first()
    if not order:
        raise ProcessError("借用单不存在", code="NOT_FOUND")

    result = validate_process(order, data, user, db)
    action_display, from_status, to_status, needs_evidence, prev_ok, rect_ok = result

    ev_provided = (len(data.evidence_urls) + len(data.attachments) + len(order.evidence_urls)) > 0

    order.version += 1
    new_version = order.version

    order.status = to_status
    now = datetime.datetime.now()
    order.warning_level = calc_warning_level(order.expected_end, now)

    jw = get_academic_director(db)
    xw = get_school_leader(db)

    if to_status == OrderStatus.ACCEPTED:
        order.current_handler_id = jw.id if jw else None
    elif to_status == OrderStatus.IN_USE:
        order.current_handler_id = jw.id if jw else None
    elif to_status == OrderStatus.PENDING_ACCEPTANCE:
        order.current_handler_id = xw.id if xw else None
    elif to_status == OrderStatus.RETURNED:
        order.current_handler_id = order.created_by_id
        order.rectification_reason = data.rectification_reason
        order.return_opinion = data.return_opinion
    elif to_status == OrderStatus.PENDING_ACCEPT:
        order.current_handler_id = jw.id if jw else None
        order.rectification_reason = ""
        order.return_opinion = ""
    elif to_status == OrderStatus.ACCEPTANCE_PASSED:
        order.acceptance_comment = data.acceptance_comment
        order.current_handler_id = None

    if data.evidence_urls:
        combined = list(set(order.evidence_urls + data.evidence_urls))
        order.evidence_urls = combined

    add_record(db, order.id, user.id, action_display, from_status, to_status,
               data.comment or action_display, new_version,
               evidence_required=needs_evidence,
               evidence_provided=ev_provided,
               rectification_checked=rect_ok,
               previous_result_checked=prev_ok)

    for att in data.attachments:
        db.add(Attachment(
            order_id=order.id, file_name=att.file_name, file_url=att.file_url,
            file_type=att.file_type, evidence_type=att.evidence_type,
            uploaded_by_id=user.id,
        ))

    for loss in data.loss_records:
        db.add(LossRecord(
            order_id=order.id,
            equipment_name=loss.equipment_name,
            loss_type=loss.loss_type,
            loss_description=loss.loss_description,
            loss_level=loss.loss_level,
            quantity=loss.quantity,
            estimated_value=loss.estimated_value,
            handler_comment=loss.handler_comment,
            registered_by_id=user.id,
        ))

    if data.start_use:
        for r in order.reservations:
            if not r.actual_start:
                r.actual_start = now
    if data.end_use:
        for r in order.reservations:
            if not r.actual_end:
                r.actual_end = now

    if not prev_ok:
        add_audit(db, order.id, "异常拦截-上一节点不一致",
                  f"{action_display}时上一步处理结果未匹配，已记录审计但允许流转",
                  {"action": action_display, "from": from_status.value, "to": to_status.value},
                  created_by=user.full_name)
    if not rect_ok:
        add_audit(db, order.id, "异常拦截-补正校验",
                  "补正重提材料可能不充分，已记录供后续审计",
                  {"submitted_reason_len": len(data.rectification_reason),
                   "evidence_count": len(data.evidence_urls) + len(data.attachments)},
                  created_by=user.full_name)

    add_audit(db, order.id, "状态流转",
              f"{user.full_name}({user.role.value}) 执行【{action_display}】：{from_status.value} → {to_status.value}",
              {"action": action_display, "from": from_status.value, "to": to_status.value, "version": new_version},
              created_by=user.full_name)

    db.commit()
    db.refresh(order)
    return order


def batch_process(db: Session, data: BatchProcessReq, user: AuthUser) -> List[BatchProcessResult]:
    results: List[BatchProcessResult] = []
    for oid in data.order_ids:
        order: Optional[EquipmentBorrowOrder] = None
        try:
            version = data.version_map.get(oid, 1)
            order = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == oid).first()
            if not order:
                results.append(BatchProcessResult(
                    order_id=oid, success=False,
                    message="借用单不存在", error_code="NOT_FOUND",
                ))
                continue

            req = OrderProcessReq(
                action=data.action,
                version=version,
                comment=data.comment,
            )
            new_order = process_order(db, oid, req, user)
            results.append(BatchProcessResult(
                order_id=oid, order_no=new_order.order_no,
                success=True,
                message=f"处理成功，当前状态：{new_order.status.value}",
            ))
        except ProcessError as e:
            if order:
                results.append(BatchProcessResult(
                    order_id=oid, order_no=order.order_no,
                    success=False, message=e.message, error_code=e.code,
                ))
            else:
                results.append(BatchProcessResult(
                    order_id=oid, success=False, message=e.message, error_code=e.code,
                ))
        except Exception as e:
            db.rollback()
            err_code = "SYSTEM_ERROR"
            msg = f"系统异常：{str(e)}"
            if order:
                add_audit(db, oid, "批量处理异常", msg,
                          {"action": data.action, "code": err_code,
                           "batch_context": True, "exception_type": type(e).__name__},
                          created_by=user.full_name)
                db.commit()
                results.append(BatchProcessResult(
                    order_id=oid, order_no=order.order_no,
                    success=False, message=msg, error_code=err_code,
                ))
            else:
                results.append(BatchProcessResult(
                    order_id=oid, success=False, message=msg, error_code=err_code,
                ))
    return results


def get_warning_queue(db: Session, user: AuthUser, level: Optional[str] = None) -> List[WarningQueueItem]:
    now = datetime.datetime.now()
    active_statuses = [OrderStatus.ACCEPTED, OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE]
    q = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.status.in_(active_statuses))

    role = user.role
    # 严格按权责过滤：我是创建人 或 我是当前处理人
    if role == RoleEnum.RECRUITER:
        q = q.filter(EquipmentBorrowOrder.created_by_id == user.id)
    elif role == RoleEnum.ACADEMIC_DIRECTOR:
        q = q.filter(or_(
            EquipmentBorrowOrder.current_handler_id == user.id,
            EquipmentBorrowOrder.created_by_id == user.id,
        ))
    elif role == RoleEnum.SCHOOL_LEADER:
        q = q.filter(or_(
            EquipmentBorrowOrder.current_handler_id == user.id,
            EquipmentBorrowOrder.created_by_id == user.id,
        ))

    if level:
        try:
            lv = WarningLevel(level)
            q = q.filter(EquipmentBorrowOrder.warning_level == lv)
        except ValueError:
            pass

    items: List[WarningQueueItem] = []
    for o in q.all():
        responsible = o.current_handler or o.created_by
        days_left = (o.expected_end - now).total_seconds() / 86400
        items.append(WarningQueueItem(
            id=o.id, order_no=o.order_no, title=o.title,
            borrower_name=o.borrower_name, equipment_name=o.equipment_name,
            expected_start=o.expected_start, expected_end=o.expected_end,
            status=o.status, warning_level=o.warning_level,
            days_left=int(days_left),
            responsible_name=responsible.full_name if responsible else "未指派",
            responsible_role=responsible.role.value if responsible else "",
            version=o.version, is_overdue_pushed=o.is_overdue_pushed,
        ))
    items.sort(key=lambda x: (x.warning_level.value, x.days_left))
    return items


def push_overdue(db: Session, user: AuthUser, order_ids: List[int]) -> List[BatchProcessResult]:
    results = []
    now = datetime.datetime.now()
    for oid in order_ids:
        order = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == oid).first()
        if not order:
            results.append(BatchProcessResult(order_id=oid, success=False, message="借用单不存在"))
            continue
        if order.warning_level != WarningLevel.OVERDUE:
            results.append(BatchProcessResult(
                order_id=oid, order_no=order.order_no,
                success=False, message="非逾期单据，跳过推进",
            ))
            continue
        if order.status not in (OrderStatus.IN_USE, OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTED):
            results.append(BatchProcessResult(
                order_id=oid, order_no=order.order_no,
                success=False, message=f"当前状态【{order.status.value}】不允许逾期推进",
            ))
            continue

        responsible = order.current_handler or order.created_by
        order.is_overdue_pushed = True
        add_audit(db, oid, "逾期批量推进",
                  f"已向 {responsible.full_name}({responsible.role.value}) 发送逾期催办通知",
                  {"original_status": order.status.value,
                   "overdue_days": (now - order.expected_end).days,
                   "operator": user.full_name},
                  created_by=user.full_name)
        db.commit()
        results.append(BatchProcessResult(
            order_id=oid, order_no=order.order_no,
            success=True,
            message=f"已推进：逾期{(now - order.expected_end).days}天，催办{responsible.full_name}",
        ))
    return results


def get_stats(db: Session, user: AuthUser) -> DashboardStats:
    q = db.query(EquipmentBorrowOrder)
    role = user.role
    # 严格按权责：只统计我相关的单据（我发起 或 我是当前处理人）
    if role == RoleEnum.RECRUITER:
        q = q.filter(EquipmentBorrowOrder.created_by_id == user.id)
    elif role == RoleEnum.ACADEMIC_DIRECTOR:
        q = q.filter(or_(
            EquipmentBorrowOrder.current_handler_id == user.id,
            EquipmentBorrowOrder.created_by_id == user.id,
        ))
    elif role == RoleEnum.SCHOOL_LEADER:
        q = q.filter(or_(
            EquipmentBorrowOrder.current_handler_id == user.id,
            EquipmentBorrowOrder.created_by_id == user.id,
        ))

    total = q.count()
    pending = q.filter(EquipmentBorrowOrder.status == OrderStatus.PENDING_ACCEPT).count()
    accepted = q.filter(EquipmentBorrowOrder.status.in_([OrderStatus.ACCEPTED, OrderStatus.IN_USE])).count()
    passed = q.filter(EquipmentBorrowOrder.status == OrderStatus.ACCEPTANCE_PASSED).count()
    overdue = q.filter(EquipmentBorrowOrder.warning_level == WarningLevel.OVERDUE).count()
    soon = q.filter(EquipmentBorrowOrder.warning_level == WarningLevel.SOON).count()
    normal = q.filter(EquipmentBorrowOrder.warning_level == WarningLevel.NORMAL).count()
    returned = q.filter(EquipmentBorrowOrder.status == OrderStatus.RETURNED).count()

    return DashboardStats(
        total_count=total, pending_count=pending, accepted_count=accepted,
        passed_count=passed, overdue_count=overdue, soon_count=soon,
        normal_count=normal, returned_count=returned,
    )


def refresh_warning_levels(db: Session) -> int:
    now = datetime.datetime.now()
    all_orders = db.query(EquipmentBorrowOrder).all()
    cnt = 0
    for o in all_orders:
        new_wl = calc_warning_level(o.expected_end, now)
        if new_wl != o.warning_level:
            o.warning_level = new_wl
            cnt += 1
            add_audit(db, o.id, "预警等级更新",
                      f"由{o.warning_level.value}更新为{new_wl.value}",
                      {"expected_end": o.expected_end.isoformat(),
                       "now": now.isoformat()})
    db.commit()
    return cnt
