from enum import Enum
from typing import List, Dict, Optional
from datetime import datetime, timedelta


class Role(str, Enum):
    REGISTRAR = "REGISTRAR"
    SUPERVISOR = "SUPERVISOR"
    REVIEWER = "REVIEWER"

    @classmethod
    def get_role_name(cls, role: str) -> str:
        role_names = {
            cls.REGISTRAR: "访客预约登记员",
            cls.SUPERVISOR: "访客预约审核主管",
            cls.REVIEWER: "行政后勤中心复核负责人"
        }
        return role_names.get(role, "未知角色")


class AppointmentStatus(str, Enum):
    DRAFT = "DRAFT"
    PENDING_REVIEW = "PENDING_REVIEW"
    UNDER_REVIEW = "UNDER_REVIEW"
    PENDING_FINAL_REVIEW = "PENDING_FINAL_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    RETURNED_FOR_CORRECTION = "RETURNED_FOR_CORRECTION"
    RECEPTION_CONFIRMED = "RECEPTION_CONFIRMED"
    DEPARTURE_ARCHIVED = "DEPARTURE_ARCHIVED"
    OVERDUE = "OVERDUE"
    CANCELLED = "CANCELLED"

    @classmethod
    def get_status_name(cls, status: str) -> str:
        status_names = {
            cls.DRAFT: "草稿",
            cls.PENDING_REVIEW: "待审核",
            cls.UNDER_REVIEW: "审核中",
            cls.PENDING_FINAL_REVIEW: "待复核",
            cls.APPROVED: "审核通过",
            cls.REJECTED: "已拒绝",
            cls.RETURNED_FOR_CORRECTION: "退回补正",
            cls.RECEPTION_CONFIRMED: "接待确认",
            cls.DEPARTURE_ARCHIVED: "离场归档",
            cls.OVERDUE: "已超期",
            cls.CANCELLED: "已取消"
        }
        return status_names.get(status, "未知状态")


class Operation(str, Enum):
    CREATE = "CREATE"
    SUBMIT = "SUBMIT"
    REVIEW = "REVIEW"
    APPROVE = "APPROVE"
    REJECT = "REJECT"
    RETURN = "RETURN"
    CORRECT = "CORRECT"
    FINAL_APPROVE = "FINAL_APPROVE"
    CONFIRM_RECEPTION = "CONFIRM_RECEPTION"
    ARCHIVE_DEPARTURE = "ARCHIVE_DEPARTURE"
    CANCEL = "CANCEL"
    BATCH_IMPORT = "BATCH_IMPORT"
    BATCH_REVIEW = "BATCH_REVIEW"


class EvidenceType(str, Enum):
    ID_CARD = "ID_CARD"
    VISITOR_FORM = "VISITOR_FORM"
    APPROVAL_LETTER = "APPROVAL_LETTER"
    HEALTH_CERT = "HEALTH_CERT"
    VEHICLE_PERMIT = "VEHICLE_PERMIT"
    OTHER = "OTHER"

    @classmethod
    def get_name(cls, etype: str) -> str:
        names = {
            cls.ID_CARD: "身份证",
            cls.VISITOR_FORM: "访客登记表",
            cls.APPROVAL_LETTER: "来访审批单",
            cls.HEALTH_CERT: "健康证明",
            cls.VEHICLE_PERMIT: "车辆通行证",
            cls.OTHER: "其他"
        }
        return names.get(etype, etype)


class ExceptionType(str, Enum):
    MISSING_MATERIALS = "MISSING_MATERIALS"
    STATUS_CONFLICT = "STATUS_CONFLICT"
    UNAUTHORIZED_OPERATION = "UNAUTHORIZED_OPERATION"
    OVERDUE = "OVERDUE"
    DUPLICATE_SUBMISSION = "DUPLICATE_SUBMISSION"
    VERSION_CONFLICT = "VERSION_CONFLICT"
    INVALID_DATA = "INVALID_DATA"
    BATCH_CONFLICT = "BATCH_CONFLICT"
    ONLINE_OFFLINE_CONFLICT = "ONLINE_OFFLINE_CONFLICT"


STATUS_TRANSITIONS: Dict[str, List[str]] = {
    AppointmentStatus.DRAFT: [
        AppointmentStatus.PENDING_REVIEW,
        AppointmentStatus.CANCELLED
    ],
    AppointmentStatus.PENDING_REVIEW: [
        AppointmentStatus.UNDER_REVIEW,
        AppointmentStatus.RETURNED_FOR_CORRECTION,
        AppointmentStatus.REJECTED,
        AppointmentStatus.OVERDUE
    ],
    AppointmentStatus.UNDER_REVIEW: [
        AppointmentStatus.PENDING_FINAL_REVIEW,
        AppointmentStatus.RETURNED_FOR_CORRECTION,
        AppointmentStatus.REJECTED
    ],
    AppointmentStatus.RETURNED_FOR_CORRECTION: [
        AppointmentStatus.PENDING_REVIEW,
        AppointmentStatus.CANCELLED
    ],
    AppointmentStatus.PENDING_FINAL_REVIEW: [
        AppointmentStatus.APPROVED,
        AppointmentStatus.RETURNED_FOR_CORRECTION,
        AppointmentStatus.REJECTED,
        AppointmentStatus.OVERDUE
    ],
    AppointmentStatus.APPROVED: [
        AppointmentStatus.RECEPTION_CONFIRMED,
        AppointmentStatus.CANCELLED
    ],
    AppointmentStatus.RECEPTION_CONFIRMED: [
        AppointmentStatus.DEPARTURE_ARCHIVED
    ]
}

