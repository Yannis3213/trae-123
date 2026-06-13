from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route
from app.core.database import get_db
from app.services.auth_service import get_user_by_username, list_users
from app.schemas import UserLogin, UserResponse


async def login(request: Request):
    try:
        body = await request.json()
        data = UserLogin(**body)
    except Exception as e:
        return JSONResponse({"detail": "请求参数错误"}, status_code=400)

    db = next(get_db())
    try:
        user = get_user_by_username(db, data.username)
        if not user:
            return JSONResponse({"detail": "用户不存在"}, status_code=404)

        return JSONResponse({
            "user": UserResponse.model_validate(user).model_dump(mode="json"),
            "token": f"mock_token_{user.username}",
        })
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def get_users(request: Request):
    db = next(get_db())
    try:
        users = list_users(db)
        return JSONResponse([UserResponse.model_validate(u).model_dump(mode="json") for u in users])
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def get_current_user(request: Request):
    username = request.headers.get("X-User-Username")
    if not username:
        return JSONResponse({"detail": "未登录"}, status_code=401)

    db = next(get_db())
    try:
        user = get_user_by_username(db, username)
        if not user:
            return JSONResponse({"detail": "用户不存在"}, status_code=404)
        return JSONResponse(UserResponse.model_validate(user).model_dump(mode="json"))
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


routes = [
    Route("/api/auth/login", login, methods=["POST"]),
    Route("/api/auth/users", get_users, methods=["GET"]),
    Route("/api/auth/me", get_current_user, methods=["GET"]),
]
