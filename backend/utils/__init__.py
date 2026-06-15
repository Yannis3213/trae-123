from functools import wraps
from flask import request, jsonify, session, g
from models import User, MerchantFiling
from werkzeug.security import check_password_hash, generate_password_hash


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        user_id = request.headers.get('X-User-Id') or session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'error': '未登录', 'error_code': 'not_logged_in'}), 401
        user = User.query.get(int(user_id))
        if not user:
            return jsonify({'success': False, 'error': '用户不存在', 'error_code': 'user_not_found'}), 401
        g.current_user = user
        return f(*args, **kwargs)
    return decorated


def role_required(*roles):
    def decorator(f):
        @wraps(f)
        @login_required
        def decorated(*args, **kwargs):
            if g.current_user.role not in roles:
                return jsonify({
                    'success': False,
                    'error': f'权限不足，当前角色【{g.current_user.ROLE_NAMES.get(g.current_user.role)}】无此操作权限',
                    'error_code': 'permission_denied',
                    'current_role': g.current_user.role,
                    'required_roles': list(roles)
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator


def validate_filing_permission(filing_id, action):
    user = g.current_user
    filing = MerchantFiling.query.get(filing_id)
    if not filing:
        return None, {'success': False, 'error': '商户备案单不存在', 'error_code': 'filing_not_found'}, 404

    if action == 'submit':
        if user.role != User.ROLE_COMMUNITY:
            return None, {
                'success': False,
                'error': '仅社区专干可提交商户备案单',
                'error_code': 'wrong_role_submit'
            }, 403
        if filing.status not in [MerchantFiling.STATUS_DRAFT, MerchantFiling.STATUS_EXCEPTION_RETURN]:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许提交',
                'error_code': 'invalid_status_submit',
                'current_status': filing.status
            }, 400

    elif action == 'review':
        if user.role != User.ROLE_STREET:
            return None, {
                'success': False,
                'error': '仅街道科员可进行材料审核',
                'error_code': 'wrong_role_review'
            }, 403
        if filing.current_handler_id and filing.current_handler_id != user.id:
            return None, {
                'success': False,
                'error': f'当前处理人为【{filing.current_handler}】，您无权审核此备案单',
                'error_code': 'not_current_handler',
                'current_handler': filing.current_handler
            }, 403
        if filing.status not in [MerchantFiling.STATUS_PENDING_SIGN, MerchantFiling.STATUS_REVIEWING]:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许审核',
                'error_code': 'invalid_status_review',
                'current_status': filing.status
            }, 400

    elif action == 'site_check':
        if user.role != User.ROLE_STREET:
            return None, {
                'success': False,
                'error': '仅街道科员可进行现场核查',
                'error_code': 'wrong_role_site_check'
            }, 403
        if filing.current_handler_id and filing.current_handler_id != user.id:
            return None, {
                'success': False,
                'error': f'当前处理人为【{filing.current_handler}】，您无权核查此备案单',
                'error_code': 'not_current_handler'
            }, 403
        if filing.status not in [MerchantFiling.STATUS_REVIEWING, MerchantFiling.STATUS_SITE_CHECKING, MerchantFiling.STATUS_PENDING_SIGN]:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许现场核查',
                'error_code': 'invalid_status_site_check',
                'current_status': filing.status
            }, 400

    elif action == 'return':
        if user.role not in [User.ROLE_STREET, User.ROLE_LEADER]:
            return None, {
                'success': False,
                'error': '仅街道科员或分管领导可退回备案单',
                'error_code': 'wrong_role_return'
            }, 403
        if filing.current_handler_id and filing.current_handler_id != user.id and filing.status != MerchantFiling.STATUS_PENDING_SIGN:
            return None, {
                'success': False,
                'error': f'当前处理人为【{filing.current_handler}】，您无权退回此备案单',
                'error_code': 'not_current_handler'
            }, 403
        if filing.status in [MerchantFiling.STATUS_DRAFT, MerchantFiling.STATUS_SIGN_COMPLETE, MerchantFiling.STATUS_EXCEPTION_RETURN]:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许退回',
                'error_code': 'invalid_status_return',
                'current_status': filing.status
            }, 400

    elif action == 'confirm':
        if user.role != User.ROLE_LEADER:
            return None, {
                'success': False,
                'error': '仅分管领导可确认签收',
                'error_code': 'wrong_role_confirm'
            }, 403
        if filing.status != MerchantFiling.STATUS_PENDING_SIGN:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许确认签收，仅【待签收】状态可签收',
                'error_code': 'invalid_status_confirm',
                'current_status': filing.status
            }, 400

    elif action == 'resubmit':
        if user.role != User.ROLE_COMMUNITY:
            return None, {
                'success': False,
                'error': '仅社区专干可重新提交备案单',
                'error_code': 'wrong_role_resubmit'
            }, 403
        if filing.status != MerchantFiling.STATUS_EXCEPTION_RETURN:
            return None, {
                'success': False,
                'error': f'当前状态【{filing.STATUS_NAMES.get(filing.status)}】不允许重新提交，仅【异常回传】状态可重新提交',
                'error_code': 'invalid_status_resubmit',
                'current_status': filing.status
            }, 400
        if not filing.has_materials:
            return None, {
                'success': False,
                'error': '备案材料未上传完整，请先上传备案材料后重新提交',
                'error_code': 'missing_materials'
            }, 400

    elif action == 'view':
        pass

    return filing, None, None


def validate_version(filing, expected_version):
    if expected_version and filing.version != int(expected_version):
        return {
            'success': False,
            'error': f'版本冲突：当前版本为 {filing.version}，您提交的版本为 {expected_version}，请刷新页面后重试',
            'error_code': 'version_conflict',
            'current_version': filing.version,
            'submitted_version': int(expected_version)
        }, 409
    return None, None


def validate_resubmit_evidence(filing):
    errors = []
    if not filing.has_materials:
        errors.append('备案材料不完整')
    if filing.workflow_stage in [MerchantFiling.STAGE_SITE_CHECK, MerchantFiling.STAGE_CONFIRM] and not filing.has_evidence:
        errors.append('现场核查证据不足')
    return errors


def generate_filing_no():
    from datetime import datetime
    from app import db
    prefix = 'SA' + datetime.now().strftime('%Y%m%d')
    last = MerchantFiling.query.filter(MerchantFiling.filing_no.like(prefix + '%')).order_by(
        MerchantFiling.filing_no.desc()).first()
    if last:
        seq = int(last.filing_no[-3:]) + 1
    else:
        seq = 1
    return f'{prefix}{seq:03d}'


def generate_batch_no():
    from datetime import datetime
    from app import db
    from models import ImportBatch
    prefix = 'BATCH' + datetime.now().strftime('%Y%m%d')
    last = ImportBatch.query.filter(ImportBatch.batch_no.like(prefix + '%')).order_by(
        ImportBatch.batch_no.desc()).first()
    if last:
        seq = int(last.batch_no[-3:]) + 1
    else:
        seq = 1
    return f'{prefix}{seq:03d}'
