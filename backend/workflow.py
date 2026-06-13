from typing import Dict, List, Optional, Tuple
from models import UserRole, PurchaseOrderStatus, User, PurchaseOrder


WORKFLOW_TRANSITIONS: Dict[PurchaseOrderStatus, Dict[str, Tuple[PurchaseOrderStatus, List[UserRole]]]] = {
    PurchaseOrderStatus.DRAFT: {
        "submit": (PurchaseOrderStatus.PENDING_ACCEPT, [UserRole.REGISTRAR]),
    },
    PurchaseOrderStatus.PENDING_ACCEPT: {
        "accept": (PurchaseOrderStatus.ACCEPTED, [UserRole.REVIEWER]),
        "return_for_correction": (PurchaseOrderStatus.RETURNED_FOR_CORRECTION, [UserRole.REVIEWER]),
        "reject": (PurchaseOrderStatus.REJECTED, [UserRole.REVIEWER, UserRole.DIRECTOR]),
    },
    PurchaseOrderStatus.RETURNED_FOR_CORRECTION: {
        "resubmit": (PurchaseOrderStatus.PENDING_ACCEPT, [UserRole.REGISTRAR]),
    },
    PurchaseOrderStatus.ACCEPTED: {
        "start_purchasing": (PurchaseOrderStatus.PURCHASING, [UserRole.REVIEWER]),
        "return_for_correction": (PurchaseOrderStatus.RETURNED_FOR_CORRECTION, [UserRole.REVIEWER]),
    },
    PurchaseOrderStatus.PURCHASING: {
        "mark_delivered": (PurchaseOrderStatus.DELIVERED, [UserRole.REVIEWER]),
    },
    PurchaseOrderStatus.DELIVERED: {
        "pass_inspection": (PurchaseOrderStatus.INSPECTION_PASSED, [UserRole.REVIEWER, UserRole.REGISTRAR]),
        "fail_inspection": (PurchaseOrderStatus.RETURNED_FOR_CORRECTION, [UserRole.REVIEWER, UserRole.REGISTRAR]),
    },
    PurchaseOrderStatus.INSPECTION_PASSED: {
        "confirm_shelved": (PurchaseOrderStatus.SHELVED, [UserRole.REGISTRAR, UserRole.REVIEWER]),
    },
    PurchaseOrderStatus.SHELVED: {
        "archive": (PurchaseOrderStatus.ARCHIVED, [UserRole.DIRECTOR]),
        "return_for_correction": (PurchaseOrderStatus.RETURNED_FOR_CORRECTION, [UserRole.DIRECTOR]),
    },
}

ACTION_NAMES = {
    "submit": "提交采购单",
    "accept": "接单",
    "return_for_correction": "退回补正",
    "reject": "拒绝",
    "resubmit": "重新提交",
    "start_purchasing": "开始采购",
    "mark_delivered": "到馆登记",
    "pass_inspection": "验收通过",
    "fail_inspection": "验收不通过",
    "confirm_shelved": "上架确认",
    "archive": "复核归档",
}

STATUS_NAMES = {
    PurchaseOrderStatus.DRAFT: "草稿",
    PurchaseOrderStatus.PENDING_ACCEPT: "待接单",
    PurchaseOrderStatus.ACCEPTED: "已接单",
    PurchaseOrderStatus.PURCHASING: "采购中",
    PurchaseOrderStatus.DELIVERED: "已到馆",
    PurchaseOrderStatus.INSPECTION_PASSED: "验收通过",
    PurchaseOrderStatus.SHELVED: "已上架",
    PurchaseOrderStatus.ARCHIVED: "已归档",
    PurchaseOrderStatus.REJECTED: "已拒绝",
    PurchaseOrderStatus.RETURNED_FOR_CORRECTION: "退回补正",
}

STATUS_DISPLAY_ORDER = [
    PurchaseOrderStatus.PENDING_ACCEPT,
    PurchaseOrderStatus.ACCEPTED,
    PurchaseOrderStatus.INSPECTION_PASSED,
    PurchaseOrderStatus.PURCHASING,
    PurchaseOrderStatus.DELIVERED,
    PurchaseOrderStatus.SHELVED,
    PurchaseOrderStatus.ARCHIVED,
    PurchaseOrderStatus.DRAFT,
    PurchaseOrderStatus.RETURNED_FOR_CORRECTION,
    PurchaseOrderStatus.REJECTED,
]

TERMINAL_STATUSES = {PurchaseOrderStatus.ARCHIVED, PurchaseOrderStatus.REJECTED}

ACTIONS_REQUIRING_CURRENT_HANDLER = {
    "accept",
    "return_for_correction",
    "reject",
    "start_purchasing",
    "mark_delivered",
    "pass_inspection",
    "fail_inspection",
    "confirm_shelved",
    "archive",
}

