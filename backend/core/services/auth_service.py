from django.contrib.auth import authenticate
from django.conf import settings
import secrets
from ..models import User, Role
from ..schemas import UserSchema, LoginResponse


class AuthService:
    _tokens = {}

    @classmethod
    def login(cls, username: str, password: str) -> LoginResponse:
        user = authenticate(username=username, password=password)
        if not user:
            raise ValueError('用户名或密码错误')

        token = secrets.token_hex(32)
        cls._tokens[token] = user.id

        user_schema = UserSchema(
            id=user.id,
            username=user.username,
            real_name=user.real_name or user.username,
            role=user.role,
            role_display=user.get_role_display(),
            department=user.department or ''
        )

        return LoginResponse(token=token, user=user_schema)

    @classmethod
    def get_user_by_token(cls, token: str) -> User:
        user_id = cls._tokens.get(token)
        if not user_id:
            return None
        try:
            return User.objects.get(id=user_id)
        except User.DoesNotExist:
            return None

    @classmethod
    def logout(cls, token: str):
        if token in cls._tokens:
            del cls._tokens[token]
