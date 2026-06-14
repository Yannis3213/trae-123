from datetime import date, timedelta
from sqlalchemy.orm import Session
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
        pass
    elif user_role == Role.TEMP_CONTROL_SUPERVISOR:
        query = query.filter(
            ColdChainOutboundOrder.status.in_([
                OrderStatus.PENDING_ASSIGNMENT,
                OrderStatus.PROCESSING
            ])
        )
    elif user_role == Role.WAREHOUSE_MANAGER:
        query = query.filter(
            ColdChainOutboundOrder.status == OrderStatus.PROCESSING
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
