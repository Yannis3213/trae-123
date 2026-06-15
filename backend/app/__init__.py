from flask import Flask, jsonify, g
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from functools import wraps
from datetime import datetime, timedelta

db = SQLAlchemy()

def create_app():
    from .config import Config
    app = Flask(__name__)
    app.config.from_object(Config)
    db.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": Config.CORS_ORIGINS}}, supports_credentials=True)
    from .models import User
    from . import routes
    app.register_blueprint(routes.bp, url_prefix='/api')
    @app.before_request
    def load_current_user():
        from .models import ROLE_INSPECTOR, ROLE_ENGINEER, ROLE_MANAGER
        user_id = None
        auth_header = None
        from flask import request
        auth_header = request.headers.get('X-User-Id')
        if auth_header:
            try:
                user_id = int(auth_header)
            except (ValueError, TypeError):
                user_id = None
        if user_id:
            user = User.query.get(user_id)
            if user:
                g.current_user = user
                return
        g.current_user = None
    @app.errorhandler(400)
    def bad_request(error):
        return jsonify({'error': '请求参数错误', 'message': str(error)}), 400
    @app.errorhandler(401)
    def unauthorized(error):
        return jsonify({'error': '未授权访问', 'message': str(error)}), 401
    @app.errorhandler(403)
    def forbidden(error):
        return jsonify({'error': '权限不足', 'message': str(error)}), 403
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({'error': '资源不存在', 'message': str(error)}), 404
    @app.errorhandler(409)
    def conflict(error):
        return jsonify({'error': '数据冲突', 'message': str(error)}), 409
    @app.errorhandler(422)
    def unprocessable(error):
        return jsonify({'error': '验证失败', 'message': str(error)}), 422
    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({'error': '服务器内部错误', 'message': str(error)}), 500
    @app.route('/api/health')
    def health_check():
        return jsonify({
            'status': 'ok',
            'backend_port': Config.BACKEND_PORT,
            'frontend_port': Config.FRONTEND_PORT,
            'timestamp': datetime.utcnow().isoformat()
        })
    return app

def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        from flask import g
        if not hasattr(g, 'current_user') or g.current_user is None:
            return jsonify({
                'error': 'unauthorized',
                'error_type': 'unauthorized',
                'message': '用户未登录，请先登录'
            }), 401
        return f(*args, **kwargs)
    return decorated

