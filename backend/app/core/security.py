from datetime import datetime, timedelta
from typing import Optional, Tuple, List
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import async_session_factory
from app.models import User, Inspection, Attachment


ROLE_STATUS_MAP = {
    "饲养员": ["草稿", "待核验"],
    "兽医主管": ["待核验", "核验中", "待复核"],
    "场长": ["待复核", "已归档"],
    "admin": ["草稿", "待核验", "核验中", "待复核", "已归档", "已退回"],
}


STATUS_TRANSITIONS = {
    "草稿": ["待核验"],
    "待核验": ["核验中", "草稿"],
    "核验中": ["待复核", "待核验"],
    "待复核": ["已归档", "核验中", "已退回"],
    "已归档": [],
    "已退回": ["草稿"],
}


STATUS_REQUIRED_EVIDENCE = {
    "待核验": ["登记证据"],
    "核验中": ["核验证据"],
    "待复核": ["核验证据"],
    "已归档": ["复核证据"],
}


def check_role_permission(user_role: str, target_status: str) -> bool:
    allowed_statuses = ROLE_STATUS_MAP.get(user_role, [])
    return target_status in allowed_statuses


def check_status_transition(from_status: str, to_status: str) -> bool:
    allowed_next = STATUS_TRANSITIONS.get(from_status, [])
    return to_status in allowed_next


def check_version(current_version: int, submitted_version: int) -> bool:
    return current_version == submitted_version


async def check_evidence_requirement(
    inspection_id: int,
    target_status: str,
    db: AsyncSession,
) -> Tuple[bool, List[str]]:
    required_types = STATUS_REQUIRED_EVIDENCE.get(target_status, [])
    if not required_types:
        return True, []

    result = await db.execute(
        select(Attachment.evidence_type).where(Attachment.inspection_id == inspection_id)
    )
    existing_types = [row[0] for row in result.fetchall()]

    missing = []
    for req_type in required_types:
        if req_type not in existing_types:
            missing.append(req_type)

    return len(missing) == 0, missing


def check_current_handler(inspection: Inspection, user: User) -> bool:
    if inspection.current_handler_id is None:
        return inspection.inspector_id == user.id
    return inspection.current_handler_id == user.id


def check_duplicate_submission(inspection: Inspection, target_status: str) -> bool:
    return inspection.status != target_status


def check_access_permission(inspection: Inspection, user: User) -> bool:
    if user.role == "admin" or user.role == "场长":
        return True

    if user.role == "饲养员":
        return inspection.status in ["草稿", "待核验", "已退回"]

    if user.role == "兽医主管":
        return inspection.status in ["待核验", "核验中", "待复核"]

    return False


class ValidationError(Exception):
    def __init__(self, message: str, code: str = "validation_error"):
        self.message = message
        self.code = code
        super().__init__(message)


async def validate_inspection_transition(
    inspection: Inspection,
    target_status: str,
    submitted_version: int,
    user: User,
    db: AsyncSession,
) -> None:
    if not check_access_permission(inspection, user):
        raise ValidationError(
            f"您无权访问或处理此状态的单据",
            code="permission_denied",
        )

    if not check_role_permission(user.role, target_status):
        raise ValidationError(
            f"您的角色（{user.role}）无权将单据更新为 {target_status} 状态",
            code="role_permission_denied",
        )

    if not check_status_transition(inspection.status, target_status):
        raise ValidationError(
            f"不允许从 {inspection.status} 状态流转到 {target_status} 状态",
            code="invalid_status_transition",
        )

    if not check_version(inspection.version, submitted_version):
        raise ValidationError(
            f"版本不匹配：当前版本为 {inspection.version}，提交版本为 {submitted_version}，请刷新后重试",
            code="version_mismatch",
        )

    if not check_duplicate_submission(inspection, target_status):
        raise ValidationError(
            f"单据已处于 {target_status} 状态，请勿重复提交",
            code="duplicate_submission",
        )

    if not check_current_handler(inspection, user):
        raise ValidationError(
            "您不是当前单据的处理人，无权处理此单据",
            code="not_current_handler",
        )

    has_evidence, missing = await check_evidence_requirement(inspection.id, target_status, db)
    if not has_evidence:
        missing_str = ", ".join(missing)
        raise ValidationError(
            f"状态流转需要以下类型的证据：{missing_str}",
            code="missing_evidence",
        )


async def get_user_by_token(token: str, db: AsyncSession) -> Optional[User]:
    from app.core.deps import pwd_context

    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        user_id: Optional[int] = payload.get("sub")
        if user_id is None:
            return None

        result = await db.execute(select(User).where(User.id == int(user_id)))
        user = result.scalar_one_or_none()
        return user
    except JWTError:
        return None
