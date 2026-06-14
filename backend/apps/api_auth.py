import hashlib
import time
from ninja import Router
from django.contrib.auth import authenticate
from .models import User, Role
from .schemas import LoginIn, LoginOut, SwitchRoleIn, UserOut, ErrorOut

api = Router()


def _make_token(user):
    raw = f"{user.id}:{user.username}:{time.time()}"
    return hashlib.md5(raw.encode()).hexdigest()


@api.post("login", response={200: LoginOut, 401: ErrorOut})
def login(request, payload: LoginIn):
    user = authenticate(request, username=payload.username, password=payload.password)
    if not user:
        return 401, {"detail": "用户名或密码错误", "error_type": "permission"}
    token = _make_token(user)
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "role_display": user.get_role_display(),
        "token": token,
    }


@api.post("switch-role", response={200: UserOut, 403: ErrorOut})
def switch_role(request, payload: SwitchRoleIn):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return 403, {"detail": "未提供用户标识", "error_type": "permission"}
    try:
        user = User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return 403, {"detail": "用户不存在", "error_type": "permission"}
    valid_roles = [r[0] for r in Role.choices]
    if payload.role not in valid_roles:
        return 403, {"detail": f"无效角色，可选: {valid_roles}", "error_type": "permission"}
    user.role = payload.role
    user.save()
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "role_display": user.get_role_display(),
    }


@api.get("me", response={200: UserOut, 403: ErrorOut})
def get_current_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return 403, {"detail": "未提供用户标识", "error_type": "permission"}
    try:
        user = User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return 403, {"detail": "用户不存在", "error_type": "permission"}
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "role_display": user.get_role_display(),
    }


@api.get("users", response=list[UserOut])
def list_users(request):
    return [
        {
            "id": u.id,
            "username": u.username,
            "display_name": u.display_name,
            "role": u.role,
            "role_display": u.get_role_display(),
        }
        for u in User.objects.all()
    ]
