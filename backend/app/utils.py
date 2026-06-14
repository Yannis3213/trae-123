from datetime import date, timedelta
from typing import Tuple
from sqlalchemy.orm import Session
from sqlalchemy import and_
from .models import (
    ColdChainOutboundOrder, WarningLevel, OrderStatus,
    ProcessingNode, Role, ExceptionTag, ExceptionReason
)


def calculate_warning_level(deadline: date, status: OrderStatus) -> WarningLevel:
    if status == OrderStatus.CLOSED:
        return WarningLevel.NORMAL

    today = date.today()
    days_diff = (deadline - today).days

    if days_diff < 0:
        return WarningLevel.OVERDUE
    elif days_diff <= 2:
        return WarningLevel.NEAR_EXPIRY
    return WarningLevel.NORMAL


def advance_node(current_node: ProcessingNode) -> ProcessingNode:
    nodes = list(ProcessingNode)
    current_idx = nodes.index(current_node)
    if current_idx < len(nodes) - 1:
        return nodes[current_idx + 1]
    return current_node


def get_next_handler_for_role(role: Role) -> str:
    handler_map = {
        Role.WAREHOUSE_KEEPER: "李主管",
        Role.TEMP_CONTROL_SUPERVISOR: "王经理",
        Role.WAREHOUSE_MANAGER: None,
    }
    return handler_map.get(role, None)


def get_role_visible_orders(db: Session, user_role: Role, user_name: str):
    query = db.query(ColdChainOutboundOrder)

    if user_role == Role.WAREHOUSE_KEEPER:
        query = query.filter(
            ColdChainOutboundOrder.status == OrderStatus.PENDING_ASSIGNMENT
        )
    elif user_role == Role.TEMP_CONTROL_SUPERVISOR:
        query = query.filter(
            and_(
                ColdChainOutboundOrder.status == OrderStatus.PROCESSING,
                ColdChainOutboundOrder.current_handler == user_name,
                ColdChainOutboundOrder.current_node != ProcessingNode.RECEIPT_WRITEBACK
            )
        )
    elif user_role == Role.WAREHOUSE_MANAGER:
        query = query.filter(
            and_(
                ColdChainOutboundOrder.status == OrderStatus.PROCESSING,
                ColdChainOutboundOrder.current_handler == user_name,
                ColdChainOutboundOrder.current_node == ProcessingNode.RECEIPT_WRITEBACK
            )
        )

    return query


def create_exception_record(
    db: Session,
    order_id: int,
    exception_tag: ExceptionTag,
    reason: str,
    node: ProcessingNode,
    reported_by: str
) -> ExceptionReason:
    exception = ExceptionReason(
        order_id=order_id,
        exception_tag=exception_tag,
        reason=reason,
        node=node,
        reported_by=reported_by
    )
    db.add(exception)
    db.flush()
    return exception


def enrich_order_with_warning(order: ColdChainOutboundOrder) -> ColdChainOutboundOrder:
    order.warning_level = calculate_warning_level(order.deadline, order.status)
    return order


def has_unresolved_exceptions(db: Session, order_id: int) -> bool:
    count = db.query(ExceptionReason).filter(
        and_(
            ExceptionReason.order_id == order_id,
            ExceptionReason.resolved == False
        )
    ).count()
    return count > 0


def resolve_all_exceptions(db: Session, order_id: int, resolved_by: str, correction_note: str = None):
    from datetime import datetime
    exceptions = db.query(ExceptionReason).filter(
        and_(
            ExceptionReason.order_id == order_id,
            ExceptionReason.resolved == False
        )
    ).all()
    for e in exceptions:
        e.resolved = True
        e.resolved_by = resolved_by
        e.resolved_at = datetime.now()
        if correction_note:
            e.correction_note = correction_note


def get_required_attachments_for_node(node: ProcessingNode) -> list:
    required_map = {
        ProcessingNode.OUTBOUND_REVIEW: ["出库单", "温控记录", "质检报告"],
        ProcessingNode.LOADING_HANDOVER: ["装车单", "温度监控记录", "交接单"],
        ProcessingNode.RECEIPT_WRITEBACK: ["签收单", "回单确认", "全程温控报告"],
    }
    return required_map.get(node, [])


def check_node_required_attachments(order: ColdChainOutboundOrder, node: ProcessingNode) -> Tuple[bool, list]:
    from .models import Attachment
    
    required = get_required_attachments_for_node(node)
    missing = []
    
    existing_files = {att.file_name for att in order.attachments if att.node == node and att.is_required}
    
    for req in required:
        if not any(req in existing for existing in existing_files):
            missing.append(req)
    
    return len(missing) == 0, missing


def is_correction_complete(db: Session, order: ColdChainOutboundOrder) -> Tuple[bool, str]:
    if order.status != OrderStatus.PENDING_ASSIGNMENT:
        return True, ""
    
    if not has_unresolved_exceptions(db, order.id):
        return True, ""
    
    node = order.current_node
    has_all_attachments, missing = check_node_required_attachments(order, node)
    
    if not has_all_attachments:
        return False, f"补正未完成，缺少必填附件：{', '.join(missing)}"
    
    return True, ""


def is_order_visible_to_user(
    db: Session,
    order: ColdChainOutboundOrder,
    user_role: Role,
    user_name: str
) -> bool:
    if user_role == Role.WAREHOUSE_KEEPER:
        return order.status == OrderStatus.PENDING_ASSIGNMENT
    elif user_role == Role.TEMP_CONTROL_SUPERVISOR:
        return (
            order.status == OrderStatus.PROCESSING
            and order.current_handler == user_name
            and order.current_node != ProcessingNode.RECEIPT_WRITEBACK
        )
    elif user_role == Role.WAREHOUSE_MANAGER:
        return (
            order.status == OrderStatus.PROCESSING
            and order.current_handler == user_name
            and order.current_node == ProcessingNode.RECEIPT_WRITEBACK
        )
    return False
