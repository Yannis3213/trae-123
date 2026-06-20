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


def require_role(*roles):
    def decorator(func):
        async def wrapper(request: Request):
            user = request.state.user
            if user["role"] not in roles:
                return JSONResponse(
                    {"detail": f"权限不足，需要角色：{','.join(roles)}"},
                    status_code=403
                )
            return await func(request)
        wrapper.__name__ = func.__name__
        return wrapper
    return decorator


ROLE_HANDLERS = {
    "登记员": "补正",
    "审核主管": "办理",
    "复核负责人": "归档",
}

STATUS_FLOW = {
    "登记员": {"草稿": "待复核"},
    "审核主管": {"待复核": "待复核", "草稿": "草稿"},
    "复核负责人": {"待复核": "已归档"},
}


def validate_role_action(role: str, current_status: str, action: str) -> tuple:
    if role == "登记员":
        if action == "submit" and current_status == "草稿":
            return True, "待复核", "提交复核"
        if action == "save" and current_status == "草稿":
            return True, "草稿", "保存补正"
        if action == "resubmit" and current_status == "草稿":
            return True, "待复核", "补正后重新提交"
        return False, None, None
    if role == "审核主管":
        if action == "process" and current_status == "待复核":
            return True, "待复核", "办理完成（待最终复核）"
        if action == "return" and current_status == "待复核":
            return True, "草稿", "退回补正"
        if action == "save" and current_status == "待复核":
            return True, "待复核", "保存办理信息"
        return False, None, None
    if role == "复核负责人":
        if action == "archive" and current_status == "待复核":
            return True, "已归档", "复核归档"
        if action == "save" and current_status == "待复核":
            return True, "待复核", "保存复核意见"
        return False, None, None
    return False, None, None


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
