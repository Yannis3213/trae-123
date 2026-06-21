from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from .database import get_connection


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return await call_next(request)
        path = request.url.path
        if path in ("/api/login", "/api/health", "/") or path.startswith("/static"):
            return await call_next(request)
        auth = request.headers.get("X-Username")
        if not auth:
            return JSONResponse({"detail": "未登录"}, status_code=401)
        conn = get_connection()
        try:
            user = conn.execute(
                "SELECT * FROM users WHERE username = ?", (auth,)
            ).fetchone()
            if not user:
                return JSONResponse({"detail": "用户不存在"}, status_code=401)
            request.state.user = dict(user)
        finally:
            conn.close()
        return await call_next(request)


ROLE_HANDLERS = {
    "登记员": "补正",
    "审核主管": "办理",
    "复核负责人": "归档",
}

ALL_STATUSES = ["草稿", "待复核", "已归档"]

ROLE_VISIBLE_STATUSES = {
    "登记员": ["草稿", "待复核"],
    "审核主管": ["待复核", "草稿"],
    "复核负责人": ["待复核", "已归档"],
}

ROLE_HANDLER_USERNAME = {
    "登记员": "register01",
    "审核主管": "auditor01",
    "复核负责人": "reviewer01",
}

STATUS_NEXT_HANDLER_ROLE = {
    "草稿": "登记员",
    "待复核": "审核主管",
    "已归档": None,
}

ACTION_META = {
    "登记员": {
        "save":     {"label": "保存补正",        "from": ["草稿"],            "to": "草稿",   "audit_label": "保存补正"},
        "submit":   {"label": "提交复核",        "from": ["草稿"],            "to": "待复核", "audit_label": "提交复核"},
        "resubmit": {"label": "补正后重新提交",  "from": ["草稿"],            "to": "待复核", "audit_label": "补正后重新提交"},
    },
    "审核主管": {
        "save":     {"label": "保存办理信息",    "from": ["待复核"],          "to": "待复核", "audit_label": "保存办理信息"},
        "process":  {"label": "办理完成",        "from": ["待复核"],          "to": "待复核", "audit_label": "办理完成（转复核负责人）", "next_handler_role": "复核负责人"},
        "return":   {"label": "退回补正",        "from": ["待复核"],          "to": "草稿",   "audit_label": "退回补正"},
    },
    "复核负责人": {
        "save":     {"label": "保存复核意见",    "from": ["待复核"],          "to": "待复核", "audit_label": "保存复核意见"},
        "archive":  {"label": "复核归档",        "from": ["待复核"],          "to": "已归档", "audit_label": "复核归档", "next_handler_role": None},
    },
}


def list_visible_statuses(role: str):
    return ROLE_VISIBLE_STATUSES.get(role, [])


def list_available_actions(role: str, status: str):
    meta = ACTION_META.get(role, {})
    actions = []
    for key, m in meta.items():
        if status in m["from"]:
            actions.append({"key": key, "label": m["label"]})
    return actions


def can_edit(role: str, status: str):
    return len(list_available_actions(role, status)) > 0


def validate_role_action(role: str, current_status: str, action: str) -> tuple:
    meta = ACTION_META.get(role, {}).get(action)
    if not meta:
        return False, None, None, None
    if current_status not in meta["from"]:
        return False, None, None, None
    next_status = meta["to"]
    action_label = meta["audit_label"]
    next_handler_role = meta.get("next_handler_role")
    if next_handler_role is None and next_status != "已归档":
        next_handler_role = STATUS_NEXT_HANDLER_ROLE.get(next_status)
    next_handler = ROLE_HANDLER_USERNAME.get(next_handler_role) if next_handler_role else None
    if next_handler is None and next_status == "草稿":
        next_handler = ROLE_HANDLER_USERNAME["登记员"]
    if next_handler is None and next_status == "待复核" and next_handler_role is None:
        next_handler = ROLE_HANDLER_USERNAME["审核主管"]
    return True, next_status, action_label, next_handler


def get_handler_by_status(status: str) -> str:
    if status == "草稿":
        return "登记员"
    if status == "待复核":
        return "审核主管/复核负责人"
    if status == "已归档":
        return None
    return None


def row_to_dict(row):
    return dict(row) if row else None


def rows_to_dict_list(rows):
    return [dict(r) for r in rows]
