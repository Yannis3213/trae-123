from datetime import datetime
from constants import STATUS_FLOW, ROLE_DISPLAY, STATUS_DISPLAY, REQUIRED_MATERIALS_BY_TYPE

ACTION_MAP = {
    "submitted": "提交申请",
    "pending_verification": "开始核验",
    "verification_passed": "核验通过",
    "verification_failed": "核验失败",
    "pending_review": "开始复核",
    "review_passed": "复核通过",
    "review_rejected": "复核驳回",
    "archived": "归档",
    "returned_for_correction": "退回补正",
}


def validate_and_prepare_transition(conn, app_dict, user, target_status, version):
    errors = []
    current_status = app_dict["status"]
    user_role = user["role"]

    if app_dict["version"] != version:
        errors.append(f"状态问题：版本冲突，当前版本为 {app_dict['version']}，提交版本为 {version}")

    if current_status not in STATUS_FLOW:
        errors.append(f"状态问题：当前状态 {STATUS_DISPLAY.get(current_status, current_status)} 不允许任何操作")
    elif user_role not in STATUS_FLOW.get(current_status, {}):
        errors.append(f"权限问题：角色 {ROLE_DISPLAY.get(user_role, user_role)} 无权在状态 {STATUS_DISPLAY.get(current_status, current_status)} 下操作")
    elif target_status not in STATUS_FLOW[current_status].get(user_role, []):
        allowed = STATUS_FLOW[current_status].get(user_role, [])
        errors.append(
            f"状态问题：当前状态 {STATUS_DISPLAY.get(current_status, current_status)} 下，"
            f"{ROLE_DISPLAY.get(user_role, user_role)} 只能变更为 "
            f"{[STATUS_DISPLAY.get(s, s) for s in allowed]}，不能变更为 {STATUS_DISPLAY.get(target_status, target_status)}"
        )

    if app_dict["current_handler_id"] and app_dict["current_handler_id"] != user["id"]:
        if user_role not in STATUS_FLOW.get(current_status, {}):
            pass
        else:
            if target_status in STATUS_FLOW.get(current_status, {}).get(user_role, []):
                errors.append(f"权限问题：当前处理人不是您（处理人ID: {app_dict['current_handler_id']}）")

    if target_status in ("verification_passed", "review_passed"):
        missing = _check_required_materials(conn, app_dict["id"], app_dict.get("visa_type"))
        if missing:
            errors.append(f"材料问题：缺少必要材料 {missing}，无法通过核验或复核")

    if errors:
        return {"ok": False, "errors": errors}

    next_handler_role, next_handler_id = _compute_next_handler(conn, app_dict, target_status, user)

    return {
        "ok": True,
        "next_handler_role": next_handler_role,
        "next_handler_id": next_handler_id,
        "action_label": ACTION_MAP.get(target_status, target_status),
    }


def _compute_next_handler(conn, app_dict, target_status, user):
    if target_status == "pending_verification":
        h = conn.execute("SELECT id FROM users WHERE role = 'guide_supervisor' LIMIT 1").fetchone()
        return "guide_supervisor", h["id"] if h else None
    if target_status == "pending_review":
        h = conn.execute("SELECT id FROM users WHERE role = 'ops_manager' LIMIT 1").fetchone()
        return "ops_manager", h["id"] if h else None
    if target_status == "returned_for_correction":
        return "scheduler", app_dict["created_by"]
    if target_status == "archived":
        return None, None
    if target_status in ("draft", "submitted"):
        return "scheduler", app_dict["created_by"]
    if target_status in ("verification_failed", "review_rejected"):
        return user["role"], user["id"]
    if target_status == "verification_passed":
        h = conn.execute("SELECT id FROM users WHERE role = 'guide_supervisor' LIMIT 1").fetchone()
        return "guide_supervisor", h["id"] if h else None
    if target_status == "review_passed":
        h = conn.execute("SELECT id FROM users WHERE role = 'ops_manager' LIMIT 1").fetchone()
        return "ops_manager", h["id"] if h else None
    return user["role"], user["id"]


def _check_required_materials(conn, application_id, visa_type):
    required = REQUIRED_MATERIALS_BY_TYPE.get(visa_type, [])
    if not required:
        return []
    materials = conn.execute(
        "SELECT material_name, status FROM visa_materials WHERE application_id = ?",
        (application_id,),
    ).fetchall()
    material_map = {m["material_name"]: m["status"] for m in materials}
    missing = []
    for req in required:
        if req not in material_map or material_map[req] in ("pending", "rejected"):
            missing.append(req)
    return missing


def write_processing_record(conn, app_id, action, from_status, to_status, user, comment=None):
    conn.execute(
        """INSERT INTO processing_records
        (application_id, action, from_status, to_status, operator_id, operator_role, comment)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (app_id, action, from_status, to_status, user["id"], user["role"], comment),
    )


def write_audit_note(conn, app_id, user, content, note_type="general"):
    conn.execute(
        """INSERT INTO audit_notes
        (application_id, author_id, author_role, content, note_type)
        VALUES (?, ?, ?, ?, ?)""",
        (app_id, user["id"], user["role"], content, note_type),
    )


def write_exception_reason(conn, app_id, user, category, reason, detail=None, resolved=0):
    conn.execute(
        """INSERT INTO exception_reasons
        (application_id, category, reason, detail, created_by, created_at, resolved)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (app_id, category, reason, detail, user["id"], datetime.now().strftime("%Y-%m-%d %H:%M:%S"), resolved),
    )


def write_status_change(conn, app_id, target_status, next_handler_role, next_handler_id):
    conn.execute(
        """UPDATE visa_applications
        SET status = ?, current_handler_role = ?, current_handler_id = ?,
            version = version + 1, updated_at = datetime('now', 'localtime')
        WHERE id = ?""",
        (target_status, next_handler_role, next_handler_id, app_id),
    )
