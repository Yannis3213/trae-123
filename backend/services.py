from models import (
    User,
    MealConfirmation,
    MealPlan,
    AllergyCheck,
    ParentFeedback,
    BatchResult,
)


class ValidationResult:
    def __init__(self, success: bool, error_type: str = None, error_message: str = None):
        self.success = success
        self.error_type = error_type
        self.error_message = error_message


EVIDENCE_REQUIRED_ACTIONS = {'review', 're_review', 'archive'}

STATUS_TRANSITIONS = {
    'review': {
        'from': [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED],
        'to': MealConfirmation.STATUS_REVIEWED,
    },
    'mark_abnormal': {
        'from': [MealConfirmation.STATUS_PENDING],
        'to': MealConfirmation.STATUS_ABNORMAL,
    },
    're_review': {
        'from': [MealConfirmation.STATUS_ABNORMAL],
        'to': MealConfirmation.STATUS_REVIEWED,
    },
    'archive': {
        'from': [MealConfirmation.STATUS_REVIEWED],
        'to': MealConfirmation.STATUS_ARCHIVED,
    },
    'request_correction': {
        'from': [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED],
        'to': MealConfirmation.STATUS_CORRECTION_REQUESTED,
    },
    'submit_correction': {
        'from': [MealConfirmation.STATUS_CORRECTION_REQUESTED],
        'to': MealConfirmation.STATUS_CORRECTED,
    },
}

ROLE_ACTION_PERMISSIONS = {
    User.ROLE_REGISTRAR: {
        'request_correction',
        'submit_correction',
    },
    User.ROLE_SUPERVISOR: {
        'review',
        'mark_abnormal',
        're_review',
    },
    User.ROLE_PRINCIPAL: {
        'archive',
    },
}

ACTION_AUDIT_MESSAGES = {
    'review': '办理膳食确认',
    'mark_abnormal': '标记异常',
    're_review': '复查异常单据',
    'archive': '归档膳食确认单',
    'request_correction': '发起补正申请',
    'submit_correction': '提交补正材料',
}

ACTION_DESCRIPTIONS = {
    'review': '审核主管办理确认，将单据从「待确认」推进到「已复查」',
    'mark_abnormal': '审核主管标记异常，将单据转入「异常」队列',
    're_review': '审核主管复查异常单据，将单据从「异常」转回「已复查」',
    'archive': '园长归档确认单，单据留在「已复查」队列，归档完成',
    'request_correction': '登记员发起补正，单据留在「待确认」队列等待补充材料',
    'submit_correction': '登记员提交补正材料，单据回到「待确认」队列',
    '创建膳食确认单': '登记员新建膳食确认单，单据进入「待确认」队列',
    '批量办理': '审核主管批量办理确认，将多份单据推进到「已复查」',
    '批量归档': '园长批量归档确认单，多份单据留在「已复查」队列，归档完成',
    '批量发起补正': '登记员批量发起补正，多份单据留在「待确认」队列等待补充材料',
    '批量复查': '审核主管批量复查异常单据，将单据从「异常」转回「已复查」',
    '批量标记异常': '审核主管批量标记异常，将多份单据转入「异常」队列',
    '批量处理': '批量处理操作',
}

ACTION_SHORT_NAMES = {
    'review': '办理',
    'mark_abnormal': '标记异常',
    're_review': '复查',
    'archive': '归档',
    'request_correction': '发起补正',
    'submit_correction': '提交补正',
}


def get_action_description(action: str) -> str:
    return ACTION_DESCRIPTIONS.get(action, action)


def check_evidence_complete(confirmation: MealConfirmation) -> tuple[bool, list[str]]:
    missing = []
    if not confirmation.meal_plan_id:
        missing.append('餐食计划')
    if not confirmation.allergy_check_id:
        missing.append('过敏校验')
    if not confirmation.parent_feedback_id:
        missing.append('家长反馈')
    return (len(missing) == 0, missing)