ROLE_OPERATION_PERMISSIONS: Dict[str, List[str]] = {
    Role.REGISTRAR: [
        Operation.CREATE,
        Operation.SUBMIT,
        Operation.CORRECT,
        Operation.BATCH_IMPORT
    ],
    Role.SUPERVISOR: [
        Operation.REVIEW,
        Operation.APPROVE,
        Operation.REJECT,
        Operation.RETURN,
        Operation.BATCH_REVIEW
    ],
    Role.REVIEWER: [
        Operation.FINAL_APPROVE,
        Operation.CONFIRM_RECEPTION,
        Operation.ARCHIVE_DEPARTURE,
        Operation.REJECT,
        Operation.RETURN,
        Operation.CANCEL
    ]
}

REQUIRED_EVIDENCE_BY_STATUS: Dict[str, List[str]] = {
    AppointmentStatus.PENDING_REVIEW: [
        EvidenceType.ID_CARD,
        EvidenceType.VISITOR_FORM
    ],
    AppointmentStatus.PENDING_FINAL_REVIEW: [
        EvidenceType.ID_CARD,
        EvidenceType.VISITOR_FORM,
        EvidenceType.APPROVAL_LETTER
    ],
    AppointmentStatus.APPROVED: [
        EvidenceType.ID_CARD,
        EvidenceType.VISITOR_FORM,
        EvidenceType.APPROVAL_LETTER
    ]
}

ROLE_HANDLER_ORDER = [
    Role.REGISTRAR,
    Role.SUPERVISOR,
    Role.REVIEWER
]


def can_transition(from_status: str, to_status: str) -> bool:
    allowed = STATUS_TRANSITIONS.get(from_status, [])
    return to_status in allowed


def can_operate(role: str, operation: str) -> bool:
    allowed = ROLE_OPERATION_PERMISSIONS.get(role, [])
    return operation in allowed


def get_next_handler_role(current_status: str) -> Optional[str]:
    status_next_role = {
        AppointmentStatus.DRAFT: Role.REGISTRAR,
        AppointmentStatus.PENDING_REVIEW: Role.SUPERVISOR,
        AppointmentStatus.UNDER_REVIEW: Role.SUPERVISOR,
        AppointmentStatus.RETURNED_FOR_CORRECTION: Role.REGISTRAR,
        AppointmentStatus.PENDING_FINAL_REVIEW: Role.REVIEWER,
        AppointmentStatus.APPROVED: Role.REVIEWER,
        AppointmentStatus.RECEPTION_CONFIRMED: Role.REVIEWER
    }
    return status_next_role.get(current_status)


def calculate_deadline(current_status: str, base_time: datetime = None) -> datetime:
    if base_time is None:
        base_time = datetime.now()

    deadlines = {
        AppointmentStatus.PENDING_REVIEW: timedelta(hours=24),
        AppointmentStatus.UNDER_REVIEW: timedelta(hours=24),
        AppointmentStatus.PENDING_FINAL_REVIEW: timedelta(hours=48),
        AppointmentStatus.APPROVED: timedelta(days=7)
    }

    delta = deadlines.get(current_status, timedelta(hours=24))
    return base_time + delta


def get_required_evidence(status: str) -> List[str]:
    return REQUIRED_EVIDENCE_BY_STATUS.get(status, [])


def check_evidence_completeness(evidence_list: List[str], status: str) -> Dict:
    required = get_required_evidence(status)
    missing = [e for e in required if e not in evidence_list]

    return {
        "is_complete": len(missing) == 0,
        "missing_evidence": missing,
        "required_evidence": required
    }


def is_overdue(deadline: datetime, check_time: datetime = None) -> bool:
    if check_time is None:
        check_time = datetime.now()
    return check_time > deadline


def get_audit_status_labels() -> List[str]:
    return ["待审核", "审核通过", "已同步"]


def can_view_records(viewer_role: str, target_role: str) -> bool:
    role_hierarchy = {
        Role.REGISTRAR: 1,
        Role.SUPERVISOR: 2,
        Role.REVIEWER: 3
    }

    viewer_level = role_hierarchy.get(viewer_role, 0)
    target_level = role_hierarchy.get(target_role, 0)

    return viewer_level >= target_level
