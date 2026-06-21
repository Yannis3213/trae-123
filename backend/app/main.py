from starlette.applications import Starlette
from starlette.routing import Route, Mount
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse
import json

from app.database import get_connection
from app.auth import (
    verify_password,
    create_token,
    get_current_user,
    require_roles,
    require_authenticated,
    ALL_ROLES,
)
from app.routes.orders import routes as order_routes
from app.routes.audit import routes as audit_routes
from app.routes.business import routes as business_routes


async def login(request):
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    username = body.get("username", "")
    password = body.get("password", "")

    if not username or not password:
        return JSONResponse({"error": "用户名和密码不能为空"}, status_code=400)

    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, username, password_hash, real_name, role FROM users WHERE username = ?",
            (username,),
        ).fetchone()

        if not row or not verify_password(password, row["password_hash"]):
            return JSONResponse({"error": "用户名或密码错误"}, status_code=401)

        token = create_token(row["id"], row["username"], row["role"], row["real_name"])

        return JSONResponse(
            {
                "token": token,
                "user": {
                    "id": row["id"],
                    "username": row["username"],
                    "real_name": row["real_name"],
                    "role": row["role"],
                },
            }
        )


@require_authenticated
async def current_user_info(request):
    user = request.state.user
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, username, real_name, role, store_id FROM users WHERE id = ?",
            (user["user_id"],),
        ).fetchone()
        store = None
        if row["store_id"]:
            store_row = conn.execute(
                "SELECT id, name, region FROM stores WHERE id = ?", (row["store_id"],)
            ).fetchone()
            store = dict(store_row) if store_row else None

        role_label_map = {
            "prescription_registrar": "处方登记员",
            "prescription_auditor": "处方审核主管",
            "chain_reviewer": "连锁药房复核负责人",
            "regional_manager": "区域经理",
            "store_clerk": "门店店员",
            "licensed_pharmacist": "执业药师",
        }

        return JSONResponse(
            {
                "id": row["id"],
                "username": row["username"],
                "real_name": row["real_name"],
                "role": row["role"],
                "role_label": role_label_map.get(row["role"], row["role"]),
                "store": store,
            }
        )


async def health_check(request):
    return JSONResponse({"status": "ok", "service": "pharmacy-prescription-tracing"})


middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3003"],
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    ),
]

app = Starlette(
    debug=True,
    middleware=middleware,
    routes=[
        Route("/health", health_check, methods=["GET"]),
        Route("/api/auth/login", login, methods=["POST"]),
        Route("/api/auth/me", current_user_info, methods=["GET"]),
        Mount("/api/orders", routes=order_routes),
        Mount("/api/audit", routes=audit_routes),
        Mount("/api/business", routes=business_routes),
    ],
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8003)
