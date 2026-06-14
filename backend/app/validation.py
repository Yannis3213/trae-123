from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any, Tuple

from .database import get_db


ROLE_TRANSITION_MAP = {
    "receiver": {
        "allowed_from": ["pending", "exception"],
        "allowed_to": ["pending", "exception"],
        "actions": ["创建", "更新", "提交检测", "退回补正"],
    },
    "engineer": {
        "allowed_from": ["pending"],
        "allowed_to": ["pending", "exception"],
        "actions": ["结果比对", "提交复核", "标记异常"],
    },
    "director": {
        "allowed_from": ["pending", "exception"],
        "allowed_to": ["reviewed", "exception", "pending"],
        "actions": ["确认结果", "退回重检", "标记异常"],
    },
}

STATUS_LABELS = {
    "pending": "待确认",
    "exception": "异常",
    "reviewed": "已复查",
}

ROLE_LABELS = {
    "receiver": "收样员",
    "engineer": "检测工程师",
    "director": "实验室主任",
}

EXCEPTION_TYPES = {
    "material": "材料问题",
    "permission": "权限问题",
    "timeline": "时限问题",
    "status": "状态问题",
}

REQUIRED_MATERIALS = [
    "复检申请表",
    "原始检测报告",
    "样品留样记录",
    "检测标准依据",
]


def validate_transition(
    record: Dict[str, Any],
    target_status: str,
    user: Dict[str, Any],
    evidence: Optional[List[str]] = None,
) -> Tuple[bool, Optional[str], Optional[str]]:
    role = user["role"]
    current_status = record["status"]
    role_cfg = ROLE_TRANSITION_MAP.get(role, {})

    if current_status not in role_cfg.get("allowed_from", []):
        return False, "status", f"当前角色「{ROLE_LABELS[role]}」无法从状态「{STATUS_LABELS[current_status]}」推进"

    if target_status not in role_cfg.get("allowed_to", []):
        return False, "status", f"当前角色「{ROLE_LABELS[role]}」无法流转到状态「{STATUS_LABELS[target_status]}」"

    if record["current_handler"] and record["current_handler"] != user["username"]:
        return False, "permission", f"该记录当前处理人为「{record['current_handler']}」，越权操作被拒绝"

    if target_status == "reviewed" and not record["materials_complete"]:
        return False, "material", f"材料不完整，缺失: {record['missing_materials'] or '未知'}"

    if target_status == "reviewed":
        if not evidence or len(evidence) < 2:
            return False, "material", "确认结果需至少提供 2 项证据（复检报告、比对记录等）"

    if record["deadline"]:
        try:
            deadline = datetime.fromisoformat(record["deadline"])
            if datetime.now() > deadline and target_status in ("reviewed",):
                return False, "timeline", f"已超过办理时限（{record['deadline']}），请先申请延期"
        except (ValueError, TypeError):
            pass

    return True, None, None


def validate_version(record: Dict[str, Any], submitted_version: int) -> Tuple[bool, Optional[str]]:
    if record["version"] != submitted_version:
        return False, f"版本冲突：当前版本 v{record['version']}，您提交的是 v{submitted_version}，请刷新后重试"
    return True, None


def check_materials_complete(attachments: List[Dict[str, Any]]) -> Tuple[bool, str]:
    uploaded = {a["filename"] for a in attachments}
    missing = [m for m in REQUIRED_MATERIALS if not any(u.startswith(m) or m in u for u in uploaded)]
    if missing:
        return False, "、".join(missing)
    return True, ""


def log_action(
    conn,
    record_id: int,
    action: str,
    from_status: Optional[str],
    to_status: Optional[str],
    user: Dict[str, Any],
    result: str,
    exception_type: Optional[str] = None,
    exception_reason: Optional[str] = None,
    evidence: Optional[str] = None,
    note: Optional[str] = None,
) -> None:
    conn.execute(
        """INSERT INTO processing_logs
           (record_id, action, from_status, to_status, operator, operator_role, result,
            exception_type, exception_reason, evidence_submitted, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            record_id,
            action,
            from_status,
            to_status,
            user["username"],
            user["role"],
            result,
            exception_type,
            exception_reason,
            evidence,
            note,
        ),
    )
