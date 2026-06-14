from fastapi import APIRouter, HTTPException, Query
from database import get_db
from schemas import BatchAction, BatchResult, BatchResultItem
from constants import STATUS_DISPLAY
from utils import (
    validate_and_prepare_transition,
    write_processing_record,
    write_audit_note,
    write_exception_reason,
    write_status_change,
)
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
        versions = data.versions if data.versions else {}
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
                key = str(app_id)
                if key not in versions:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason="状态问题：缺少版本号，请刷新页面后重试"
                    ))
                    continue
                version = versions[key]
                if version != app_dict["version"]:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason=f"状态问题：版本冲突，当前版本为 {app_dict['version']}，提交版本为 {version}，请刷新页面后重试"
                    ))
                    continue

                result = validate_and_prepare_transition(
                    conn, app_dict, user, data.action, version
                )
                if not result["ok"]:
                    results.append(BatchResultItem(
                        application_id=app_id, success=False,
                        reason="；".join(result["errors"])
                    ))
                    continue

                write_status_change(
                    conn, app_id, data.action,
                    result["next_handler_role"], result["next_handler_id"]
                )

                write_processing_record(
                    conn, app_id, f"批量-{result['action_label']}",
                    app_dict["status"], data.action, user, data.comment
                )
                write_audit_note(
                    conn, app_id, user,
                    f"批量操作：{STATUS_DISPLAY.get(app_dict['status'], app_dict['status'])} → {STATUS_DISPLAY.get(data.action, data.action)}：{data.comment or '无备注'}",
                    "decision"
                )

                if data.action == "returned_for_correction":
                    write_exception_reason(
                        conn, app_id, user, "status", "退回补正",
                        data.comment or "需要补正材料或信息"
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
            app_id = app_dict["id"]
            try:
                handler = conn.execute(
                    "SELECT display_name, role FROM users WHERE id = ?",
                    (app_dict["current_handler_id"],)
                ).fetchone()
                handler_label = f"{handler['display_name']}（{handler['role']}）" if handler else "未知"

                write_exception_reason(
                    conn, app_id, user, "deadline", "申请逾期",
                    f"截止日期 {app_dict['deadline']}，当前状态：{STATUS_DISPLAY.get(app_dict['status'], app_dict['status'])}，责任处理人：{handler_label}"
                )
                write_processing_record(
                    conn, app_id, "标记逾期",
                    app_dict["status"], app_dict["status"], user,
                    f"截止日期 {app_dict['deadline']}，责任处理人：{handler_label}"
                )
                write_audit_note(
                    conn, app_id, user,
                    f"逾期标记：截止 {app_dict['deadline']} 已逾期，责任处理人 {handler_label}",
                    "exception"
                )

                results.append(BatchResultItem(
                    application_id=app_id, success=True,
                    reason=f"已标记逾期，责任处理人：{handler_label}"
                ))
            except Exception as e:
                results.append(BatchResultItem(
                    application_id=app_id, success=False, reason=str(e)
                ))

        conn.commit()
        return BatchResult(results=results)
    finally:
        conn.close()
