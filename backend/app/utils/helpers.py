from typing import Any, Optional


def success_response(data: Any = None, message: str = "success") -> dict:
    return {
        "code": 0,
        "message": message,
        "data": data
    }


def error_response(code: int, message: str) -> dict:
    return {
        "code": code,
        "message": message,
        "data": None
    }


class ErrorCode:
    SUCCESS = 0
    PARAM_ERROR = 40001
    UNAUTHORIZED = 40101
    FORBIDDEN = 40301
    NOT_FOUND = 40401
    CONFLICT = 40901
    VERSION_CONFLICT = 40902
    STATUS_CONFLICT = 40903
    EVIDENCE_MISSING = 40904
    SERVER_ERROR = 50001


ROLE_REGISTRAR = "REGISTRAR"
ROLE_AUDITOR = "AUDITOR"
ROLE_REVIEWER = "REVIEWER"

STATUS_PENDING_SUPPLEMENT = "PENDING_SUPPLEMENT"
STATUS_UNDER_REVIEW = "UNDER_REVIEW"
STATUS_COMPLETED = "COMPLETED"
STATUS_RETURNED = "RETURNED"

EVIDENCE_REPORT = "report"
EVIDENCE_SUPPLEMENT = "supplement"
EVIDENCE_PAYOUT = "payout"

VALID_ROLES = [ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER]
VALID_STATUSES = [STATUS_PENDING_SUPPLEMENT, STATUS_UNDER_REVIEW, STATUS_COMPLETED, STATUS_RETURNED]
VALID_PRIORITIES = ["high", "medium", "low"]
VALID_EVIDENCE_TYPES = ["report", "supplement", "payout"]
VALID_EXCEPTION_TYPES = ["missing_evidence", "timeout", "state_conflict"]


def can_handle_case(user_role: str, case_status: str, action: str) -> bool:
    if user_role == ROLE_REGISTRAR:
        if action == "create":
            return True
        if action == "supplement" and case_status in [STATUS_PENDING_SUPPLEMENT, STATUS_RETURNED]:
            return True
        return False

    if user_role == ROLE_AUDITOR:
        if action == "audit" and case_status == STATUS_UNDER_REVIEW:
            return True
        return False

    if user_role == ROLE_REVIEWER:
        if action == "review" and case_status == STATUS_UNDER_REVIEW:
            return True
        return False

    return False


def get_role_queue_statuses(role: str) -> list:
    if role == ROLE_REGISTRAR:
        return [STATUS_PENDING_SUPPLEMENT, STATUS_RETURNED]
    if role == ROLE_AUDITOR:
        return [STATUS_UNDER_REVIEW]
    if role == ROLE_REVIEWER:
        return [STATUS_UNDER_REVIEW]
    return []