DIRECTOR_ACTIONS = {"archive"}
REVIEWER_ACTIONS = {"accept", "return_for_correction", "reject", "start_purchasing", "mark_delivered",
                    "pass_inspection", "fail_inspection", "confirm_shelved"}

ROLE_NAMES_CN = {
    UserRole.REGISTRAR: "图书采购登记员",
    UserRole.REVIEWER: "图书采购审核主管",
    UserRole.DIRECTOR: "图书馆复核负责人",
}


def get_next_handler_role(from_status: PurchaseOrderStatus, action: str) -> Optional[UserRole]:
    transition = WORKFLOW_TRANSITIONS.get(from_status, {})
    action_config = transition.get(action)
    if not action_config:
        return None
    _, allowed_roles = action_config
    if UserRole.REVIEWER in allowed_roles:
        return UserRole.REVIEWER
    if UserRole.DIRECTOR in allowed_roles:
        return UserRole.DIRECTOR
    if UserRole.REGISTRAR in allowed_roles:
        return UserRole.REGISTRAR
    return None


def validate_transition(
    order: PurchaseOrder,
    action: str,
    current_user: User
) -> Tuple[bool, Optional[str], Optional[PurchaseOrderStatus], Optional[str]]:
    if order.status in TERMINAL_STATUSES:
        return False, f"订单已处于终态「{STATUS_NAMES[order.status]}」，不可再操作", None, None

    if action not in ACTION_NAMES:
        return False, f"未知操作: {action}", None, None

    state_transitions = WORKFLOW_TRANSITIONS.get(order.status, {})
    if action not in state_transitions:
        return False, (
            f"当前状态「{STATUS_NAMES[order.status]}」不允许操作「{ACTION_NAMES[action]}」。"
            f"请按流程顺序推进，先完成前置节点。"
        ), None, None

    target_status, allowed_roles = state_transitions[action]

    if current_user.role not in allowed_roles:
        allowed_names = [ROLE_NAMES_CN[r] for r in allowed_roles]
        return (
            False,
            (
                f"当前角色「{ROLE_NAMES_CN[current_user.role]}」无权限执行「{ACTION_NAMES[action]}」。"
                f"需要角色: {', '.join(allowed_names)}。请联系对应角色人员处理。"
            ),
            None,
            ROLE_NAMES_CN[allowed_roles[0]]
        )

    if action in DIRECTOR_ACTIONS and current_user.role != UserRole.DIRECTOR:
        return (
            False,
            f"「{ACTION_NAMES[action]}」必须由图书馆复核负责人（馆长）执行，不能由其他岗位代办。",
            None,
            ROLE_NAMES_CN[UserRole.DIRECTOR]
        )

    if action in ACTIONS_REQUIRING_CURRENT_HANDLER:
        if order.current_handler_id is not None and order.current_handler_id != current_user.id:
            handler_name = order.current_handler.full_name if order.current_handler else "未指定"
            return (
                False,
                (
                    f"当前处理人为「{handler_name}」，操作「{ACTION_NAMES[action]}」必须由其本人处理。"
                    f"如需改派，请由管理员或对应人员调整处理人。"
                ),
                None,
                handler_name
            )

    if current_user.role == UserRole.REGISTRAR and action in REVIEWER_ACTIONS:
        return (
            False,
            (
                f"流通馆员不能越权处理采编环节的「{ACTION_NAMES[action]}」操作。"
                f"请按岗位分工流程流转。"
            ),
            None,
            ROLE_NAMES_CN[UserRole.REVIEWER]
        )

    if current_user.role == UserRole.REVIEWER and action in DIRECTOR_ACTIONS:
        return (
            False,
            (
                f"采编馆员不能越权处理馆长环节的「{ACTION_NAMES[action]}」归档操作。"
                f"请按流程推进到图书馆复核负责人处理。"
            ),
            None,
            ROLE_NAMES_CN[UserRole.DIRECTOR]
        )

    return True, None, target_status, None


def get_available_actions(order: PurchaseOrder, current_user: User) -> List[str]:
    if order.status in TERMINAL_STATUSES:
        return []

    state_transitions = WORKFLOW_TRANSITIONS.get(order.status, {})
    available = []
    for action, (_, allowed_roles) in state_transitions.items():
        if current_user.role not in allowed_roles:
            continue
        if action in DIRECTOR_ACTIONS and current_user.role != UserRole.DIRECTOR:
            continue
        if current_user.role == UserRole.REGISTRAR and action in REVIEWER_ACTIONS:
            continue
        if current_user.role == UserRole.REVIEWER and action in DIRECTOR_ACTIONS:
            continue
        if action in ACTIONS_REQUIRING_CURRENT_HANDLER:
            if order.current_handler_id is not None and order.current_handler_id != current_user.id:
                continue
        available.append(action)
    return available


def get_status_name(status: PurchaseOrderStatus) -> str:
    return STATUS_NAMES.get(status, status.value)


def get_action_name(action: str) -> str:
    return ACTION_NAMES.get(action, action)
