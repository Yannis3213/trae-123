from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin
import json

from .auth import get_user_from_token
from .models import ExceptionLog, Role


class AuthMiddleware(MiddlewareMixin):
    def process_request(self, request):
        path = request.path
        if path.startswith('/api/auth/') or path.startswith('/admin/') or path == '/api/health':
            return None

        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header.startswith('Bearer '):
            return JsonResponse({
                'detail': '未提供认证令牌',
                'error_code': '40100'
            }, status=401)

        token = auth_header[7:]
        user = get_user_from_token(token)
        if not user:
            return JsonResponse({
                'detail': '认证令牌无效或已过期',
                'error_code': '40101'
            }, status=401)

        request.user = user

        role_header = request.META.get('HTTP_X_ROLE', '')
        if role_header and role_header in dict(Role.choices):
            if role_header == user.role:
                pass
            else:
                pass
        return None


class ExceptionLoggingMiddleware(MiddlewareMixin):
    def process_exception(self, request, exception):
        try:
            user = getattr(request, 'user', None)
            contract_id = None
            if hasattr(request, 'resolver_match') and request.resolver_match:
                kwargs = request.resolver_match.kwargs
                contract_id = kwargs.get('pk') or kwargs.get('contract_id')

            request_body = ''
            try:
                if request.body:
                    body_str = request.body.decode('utf-8')
                    if len(body_str) > 1000:
                        body_str = body_str[:1000] + '...'
                    request_body = body_str
            except Exception:
                pass

            ExceptionLog.objects.create(
                contract_id=contract_id,
                operator=user if user and user.is_authenticated else None,
                operator_role=user.role if user and user.is_authenticated else '',
                exception_type='SYSTEM_ERROR',
                error_code='50000',
                message=str(exception),
                request_data=request_body
            )
        except Exception:
            pass

        return JsonResponse({
            'detail': f'系统错误：{str(exception)}',
            'error_code': '50000'
        }, status=500)
