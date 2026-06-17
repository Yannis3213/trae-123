import json
from starlette.routing import Route, Router
from starlette.requests import Request
from starlette.responses import JSONResponse

from auth import (
    require_role,
    verify_password,
    create_access_token,
    get_current_user,
)
from database import get_db
from schemas import (
    LoginRequest,
    ManuscriptCreate,
    ManuscriptCorrect,
    ManuscriptProcess,
    ManuscriptReview,
    BatchOperationRequest,
)
import services


async def login(request: Request):
    try:
        body = await request.json()
        req = LoginRequest(**body)
    except Exception as e:
        return JSONResponse(
            {"code": 400, "message": f"请求参数错误: {str(e)}", "current_role": None},
            status_code=400,
        )

    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM users WHERE username = ?", (req.username,)
        )
        user = await cursor.fetchone()

    if not user or not verify_password(req.password, user["password_hash"]):
        return JSONResponse(
            {
                "code": 401,
                "message": "用户名或密码错误",
                "current_role": None,
            },
            status_code=401,
        )

    user_dict = dict(user)
    user_dict.pop("password_hash", None)
    user_dict["role_name"] = services.ROLE_NAMES.get(
        user_dict["role"], user_dict["role"]
    )

    token = create_access_token(
        data={
            "sub": user["id"],
            "username": user["username"],
            "role": user["role"],
            "real_name": user["real_name"],
            "department": user["department"],
        }
    )

    return JSONResponse(
        {
            "code": 0,
            "message": "登录成功",
            "data": {
                "access_token": token,
                "token_type": "bearer",
                "user": user_dict,
            },
            "current_role": user["role"],
        }
    )


async def me(request: Request):
    user = await get_current_user(request)
    if not user:
        return JSONResponse(
            {"code": 401, "message": "未登录", "current_role": None},
            status_code=401,
        )
    user["role_name"] = services.ROLE_NAMES.get(user["role"], user["role"])
    return JSONResponse(
        {
            "code": 0,
            "message": "success",
            "data": user,
            "current_role": user["role"],
        }
    )


@require_role("registrar")
async def create_manuscript(request: Request):
    user = request.state.user
    try:
        body = await request.json()
        data = ManuscriptCreate(**body)
    except Exception as e:
        return JSONResponse(
            {
                "code": 400,
                "message": f"参数错误: {str(e)}",
                "current_role": user["role"],
            },
            status_code=400,
        )

    ok, res, err_code, err_msg = await services.create_manuscript(
        user, data.model_dump()
    )
    if not ok:
        return JSONResponse(
            {
                "code": 422,
                "message": err_msg,
                "error_code": err_code,
                "data": res,
                "current_role": user["role"],
            },
            status_code=422,
        )

    return JSONResponse(
        {
            "code": 0,
            "message": "稿件审核单登记成功",
            "data": res,
            "current_role": user["role"],
        }
    )


async def list_manuscripts(request: Request):
    user = await get_current_user(request)
    if not user:
        return JSONResponse(
            {"code": 401, "message": "未登录", "current_role": None},
            status_code=401,
        )

    status = request.query_params.get("status")
    keyword = request.query_params.get("keyword")
    only_my = request.query_params.get("only_my", "false").lower() == "true"
    try:
        page = int(request.query_params.get("page", "1"))
        page_size = int(request.query_params.get("page_size", "20"))
    except ValueError:
        page, page_size = 1, 20

    result = await services.list_manuscripts(
        user=user,
        status=status,
        keyword=keyword,
        only_my=only_my,
        page=page,
        page_size=page_size,
    )

    return JSONResponse(
        {
            "code": 0,
            "message": "success",
            "data": result,
            "current_role": user["role"],
        }
    )


async def get_manuscript(request: Request):
    user = await get_current_user(request)
    if not user:
        return JSONResponse(
            {"code": 401, "message": "未登录", "current_role": None},
            status_code=401,
        )

    try:
        manuscript_id = int(request.path_params["id"])
    except (KeyError, ValueError):
        return JSONResponse(
            {"code": 400, "message": "无效的稿件ID", "current_role": user["role"]},
            status_code=400,
        )

    ok, data, err_code, err_msg = await services.get_manuscript_detail(
        user, manuscript_id
    )
    if not ok:
        return JSONResponse(
            {
                "code": 404,
                "message": err_msg,
                "error_code": err_code,
                "current_role": user["role"],
            },
            status_code=404,
        )

    return JSONResponse(
        {
            "code": 0,
            "message": "success",
            "data": data,
            "current_role": user["role"],
        }
    )


@require_role("registrar")
async def correct_manuscript(request: Request):
    user = request.state.user
    try:
        manuscript_id = int(request.path_params["id"])
        body = await request.json()
        data = ManuscriptCorrect(**body)
    except Exception as e:
        return JSONResponse(
            {
                "code": 400,
                "message": f"参数错误: {str(e)}",
                "current_role": user["role"],
            },
            status_code=400,
        )

    ok, res, err_code, err_msg = await services.correct_manuscript(
        user, manuscript_id, data.model_dump()
    )
    if not ok:
        status_map = {
            "NOT_FOUND": 404,
            "VERSION_CONFLICT": 409,
            "PERMISSION_DENIED": 403,
            "STATUS_CONFLICT": 409,
            "MISSING_EVIDENCE": 422,
        }
        return JSONResponse(
            {
                "code": status_map.get(err_code, 422),
                "message": err_msg,
                "error_code": err_code,
                "data": res,
                "current_role": user["role"],
            },
            status_code=status_map.get(err_code, 422),
        )

    return JSONResponse(
        {
            "code": 0,
            "message": "补正完成，已推进至审核环节",
            "data": res,
            "current_role": user["role"],
        }
    )