def check_status_transition_valid(confirmation: MealConfirmation, action: str) -> bool:
    if action not in STATUS_TRANSITIONS:
        return False
    return confirmation.status in STATUS_TRANSITIONS[action]['from']


def check_role_permission(user: User, action: str) -> bool:
    if user.role not in ROLE_ACTION_PERMISSIONS:
        return False
    return action in ROLE_ACTION_PERMISSIONS[user.role]


def validate_action(
    user: User,
    confirmation: MealConfirmation,
    action: str,
    expected_version: int = None,
    require_evidence: bool = None,
) -> ValidationResult:
    if not check_role_permission(user, action):
        return ValidationResult(
            success=False,
            error_type=BatchResult.ERROR_PERMISSION_DENIED,
            error_message=f'{User.ROLE_NAMES.get(user.role, user.role)}没有权限执行此操作'
        )

    if not check_status_transition_valid(confirmation, action):
        queue_label = MealConfirmation.QUEUE_LABELS.get(confirmation.status, confirmation.status)
        return ValidationResult(
            success=False,
            error_type=BatchResult.ERROR_STATUS_CONFLICT,
            error_message=f'当前队列「{queue_label}」不允许执行此操作'
        )

    if expected_version is not None and confirmation.version != expected_version:
        return ValidationResult(
            success=False,
            error_type=BatchResult.ERROR_VERSION_CONFLICT,
            error_message=f'版本冲突：当前版本 v{confirmation.version}，提交版本 v{expected_version}'
        )

    needs_evidence = require_evidence if require_evidence is not None else (action in EVIDENCE_REQUIRED_ACTIONS)
    if needs_evidence:
        complete, missing = check_evidence_complete(confirmation)
        if not complete:
            return ValidationResult(
                success=False,
                error_type=BatchResult.ERROR_MISSING_EVIDENCE,
                error_message=f'缺少必要材料：{", ".join(missing)}'
            )

    return ValidationResult(success=True)


def get_target_status(action: str) -> str:
    if action not in STATUS_TRANSITIONS:
        return None
    return STATUS_TRANSITIONS[action]['to']


def get_action_description(action: str) -> str:
    return ACTION_DESCRIPTIONS.get(action, action)


def get_action_short_name(action: str) -> str:
    return ACTION_SHORT_NAMES.get(action, action)


def get_allowed_actions(user: User, confirmation: MealConfirmation) -> list[dict]:
    actions = []
    if not user:
        return actions

    for action in ROLE_ACTION_PERMISSIONS.get(user.role, set()):
        if check_status_transition_valid(confirmation, action):
            if action in EVIDENCE_REQUIRED_ACTIONS:
                complete, _ = check_evidence_complete(confirmation)
                if complete:
                    actions.append({
                        'action': action,
                        'short_name': get_action_short_name(action),
                        'description': get_action_description(action),
                    })
            else:
                actions.append({
                    'action': action,
                    'short_name': get_action_short_name(action),
                    'description': get_action_description(action),
                })

    return actions


def get_audit_action_name(action: str) -> str:
    return ACTION_AUDIT_MESSAGES.get(action, action)


def can_review(user: User, confirmation: MealConfirmation) -> bool:
    return any(a['action'] == 'review' for a in get_allowed_actions(user, confirmation))


def can_re_review(user: User, confirmation: MealConfirmation) -> bool:
    return any(a['action'] == 're_review' for a in get_allowed_actions(user, confirmation))


def can_archive(user: User, confirmation: MealConfirmation) -> bool:
    return any(a['action'] == 'archive' for a in get_allowed_actions(user, confirmation))


def can_request_correction(user: User, confirmation: MealConfirmation) -> bool:
    return any(a['action'] == 'request_correction' for a in get_allowed_actions(user, confirmation))


def can_submit_correction(user: User, confirmation: MealConfirmation) -> bool:
    return any(a['action'] == 'submit_correction' for a in get_allowed_actions(user, confirmation))
