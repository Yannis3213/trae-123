from ninja import Router
from django.contrib.auth import authenticate, login, logout
from django.http import HttpRequest
from settlement.models import UserProfile, ROLE_CHOICES
from settlement.schemas import LoginSchema, LoginResponse, UserSchema

router = Router()

ROLE_DISPLAY = dict(ROLE_CHOICES)


def get_user_schema(user):
    profile = UserProfile.objects.filter(user=user).first()
    role = profile.role if profile else ''
    return UserSchema(
        id=user.id,
        username=user.username,
        role=role,
        role_display=ROLE_DISPLAY.get(role, role)
    )


@router.post('/login', response=LoginResponse)
def login_view(request: HttpRequest, payload: LoginSchema):
    user = authenticate(request, username=payload.username, password=payload.password)
    if user is None:
        return 401, {'user': None, 'message': '用户名或密码错误'}
    login(request, user)
    return {'user': get_user_schema(user), 'message': '登录成功'}


@router.post('/logout')
def logout_view(request: HttpRequest):
    logout(request)
    return {'message': '登出成功'}


@router.get('/me', response=UserSchema)
def get_current_user(request: HttpRequest):
    if not request.user.is_authenticated:
        return 401, None
    return get_user_schema(request.user)


@router.get('/roles')
def get_roles(request: HttpRequest):
    return [{'value': k, 'label': v} for k, v in ROLE_CHOICES]