@require_role("supervisor")
async def process_manuscript(request: Request):
    user = request.state.user
    try:
        manuscript_id = int(request.path_params["id"])
        body = await request.json()
        data = ManuscriptProcess(**body)
    except Exception as e:
        return JSONResponse(
            {
                "code": 400,
                "message": f"参数错误: {str(e)}",
                "current_role": user["role"],
            },
            status_code=400,
        )

    ok, res, err_code, err_msg = await services.process_manuscript(
        user, manuscript_id, data.model_dump()
    )
    if not ok:
        status_map = {
            "NOT_FOUND": 404,
            "VERSION_CONFLICT": 409,
            "PERMISSION_DENIED": 403,
            "STATUS_CONFLICT": 409,
            "MISSING_EVIDENCE": 422,
        }
        return JSONResponse(
            {
                "code": status_map.get(err_code, 422),
                "message": err_msg,
                "error_code": err_code,
                "data": res,
                "current_role": user["role"],
            },
            status_code=status_map.get(err_code, 422),
        )

    pass_decision = data.model_dump().get("pass_decision", True)
    msg = "审核通过，已推进至复核环节" if pass_decision else "已退回补正环节"
    return JSONResponse(
        {
            "code": 0,
            "message": msg,
            "data": res,
            "current_role": user["role"],
        }
    )


@require_role("reviewer")
async def review_manuscript(request: Request):
    user = request.state.user
    try:
        manuscript_id = int(request.path_params["id"])
        body = await request.json()
        data = ManuscriptReview(**body)
    except Exception as e:
        return JSONResponse(
            {
                "code": 400,
                "message": f"参数错误: {str(e)}",
                "current_role": user["role"],
            },
            status_code=400,
        )

    ok, res, err_code, err_msg = await services.review_manuscript(
        user, manuscript_id, data.model_dump()
    )
    if not ok:
        status_map = {
            "NOT_FOUND": 404,
            "VERSION_CONFLICT": 409,
            "PERMISSION_DENIED": 403,
            "STATUS_CONFLICT": 409,
            "MISSING_EVIDENCE": 422,
        }
        return JSONResponse(
            {
                "code": status_map.get(err_code, 422),
                "message": err_msg,
                "error_code": err_code,
                "data": res,
                "current_role": user["role"],
            },
            status_code=status_map.get(err_code, 422),
        )

    pass_decision = data.model_dump().get("pass_decision", True)
    msg = "复核归档完成，已同步完成" if pass_decision else "已退回补正环节"
    return JSONResponse(
        {
            "code": 0,
            "message": msg,
            "data": res,
            "current_role": user["role"],
        }
    )


async def batch_operation(request: Request):
    user = await get_current_user(request)
    if not user:
        return JSONResponse(
            {"code": 401, "message": "未登录", "current_role": None},
            status_code=401,
        )

    try:
        body = await request.json()
        data = BatchOperationRequest(**body)
    except Exception as e:
        return JSONResponse(
            {
                "code": 400,
                "message": f"参数错误: {str(e)}",
                "current_role": user["role"],
            },
            status_code=400,
        )

    result = await services.batch_operation(
        user, data.action, [item.model_dump() for item in data.items]
    )

    action_names = {
        "correct": "批量补正",
        "process": "批量审核",
        "review": "批量复核",
    }

    return JSONResponse(
        {
            "code": 0,
            "message": f"{action_names.get(data.action, '批量操作')}完成，成功{result['success_count']}条，失败{result['failed_count']}条",
            "data": result,
            "current_role": user["role"],
        }
    )


async def dashboard_stats(request: Request):
    user = await get_current_user(request)
    if not user:
        return JSONResponse(
            {"code": 401, "message": "未登录", "current_role": None},
            status_code=401,
        )

    result = await services.get_dashboard_stats(user)
    return JSONResponse(
        {
            "code": 0,
            "message": "success",
            "data": result,
            "current_role": user["role"],
        }
    )


routes = Router(
    routes=[
        Route("/api/auth/login", login, methods=["POST"]),
        Route("/api/auth/me", me, methods=["GET"]),
        Route("/api/dashboard/stats", dashboard_stats, methods=["GET"]),
        Route("/api/manuscripts", create_manuscript, methods=["POST"]),
        Route("/api/manuscripts", list_manuscripts, methods=["GET"]),
        Route("/api/manuscripts/batch", batch_operation, methods=["POST"]),
        Route("/api/manuscripts/{id:int}", get_manuscript, methods=["GET"]),
        Route("/api/manuscripts/{id:int}/correct", correct_manuscript, methods=["POST"]),
        Route("/api/manuscripts/{id:int}/process", process_manuscript, methods=["POST"]),
        Route("/api/manuscripts/{id:int}/review", review_manuscript, methods=["POST"]),
    ]
)
