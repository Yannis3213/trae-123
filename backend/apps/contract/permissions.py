from typing import List, Set
from .models import Role, Status, Stage, ContractReview, EvidenceType

STAGE_RESPONSIBLE_ROLES = {
    Stage.CONTRACT_REVIEW: {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR},
    Stage.OPINION_CORRECTION: {Role.LAWYER, Role.CONTRACT_REGISTRAR},
    Stage.FINAL_ARCHIVE: {Role.REVIEW_LEADER, Role.DIRECTOR, Role.REVIEW_SUPERVISOR},
}

STAGE_EVIDENCE_REQUIREMENTS = {
    Stage.CONTRACT_REVIEW: {
        'required_types': {EvidenceType.CONTRACT_DOCUMENT, EvidenceType.REVIEW_OPINION},
        'required_count': 2,
    },
    Stage.OPINION_CORRECTION: {
        'required_types': {EvidenceType.REVIEW_OPINION, EvidenceType.CORRECTION_NOTE},
        'required_count': 2,
    },
    Stage.FINAL_ARCHIVE: {
        'required_types': {EvidenceType.FINAL_VERSION, EvidenceType.ARCHIVE_PROOF},
        'required_count': 2,
    },
}

STATUS_TRANSITION_MAP = {
    Status.PENDING_ASSIGN: {
        'allowed_roles': {Role.CONTRACT_REGISTRAR, Role.CASE_ASSISTANT},
        'allowed_actions': ['assign', 'create', 'update_entry'],
        'can_transition_to': {Status.ASSIGNED},
    },
    Status.ASSIGNED: {
        'allowed_roles': {Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.CONTRACT_REGISTRAR},
        'allowed_actions': ['process', 'correct', 'review', 'return'],
        'can_transition_to': {Status.PENDING_ASSIGN, Status.REVIEWED},
    },
    Status.REVIEWED: {
        'allowed_roles': {Role.REVIEW_LEADER, Role.DIRECTOR, Role.REVIEW_SUPERVISOR},
        'allowed_actions': ['archive', 'final_review', 'return'],
        'can_transition_to': {Status.ASSIGNED},
    },
}

ACTION_PERMISSIONS = {
    'create': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR},
    'assign': {Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR},
    'process': {Role.REVIEW_SUPERVISOR, Role.LAWYER},
    'correct': {Role.CONTRACT_REGISTRAR, Role.LAWYER},
    'review': {Role.LAWYER, Role.REVIEW_SUPERVISOR},
    'archive': {Role.REVIEW_LEADER, Role.DIRECTOR},
    'final_review': {Role.REVIEW_LEADER, Role.DIRECTOR},
    'return': {Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.REVIEW_LEADER},
    'update_entry': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR},
    'view_list': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.DIRECTOR, Role.REVIEW_LEADER},
    'view_detail': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.DIRECTOR, Role.REVIEW_LEADER},
    'upload_evidence': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR, Role.LAWYER, Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER, Role.DIRECTOR},
    'batch_process': {Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER},
    'view_statistics': {Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.DIRECTOR, Role.REVIEW_LEADER},
}

STAGE_EVIDENCE_REQUIREMENTS = {
    Stage.CONTRACT_REVIEW: {
        'required_types': {'CONTRACT_DOCUMENT', 'REVIEW_OPINION'},
        'field': 'review_entry_complete',
        'label': '合同审查入口数据',
    },
    Stage.OPINION_CORRECTION: {
        'required_types': {'CORRECTION_NOTE', 'REVIEW_OPINION'},
        'field': 'correction_complete',
        'label': '意见补正过程核对',
    },
    Stage.FINAL_ARCHIVE: {
        'required_types': {'FINAL_VERSION', 'ARCHIVE_PROOF'},
        'field': 'archive_evidence_complete',
        'label': '定稿归档最终证据',
    },
}


def has_permission(user_role: Role, action: str) -> bool:
    allowed_roles = ACTION_PERMISSIONS.get(action, set())
    return user_role in allowed_roles


def can_view_contract(user: 'User', contract: ContractReview) -> bool:
    if user.role in {Role.REVIEW_LEADER, Role.DIRECTOR, Role.REVIEW_SUPERVISOR}:
        return True
    if contract.created_by_id == user.id:
        return True
    if contract.current_handler_id == user.id:
        return True
    if contract.assigned_to_id == user.id:
        return True
    if user.role == Role.CASE_ASSISTANT and contract.current_stage == Stage.CONTRACT_REVIEW:
        return True
    return False


def can_process_contract(user: 'User', contract: ContractReview, action: str) -> tuple[bool, str]:
    if not has_permission(user.role, action):
        return False, f'角色[{user.get_role_display()}]无权限执行[{action}]操作'

    if action != 'assign' and contract.current_handler_id and contract.current_handler_id != user.id:
        if user.role not in {Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER, Role.DIRECTOR}:
            return False, f'该单据当前处理人是[{contract.current_handler.username}]，您无权处理'

    status_config = STATUS_TRANSITION_MAP.get(contract.status, {})
    allowed_actions = status_config.get('allowed_actions', set())
    if action not in allowed_actions and user.role not in {Role.REVIEW_LEADER, Role.DIRECTOR}:
        return False, f'当前状态[{contract.get_status_display()}]不允许执行[{action}]操作'

    return True, ''


def can_transition_status(user: 'User', contract: ContractReview, target_status: Status) -> tuple[bool, str]:
    if contract.status == target_status:
        return False, '状态未变更'

    status_config = STATUS_TRANSITION_MAP.get(contract.status, {})
    allowed_targets = status_config.get('can_transition_to', set())

    if target_status not in allowed_targets:
        if user.role in {Role.REVIEW_LEADER, Role.DIRECTOR}:
            pass
        else:
            return False, f'无法从[{contract.get_status_display()}]转换到[{dict(Status.choices).get(target_status, target_status)}]'

    if user.role not in status_config.get('allowed_roles', set()):
        if user.role not in {Role.REVIEW_LEADER, Role.DIRECTOR}:
            return False, f'您的角色无权在此状态下执行状态转换'

    return True, ''


def get_role_visible_stages(user_role: Role) -> List[Stage]:
    visible = []
    for stage, roles in STAGE_RESPONSIBLE_ROLES.items():
        if user_role in roles:
            visible.append(stage)
    if user_role in {Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER, Role.DIRECTOR}:
        return [Stage.CONTRACT_REVIEW, Stage.OPINION_CORRECTION, Stage.FINAL_ARCHIVE]
    return visible


def get_role_visible_statuses(user_role: Role) -> List[Status]:
    visible = set()
    for status, config in STATUS_TRANSITION_MAP.items():
        if user_role in config.get('allowed_roles', set()):
            visible.add(status)
    if user_role in {Role.REVIEW_LEADER, Role.DIRECTOR, Role.REVIEW_SUPERVISOR}:
        return [Status.PENDING_ASSIGN, Status.ASSIGNED, Status.REVIEWED]
    return list(visible)
