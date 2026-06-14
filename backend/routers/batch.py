from fastapi import APIRouter, HTTPException, Query
from database import get_db
from schemas import BatchAction, BatchResult, BatchResultItem
from constants import STATUS_FLOW, STATUS_DISPLAY, ROLE_DISPLAY
from datetime import datetime

router = APIRouter(prefix="/api/batch", tags=["batch"])


def _current_user(user_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="用户不存在")
    return dict(row)


@router.post("/transition", response_model=BatchResult)
def batch_transition(data: BatchAction, user_id: int = Query(...)):
    user = _current_user(user_id)
    results = []
    conn = get_db()
    try:
        for app_id in data.application_ids:
            try:
                app = conn.execute(
                    "SELECT * FROM visa_applications WHERE id = ?", (app_id,)
                ).fetchone()
                if not app:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False, reason="签证申请不存在"
                    ))
                    continue

                app_dict = dict(app)
                current_status = app_dict["status"]
                user_role = user["role"]

                if current_status not in STATUS_FLOW:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason=f"状态问题：当前状态 {STATUS_DISPLAY.get(current_status, current_status)} 不允许操作"
                    ))
                    continue

                if user_role not in STATUS_FLOW.get(current_status, {}):
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason=f"权限问题：{ROLE_DISPLAY.get(user_role, user_role)} 无权在 {STATUS_DISPLAY.get(current_status, current_status)} 下操作"
                    ))
                    continue

                allowed_targets = STATUS_FLOW[current_status].get(user_role, [])
                if data.action not in allowed_targets:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason=f"状态问题：当前只能变更为 {[STATUS_DISPLAY.get(s, s) for s in allowed_targets]}，不能变更为 {STATUS_DISPLAY.get(data.action, data.action)}"
                    ))
                    continue

                next_handler_role = None
                next_handler_id = None
                if data.action == "pending_verification":
                    next_handler_role = "guide_supervisor"
                    h = conn.execute(
                        "SELECT id FROM users WHERE role = 'guide_supervisor' LIMIT 1"
                    ).fetchone()
                    next_handler_id = h["id"] if h else None
                elif data.action == "pending_review":
                    next_handler_role = "ops_manager"
                    h = conn.execute(
                        "SELECT id FROM users WHERE role = 'ops_manager' LIMIT 1"
                    ).fetchone()
                    next_handler_id = h["id"] if h else None
                elif data.action == "returned_for_correction":
                    next_handler_role = "scheduler"
                    next_handler_id = app_dict["created_by"]

                conn.execute(
                    """UPDATE visa_applications
                    SET status = ?, current_handler_role = ?, current_handler_id = ?,
                        version = version + 1, updated_at = datetime('now', 'localtime')
                    WHERE id = ?""",
                    (data.action, next_handler_role, next_handler_id, app_id),
                )

                action_map = {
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

                conn.execute(
                    """INSERT INTO processing_records
                    (application_id, action, from_status, to_status, operator_id, operator_role, comment)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (app_id, f"批量-{action_map.get(data.action, data.action)}",
                     current_status, data.action, user["id"], user["role"], data.comment),
                )

                results.append(BatchResultItem(application_id=app_id, success=True))
            except Exception as e:
                results.append(BatchResultItem(
                    application_id=app_id, success=False, reason=str(e)
                ))

        conn.commit()
        return BatchResult(results=results)
    finally:
        conn.close()


@router.post("/advance-overdue", response_model=BatchResult)
def batch_advance_overdue(user_id: int = Query(...)):
    user = _current_user(user_id)
    results = []
    conn = get_db()
    try:
        now_str = datetime.now().strftime("%Y-%m-%d")
        overdue_apps = conn.execute(
            "SELECT * FROM visa_applications WHERE deadline <= ? AND status NOT IN ('archived')",
            (now_str,),
        ).fetchall()

        for app in overdue_apps:
            app_dict = dict(app)
            try:
                user_role = user["role"]
                current_status = app_dict["status"]
                allowed = STATUS_FLOW.get(current_status, {}).get(user_role, [])
                if not allowed:
                    results.append(BatchResultItem(
                        application_id=app_dict["id"], success=False,
                        reason=f"权限问题：{ROLE_DISPLAY.get(user_role, user_role)} 无法推进状态 {STATUS_DISPLAY.get(current_status, current_status)} 的逾期申请"
                    ))
                    continue

                conn.execute(
                    """INSERT INTO exception_reasons
                    (application_id, category, reason, detail, created_by, resolved)
                    VALUES (?, 'deadline', '逾期批量推进', ?, ?, 0)""",
                    (app_dict["id"], f"申请已逾期，截止日期 {app_dict['deadline']}", user["id"]),
                )
                results.append(BatchResultItem(
                    application_id=app_dict["id"], success=True,
                    reason=f"已标记逾期，当前可操作: {[STATUS_DISPLAY.get(s, s) for s in allowed]}"
                ))
            except Exception as e:
                results.append(BatchResultItem(
                    application_id=app_dict["id"], success=False, reason=str(e)
                ))

        conn.commit()
        return BatchResult(results=results)
    finally:
        conn.close()