def require_roles(*roles):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            from flask import g
            if not hasattr(g, 'current_user') or g.current_user is None:
                return jsonify({
                    'error': 'unauthorized',
                    'error_type': 'unauthorized',
                    'message': '用户未登录，请先登录'
                }), 401
            if g.current_user.role not in roles:
                role_names = {
                    'inspector': '站点巡检员',
                    'engineer': '运维工程师',
                    'manager': '区域负责人'
                }
                allowed_names = [role_names.get(r, r) for r in roles]
                return jsonify({
                    'error': 'permission_denied',
                    'error_type': 'permission_denied',
                    'message': f'权限不足，需要以下角色之一：{", ".join(allowed_names)}。当前角色：{role_names.get(g.current_user.role, g.current_user.role)}'
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator

def validate_analysis_permission(node=None, action=None):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            from flask import g, request
            from .models import (
                PowerGenerationAnalysis, ProcessingRecord,
                ExceptionReason, AuditNote,
                NODE_REGISTRATION, NODE_VERIFICATION, NODE_REVIEW,
                NODE_NAMES, ACTION_NAMES,
                ROLE_INSPECTOR, ROLE_ENGINEER, ROLE_MANAGER,
                STATUS_PENDING, STATUS_APPROVED, STATUS_SYNCED,
                EXCEPTION_VERSION_CONFLICT, EXCEPTION_STATUS_CONFLICT,
                EXCEPTION_DUPLICATE_SUBMIT, EXCEPTION_PERMISSION_DENIED,
                ACTION_REVIEW, ACTION_APPROVE, ACTION_SYNC, ACTION_SUBMIT,
            )

            def _record_failed_operation(analysis, user, error_type, message, note_type):
                action_map = {
                    NODE_REGISTRATION: ACTION_SUBMIT,
                    NODE_VERIFICATION: ACTION_APPROVE,
                    NODE_REVIEW: ACTION_REVIEW,
                }
                act = action or action_map.get(node)
                record = ProcessingRecord(
                    analysis_id=analysis.id,
                    node=node or analysis.current_node,
                    node_name=NODE_NAMES.get(node or analysis.current_node, ''),
                    action=act,
                    action_name=ACTION_NAMES.get(act, act or '操作'),
                    user_id=user.id,
                    previous_status=analysis.status,
                    new_status=analysis.status,
                    previous_handler_id=analysis.current_handler_id,
                    new_handler_id=analysis.current_handler_id,
                    version_before=analysis.version,
                    version_after=analysis.version,
                    is_failed=True,
                    failure_reason=error_type,
                )
                db.session.add(record)
                db.session.flush()
                ex_type_names = {
                    EXCEPTION_VERSION_CONFLICT: '版本冲突',
                    EXCEPTION_STATUS_CONFLICT: '状态冲突',
                    EXCEPTION_PERMISSION_DENIED: '无操作权限',
                }
                exception = ExceptionReason(
                    analysis_id=analysis.id,
                    exception_type=error_type,
                    exception_type_name=ex_type_names.get(error_type, error_type),
                    description=message,
                    user_id=user.id,
                    processing_record_id=record.id,
                )
                db.session.add(exception)
                audit = AuditNote(
                    analysis_id=analysis.id,
                    user_id=user.id,
                    note_type=note_type,
                    content=message,
                    reference_record_id=record.id,
                )
                db.session.add(audit)
                db.session.flush()
                return record, exception

            analysis_id = kwargs.get('analysis_id')
            if not analysis_id and request.is_json:
                data = request.get_json()
                analysis_id = data.get('analysis_id') if data else None
            if not analysis_id:
                return jsonify({
                    'error': 'missing_analysis_id',
                    'message': '缺少发电分析单ID'
                }), 400
            analysis = PowerGenerationAnalysis.query.get(analysis_id)
            if not analysis:
                return jsonify({
                    'error': 'analysis_not_found',
                    'message': '发电分析单不存在'
                }), 404
            user = g.current_user
            if request.is_json:
                data = request.get_json() or {}
                client_version = data.get('version')
                if client_version is not None and client_version != analysis.version:
                    msg = f'版本冲突：当前版本为 {analysis.version}，您提交的版本为 {client_version}，请刷新页面后重试'
                    record, exception = _record_failed_operation(
                        analysis, user, EXCEPTION_VERSION_CONFLICT, msg, 'version_conflict'
                    )
                    db.session.commit()
                    return jsonify({
                        'error': EXCEPTION_VERSION_CONFLICT,
                        'error_type': EXCEPTION_VERSION_CONFLICT,
                        'message': msg,
                        'current_version': analysis.version,
                        'client_version': client_version,
                        'exception_id': exception.id,
                        'record_id': record.id,
                        'analysis': analysis.to_dict(include_details=True),
                    }), 409
            if analysis.status == STATUS_SYNCED:
                msg = '该发电分析单已同步归档，无法再进行修改'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_STATUS_CONFLICT, msg, 'status_conflict'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_STATUS_CONFLICT,
                    'error_type': EXCEPTION_STATUS_CONFLICT,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 409
            if node == NODE_REGISTRATION and user.role != ROLE_INSPECTOR:
                msg = '只有站点巡检员可以处理登记节点'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_PERMISSION_DENIED, msg, 'permission_denied'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_PERMISSION_DENIED,
                    'error_type': EXCEPTION_PERMISSION_DENIED,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 403
            if node == NODE_VERIFICATION and user.role != ROLE_ENGINEER:
                msg = '只有运维工程师可以处理过程核验节点'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_PERMISSION_DENIED, msg, 'permission_denied'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_PERMISSION_DENIED,
                    'error_type': EXCEPTION_PERMISSION_DENIED,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 403
            if node == NODE_REVIEW and user.role != ROLE_MANAGER:
                msg = '只有区域负责人可以处理复核归档节点'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_PERMISSION_DENIED, msg, 'permission_denied'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_PERMISSION_DENIED,
                    'error_type': EXCEPTION_PERMISSION_DENIED,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 403
            if analysis.current_node != node:
                node_names = {
                    NODE_REGISTRATION: '发电分析单登记',
                    NODE_VERIFICATION: '过程核验',
                    NODE_REVIEW: '复核归档'
                }
                msg = f'当前处理节点不匹配：当前节点为{node_names.get(analysis.current_node, analysis.current_node)}，无法进行{node_names.get(node, node)}操作'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_STATUS_CONFLICT, msg, 'status_conflict'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_STATUS_CONFLICT,
                    'error_type': EXCEPTION_STATUS_CONFLICT,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 409
            if analysis.current_handler_id and analysis.current_handler_id != user.id:
                handler_name = analysis.current_handler.name if analysis.current_handler else '未知用户'
                msg = f'该单据当前处理人为 {handler_name}，您无权处理此单据'
                record, exception = _record_failed_operation(
                    analysis, user, EXCEPTION_PERMISSION_DENIED, msg, 'permission_denied'
                )
                db.session.commit()
                return jsonify({
                    'error': EXCEPTION_PERMISSION_DENIED,
                    'error_type': EXCEPTION_PERMISSION_DENIED,
                    'message': msg,
                    'exception_id': exception.id,
                    'record_id': record.id,
                    'analysis': analysis.to_dict(include_details=True),
                }), 403
            g.analysis = analysis
            return f(*args, **kwargs)
        return decorated
    return decorator

def update_warning_status(analysis):
    from .models import WARNING_NORMAL, WARNING_WARNING, WARNING_OVERDUE
    from .config import Config
    now = datetime.utcnow()
    deadline = analysis.deadline
    if deadline is None:
        return
    days_left = (deadline.date() - now.date()).days
    if now > deadline:
        analysis.warning_status = WARNING_OVERDUE
        analysis.is_overdue = True
    elif days_left <= Config.WARNING_DAYS:
        analysis.warning_status = WARNING_WARNING
        analysis.is_overdue = False
    else:
        analysis.warning_status = WARNING_NORMAL
        analysis.is_overdue = False

def check_timeout(analysis, node, processing_time):
    from .models import ProcessingRecord
    from .config import Config
    timeout_threshold = timedelta(hours=Config.PROCESS_TIMEOUT_HOURS)
    last_record = ProcessingRecord.query.filter_by(
        analysis_id=analysis.id,
        node=node
    ).order_by(ProcessingRecord.created_at.desc()).first()
    if last_record and last_record.processing_time:
        time_diff = processing_time - last_record.processing_time
        if time_diff > timeout_threshold:
            return True, last_record.user_id
    return False, None
