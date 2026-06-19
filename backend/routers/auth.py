from database import get_db
from starlette.responses import JSONResponse


async def login(request):
    body = await request.json()
    username = body.get("username", "")
    password = body.get("password", "")

    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if not user:
            return JSONResponse({"error": "用户不存在", "error_type": "permission"}, status_code=401)
        if user["password_hash"] != password:
            return JSONResponse({"error": "密码错误", "error_type": "permission"}, status_code=401)

        return JSONResponse({
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
        })
    finally:
        db.close()


async def get_me(request):
    user_id = request.query_params.get("user_id")
    if not user_id:
        return JSONResponse({"error": "未提供用户ID", "error_type": "permission"}, status_code=401)

    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user:
            return JSONResponse({"error": "用户不存在", "error_type": "permission"}, status_code=401)

        return JSONResponse({
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
        })
    finally:
        db.close()
