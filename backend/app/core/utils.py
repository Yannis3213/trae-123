from datetime import datetime
from typing import List, Tuple

from sqlalchemy.orm import Session

from app.core.config import (
    WARNING_NORMAL,
    WARNING_APPROACHING,
    WARNING_OVERDUE,
    APPROACHING_DAYS,
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_MANAGER,
    STATUS_PENDING,
    STATUS_PROCESSING,
    STATUS_CLOSED,
    ROLE_LABELS,
)
from app.models.models import VerificationOrder, AuditLog, User


def compute_warning(deadline_at: datetime, status: str) -> str:
    if status == STATUS_CLOSED:
        return WARNING_NORMAL
    now = datetime.now()
    remaining = (deadline_at - now).total_seconds() / 86400.0
    if remaining < 0:
        return WARNING_OVERDUE
    if remaining <= APPROACHING_DAYS:
        return WARNING_APPROACHING
    return WARNING_NORMAL


def user_name(user) -> str:
    if not user:
        return ""
    return user.full_name or user.username


def add_audit(
    db: Session,
    order: VerificationOrder,
    operator: User,
    action: str,
    from_status: str = "",
    to_status: str = "",
    remark: str = "",
):
    log = AuditLog(
        order_id=order.id,
        operator_id=operator.id,
        operator_name=operator.full_name or operator.username,
        operator_role=operator.role,
        action=action,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
    )
    db.add(log)


def allowed_actions(order: VerificationOrder, user: User) -> List[str]:
    actions = []
    role = user.role
    status = order.status

    if status == STATUS_PENDING:
        if role == ROLE_MANAGER:
            actions.append("assign")
            actions.append("update_basic")
        elif role == ROLE_SUPERVISOR:
            actions.append("assign")

    if status == STATUS_PROCESSING:
        if role == ROLE_REGISTRAR:
            if order.current_handler_id == user.id and order.registrar_id == user.id:
                actions.append("update_registrar")
                actions.append("update_evidence")
                if not order.supervisor_id:
                    actions.append("submit_supervisor")

        if role == ROLE_SUPERVISOR:
            actions.append("update_basic")
            if order.current_handler_id == user.id and order.supervisor_id == user.id:
                actions.append("update_supervisor")
                actions.append("reject_registrar")
                if not order.manager_id:
                    actions.append("submit_manager")

        if role == ROLE_MANAGER:
            actions.append("update_basic")
            if order.current_handler_id == user.id and order.manager_id == user.id:
                actions.append("reject_supervisor")
                actions.append("archive")
                actions.append("update_manager_remark")

    if role == ROLE_MANAGER:
        actions.append("view_all")

    return list(dict.fromkeys(actions))


def list_filters_for_role(user: User) -> str:
    if user.role == ROLE_REGISTRAR:
        return "我待处理 / 我已处理"
    if user.role == ROLE_SUPERVISOR:
        return "我待审核 / 我已审核"
    return "全部 / 待派发 / 处理中 / 已关闭"
