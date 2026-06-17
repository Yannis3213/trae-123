from ninja import Router
from django.http import HttpRequest
from django.db.models import Q, Count
from settlement.models import OperationLog, SettlementApplication, UserProfile, STATUS_CHOICES
from datetime import datetime, timedelta

router = Router()

STATUS_DISPLAY = dict(STATUS_CHOICES)
ACTION_DISPLAY = dict(OperationLog.ACTION_CHOICES)


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


@router.get('/logs')
def list_audit_logs(
    request: HttpRequest,
    page: int = 1,
    page_size: int = 20,
    application_id: int = 0,
    action: str = '',
    operator: str = '',
    start_date: str = '',
    end_date: str = '',
):
    query = OperationLog.objects.all()

    if application_id:
        query = query.filter(application_id=application_id)
    if action:
        query = query.filter(action=action)
    if operator:
        query = query.filter(operator__username__icontains=operator)
    if start_date:
        try:
            start = datetime.strptime(start_date, '%Y-%m-%d')
            query = query.filter(created_at__gte=start)
        except ValueError:
            pass
    if end_date:
        try:
            end = datetime.strptime(end_date, '%Y-%m-%d') + timedelta(days=1)
            query = query.filter(created_at__lt=end)
        except ValueError:
            pass

    total = query.count()
    start_idx = (page - 1) * page_size
    items = query.order_by('-created_at')[start_idx:start_idx + page_size]

    result = []
    role_display = dict(UserProfile._meta.get_field('role').choices)
    for log in items:
        result.append({
            'id': log.id,
            'application_id': log.application_id,
            'application_no': log.application.application_no,
            'action': log.action,
            'action_display': ACTION_DISPLAY.get(log.action, log.action),
            'operator': log.operator.username if log.operator else None,
            'operator_role': role_display.get(log.operator_role, log.operator_role),
            'remark': log.remark,
            'old_status': STATUS_DISPLAY.get(log.old_status, log.old_status),
            'new_status': STATUS_DISPLAY.get(log.new_status, log.new_status),
            'created_at': log.created_at,
            'ip_address': log.ip_address,
        })

    return {
        'items': result,
        'total': total,
        'page': page,
        'page_size': page_size,
    }


@router.get('/stats')
def audit_statistics(request: HttpRequest, days: int = 30):
    end_date = datetime.now()
    start_date = end_date - timedelta(days=days)

    logs = OperationLog.objects.filter(created_at__gte=start_date)

    by_action = logs.values('action').annotate(count=Count('id'))
    by_role = logs.values('operator_role').annotate(count=Count('id'))

    anomaly_logs = logs.filter(
        Q(action='concurrency_conflict') |
        Q(remark__contains='权限异常') |
        Q(remark__contains='流程异常')
    ).order_by('-created_at')[:10]

    anomalies = []
    for log in anomaly_logs:
        anomalies.append({
            'id': log.id,
            'application_no': log.application.application_no,
            'action': log.action,
            'action_display': ACTION_DISPLAY.get(log.action, log.action),
            'operator': log.operator.username if log.operator else None,
            'remark': log.remark,
            'created_at': log.created_at,
        })

    return {
        'total_logs': logs.count(),
        'by_action': {ACTION_DISPLAY.get(a['action'], a['action']): a['count'] for a in by_action},
        'by_role': {a['operator_role']: a['count'] for a in by_role},
        'recent_anomalies': anomalies,
    }


@router.get('/applications/{app_id}/audit-trail')
def get_audit_trail(request: HttpRequest, app_id: int):
    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, {'error': '申请单不存在'}

    logs = app.operation_logs.all().order_by('created_at')

    trail = []
    for log in logs:
        trail.append({
            'timestamp': log.created_at,
            'action': log.action,
            'action_display': ACTION_DISPLAY.get(log.action, log.action),
            'operator': log.operator.username if log.operator else '系统',
            'operator_role': log.operator_role,
            'remark': log.remark,
            'old_status': STATUS_DISPLAY.get(log.old_status, log.old_status) if log.old_status else '',
            'new_status': STATUS_DISPLAY.get(log.new_status, log.new_status) if log.new_status else '',
        })

    responsible_parties = []
    if app.created_by:
        responsible_parties.append({
            'stage': '初始队列',
            'role': '计调专员',
            'user': app.created_by.username,
            'description': '负责创建和初始数据录入',
        })
    if app.guide_supervisor:
        responsible_parties.append({
            'stage': '处理中段',
            'role': '导游主管',
            'user': app.guide_supervisor.username,
            'description': '负责接单、办理、补正、退回',
        })
    if app.operation_head:
        responsible_parties.append({
            'stage': '最终意见',
            'role': '运营负责人',
            'user': app.operation_head.username,
            'description': '负责复核、验收通过',
        })

    return {
        'application_no': app.application_no,
        'current_status': app.status,
        'current_status_display': STATUS_DISPLAY.get(app.status, app.status),
        'audit_trail': trail,
        'responsible_parties': responsible_parties,
        'audit_remark': app.audit_remark,
    }


@router.get('/action-options')
def get_action_options(request: HttpRequest):
    return [{'value': k, 'label': v} for k, v in OperationLog.ACTION_CHOICES]
