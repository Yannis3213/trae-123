from flask import Blueprint, request, jsonify, g, current_app
from datetime import datetime, timedelta
import os
import uuid
from werkzeug.utils import secure_filename

from . import db, require_auth, require_roles, validate_analysis_permission, update_warning_status, check_timeout
from .models import (
    User, PowerGenerationAnalysis, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    ROLE_INSPECTOR, ROLE_ENGINEER, ROLE_MANAGER,
    STATUS_PENDING, STATUS_APPROVED, STATUS_SYNCED, STATUS_LABELS,
    NODE_REGISTRATION, NODE_VERIFICATION, NODE_REVIEW, NODE_NAMES,
    EXCEPTION_MISSING_EVIDENCE, EXCEPTION_OVERDUE, EXCEPTION_RETURNED,
    EXCEPTION_STATUS_CONFLICT, EXCEPTION_VERSION_CONFLICT,
    EXCEPTION_DUPLICATE_SUBMIT, EXCEPTION_PERMISSION_DENIED,
    WARNING_NORMAL, WARNING_WARNING, WARNING_OVERDUE,
    ACTION_SUBMIT, ACTION_APPROVE, ACTION_RETURN, ACTION_REVIEW, ACTION_SYNC, ACTION_CORRECT,
    ACTION_EXCEPTION_RESOLVE,
    ACTION_NAMES
)

def _record_failed_operation(analysis, user, node, action, error_type, message, note_type='missing_evidence'):
    """统一写入失败操作的三表记录：ProcessingRecord + ExceptionReason + AuditNote"""
    from .models import NODE_NAMES, ACTION_NAMES, EXCEPTION_TYPE_NAMES
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=node,
        node_name=NODE_NAMES.get(node, ''),
        action=action,
        action_name=ACTION_NAMES.get(action, action),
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
    exception = ExceptionReason(
        analysis_id=analysis.id,
        exception_type=error_type,
        exception_type_name=EXCEPTION_TYPE_NAMES.get(error_type, error_type),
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

bp = Blueprint('api', __name__)

EXCEPTION_TYPE_NAMES = {
    EXCEPTION_MISSING_EVIDENCE: '缺少证据材料',
    EXCEPTION_OVERDUE: '单据逾期',
    EXCEPTION_RETURNED: '退回补正',
    EXCEPTION_STATUS_CONFLICT: '状态冲突',
    EXCEPTION_VERSION_CONFLICT: '版本冲突',
    EXCEPTION_DUPLICATE_SUBMIT: '重复提交',
    EXCEPTION_PERMISSION_DENIED: '权限不足',
}

REQUIRED_EVIDENCE_CATEGORIES = ['operation_log', 'meter_reading', 'abnormal_report']

@bp.route('/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    if not username:
        return jsonify({
            'error': 'missing_username',
            'message': '请输入用户名'
        }), 400
    user = User.query.filter_by(username=username).first()
    if not user:
        return jsonify({
            'error': 'user_not_found',
            'message': '用户不存在'
        }), 404
    role_names = {
        ROLE_INSPECTOR: '站点巡检员',
        ROLE_ENGINEER: '运维工程师',
        ROLE_MANAGER: '区域负责人'
    }
    return jsonify({
        'success': True,
        'user': user.to_dict(),
        'role_name': role_names.get(user.role, user.role)
    })

@bp.route('/auth/users', methods=['GET'])
@require_auth
def get_users():
    role = request.args.get('role')
    query = User.query
    if role:
        query = query.filter_by(role=role)
    users = query.all()
    role_names = {
        ROLE_INSPECTOR: '站点巡检员',
        ROLE_ENGINEER: '运维工程师',
        ROLE_MANAGER: '区域负责人'
    }
    return jsonify({
        'users': [{
            **u.to_dict(),
            'role_name': role_names.get(u.role, u.role)
        } for u in users]
    })

@bp.route('/auth/current', methods=['GET'])
@require_auth
def get_current_user():
    role_names = {
        ROLE_INSPECTOR: '站点巡检员',
        ROLE_ENGINEER: '运维工程师',
        ROLE_MANAGER: '区域负责人'
    }
    return jsonify({
        'user': g.current_user.to_dict(),
        'role_name': role_names.get(g.current_user.role, g.current_user.role)
    })

@bp.route('/analyses', methods=['GET'])
@require_auth
def get_analyses():
    user = g.current_user
    query = PowerGenerationAnalysis.query
    status = request.args.get('status')
    station = request.args.get('station')
    month = request.args.get('month')
    warning_status = request.args.get('warning_status')
    current_node = request.args.get('current_node')
    if status:
        query = query.filter_by(status=status)
    if station:
        query = query.filter(PowerGenerationAnalysis.station_name.contains(station))
    if month:
        query = query.filter_by(month=month)
    if warning_status:
        query = query.filter_by(warning_status=warning_status)
    if current_node:
        query = query.filter_by(current_node=current_node)
    if user.role == ROLE_INSPECTOR:
        query = query.filter(PowerGenerationAnalysis.registration_user_id == user.id)
    elif user.role == ROLE_ENGINEER:
        query = query.filter(
            (PowerGenerationAnalysis.current_node == NODE_VERIFICATION) &
            ((PowerGenerationAnalysis.current_handler_id == user.id) |
             (PowerGenerationAnalysis.current_handler_id.is_(None)))
        )
    elif user.role == ROLE_MANAGER:
        query = query.filter(PowerGenerationAnalysis.current_node == NODE_REVIEW)
    analyses = query.order_by(PowerGenerationAnalysis.created_at.desc()).all()
    for analysis in analyses:
        update_warning_status(analysis)
    db.session.commit()
    return jsonify({
        'analyses': [a.to_dict(include_details=False) for a in analyses]
    })

@bp.route('/analyses/stats', methods=['GET'])
@require_auth
def get_analysis_stats():
    user = g.current_user
    query = PowerGenerationAnalysis.query
    if user.role == ROLE_INSPECTOR:
        query = query.filter(PowerGenerationAnalysis.registration_user_id == user.id)
    elif user.role == ROLE_ENGINEER:
        query = query.filter(
            db.or_(
                PowerGenerationAnalysis.verification_user_id == user.id,
                PowerGenerationAnalysis.current_handler_id == user.id,
                PowerGenerationAnalysis.current_node == NODE_VERIFICATION,
            )
        )
    analyses = query.all()
    for analysis in analyses:
        update_warning_status(analysis)
    db.session.commit()
    stats = {
        'total': len(analyses),
        STATUS_PENDING: 0,
        STATUS_APPROVED: 0,
        STATUS_SYNCED: 0,
        WARNING_NORMAL: 0,
        WARNING_WARNING: 0,
        WARNING_OVERDUE: 0,
        'by_node': {
            NODE_REGISTRATION: 0,
            NODE_VERIFICATION: 0,
            NODE_REVIEW: 0,
        },
        'my_pending': 0,
    }
    for a in analyses:
        if a.status in stats:
            stats[a.status] += 1
        if a.warning_status in stats:
            stats[a.warning_status] += 1
        if a.current_node in stats['by_node']:
            stats['by_node'][a.current_node] += 1
        if a.current_handler_id == user.id and a.status == STATUS_PENDING:
            stats['my_pending'] += 1
    stats['pending_total'] = stats[STATUS_PENDING]
    stats['overdue_count'] = sum(1 for a in analyses if a.is_overdue)
    stats['returned_count'] = sum(
        1 for a in analyses
        if any(not er.resolved and er.exception_type == EXCEPTION_RETURNED for er in a.exception_reasons)
    )
    stats['pending'] = stats[STATUS_PENDING]
    stats['approved'] = stats[STATUS_APPROVED]
    stats['synced'] = stats[STATUS_SYNCED]
    stats['overdue'] = stats['overdue_count']
    stats['returned'] = stats['returned_count']
    return jsonify({'stats': stats})

@bp.route('/analyses/<int:analysis_id>', methods=['GET'])
@require_auth
def get_analysis_detail(analysis_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return jsonify({
            'error': 'analysis_not_found',
            'message': '发电分析单不存在'
        }), 404
    update_warning_status(analysis)
    db.session.commit()
    user = g.current_user
    can_process = False
    if analysis.current_handler_id == user.id and analysis.status != STATUS_SYNCED:
        can_process = True
    elif analysis.current_node == NODE_VERIFICATION and user.role == ROLE_ENGINEER and not analysis.current_handler_id:
        can_process = True
    return jsonify({
        'analysis': analysis.to_dict(include_details=True),
        'can_process': can_process,
        'status_labels': STATUS_LABELS,
    })

@bp.route('/analyses', methods=['POST'])
@require_roles(ROLE_INSPECTOR)
def create_analysis():
    data = request.get_json()
    required_fields = ['station_name', 'month', 'power_generation', 'theoretical_power']
    missing_fields = [f for f in required_fields if not data.get(f)]
    if missing_fields:
        return jsonify({
            'error': 'missing_required_fields',
            'message': f'缺少必填字段：{", ".join(missing_fields)}'
        }), 400
    user = g.current_user
    month = data.get('month')
    existing = PowerGenerationAnalysis.query.filter_by(
        station_name=data.get('station_name'),
        month=month
    ).first()
    if existing:
        return jsonify({
            'error': EXCEPTION_DUPLICATE_SUBMIT,
            'error_type': EXCEPTION_DUPLICATE_SUBMIT,
            'message': f'该站点{month}月的发电分析单已存在，请勿重复创建'
        }), 409
    try:
        power_generation = float(data.get('power_generation'))
        theoretical_power = float(data.get('theoretical_power'))
        efficiency = (power_generation / theoretical_power * 100) if theoretical_power > 0 else 0
    except (ValueError, TypeError):
        return jsonify({
            'error': 'invalid_numeric_fields',
            'message': '发电量和理论发电量必须为有效数字'
        }), 400
    analysis_no = f'PV-{month}-{uuid.uuid4().hex[:8].upper()}'
    deadline_days = data.get('deadline_days', 5)
    try:
        deadline_days = int(deadline_days)
    except (ValueError, TypeError):
        deadline_days = 5
    deadline = datetime.utcnow() + timedelta(days=deadline_days)
    analysis = PowerGenerationAnalysis(
        analysis_no=analysis_no,
        station_name=data.get('station_name'),
        month=month,
        power_generation=power_generation,
        theoretical_power=theoretical_power,
        efficiency=efficiency,
        abnormal_loss=float(data.get('abnormal_loss', 0)),
        status=STATUS_PENDING,
        current_node=NODE_REGISTRATION,
        current_handler_id=user.id,
        registration_user_id=user.id,
        deadline=deadline,
        version=1,
    )
    update_warning_status(analysis)
    db.session.add(analysis)
    db.session.flush()
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_REGISTRATION,
        node_name=NODE_NAMES[NODE_REGISTRATION],
        action=ACTION_SUBMIT,
        action_name=ACTION_NAMES[ACTION_SUBMIT],
        user_id=user.id,
        previous_status=None,
        new_status=STATUS_PENDING,
        previous_handler_id=None,
        new_handler_id=user.id,
        version_before=None,
        version_after=1,
        comment=data.get('comment', ''),
        processing_time=datetime.utcnow(),
    )
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='create',
        content=f'创建发电分析单，编号：{analysis_no}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': '发电分析单创建成功'
    }), 201

@bp.route('/analyses/<int:analysis_id>/evidence/check', methods=['GET'])
@require_auth
def check_evidence(analysis_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return jsonify({
            'error': 'analysis_not_found',
            'message': '发电分析单不存在'
        }), 404
    attachments = analysis.attachments.all()
    provided_categories = set(a.category for a in attachments if a.category)
    missing_categories = [c for c in REQUIRED_EVIDENCE_CATEGORIES if c not in provided_categories]
    category_names = {
        'operation_log': '运行日志',
        'meter_reading': '电表读数',
        'abnormal_report': '异常报告',
    }
    missing_names = [category_names.get(c, c) for c in missing_categories]
    return jsonify({
        'has_all_evidence': len(missing_categories) == 0,
        'missing_categories': missing_categories,
        'missing_names': missing_names,
        'provided_categories': list(provided_categories),
        'attachments': [a.to_dict() for a in attachments],
    })

@bp.route('/analyses/<int:analysis_id>/registration/submit', methods=['POST'])
@require_roles(ROLE_INSPECTOR)
@validate_analysis_permission(node=NODE_REGISTRATION)
def submit_registration(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    evidence_check = check_evidence_logic(analysis_id)
    if not evidence_check['has_all_evidence']:
        message = f'证据材料不完整，缺少：{", ".join(evidence_check["missing_names"])}。请上传所有必备证据后再提交。'
        record, exception = _record_failed_operation(
            analysis, user, NODE_REGISTRATION, ACTION_SUBMIT,
            EXCEPTION_MISSING_EVIDENCE, message, note_type='missing_evidence'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_MISSING_EVIDENCE,
            'error_type': EXCEPTION_MISSING_EVIDENCE,
            'message': message,
            'missing_evidence': evidence_check['missing_categories'],
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    update_warning_status(analysis)
    if analysis.is_overdue:
        processing_time = datetime.utcnow()
        record = ProcessingRecord(
            analysis_id=analysis.id,
            node=NODE_REGISTRATION,
            node_name=NODE_NAMES[NODE_REGISTRATION],
            action=ACTION_SUBMIT,
            action_name=ACTION_NAMES[ACTION_SUBMIT],
            user_id=user.id,
            previous_status=analysis.status,
            new_status=analysis.status,
            previous_handler_id=analysis.current_handler_id,
            new_handler_id=analysis.current_handler_id,
            version_before=analysis.version,
            version_after=analysis.version,
            comment='提交拦截：单据已逾期，操作被拒绝',
            processing_time=processing_time,
            is_failed=True,
            failure_reason=EXCEPTION_OVERDUE,
        )
        db.session.add(record)
        db.session.flush()
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_OVERDUE,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
            description='提交时检测到单据已逾期，已拦截，无法提交。',
            user_id=user.id,
            processing_record_id=record.id,
        )
        db.session.add(exception)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='overdue_blocked',
            content='提交被拦截：单据已逾期，请先处理逾期问题。',
            reference_record_id=record.id,
        )
        db.session.add(audit)
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_OVERDUE,
            'error_type': EXCEPTION_OVERDUE,
            'message': '该单据已逾期，无法提交。请在详情页处理逾期问题后重试。',
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    engineers = User.query.filter_by(role=ROLE_ENGINEER).all()
    if not engineers:
        return jsonify({
            'error': 'no_engineer_available',
            'message': '系统中没有运维工程师，无法分配处理人'
        }), 500
    target_engineer = engineers[0]
    if len(engineers) > 1 and user.station:
        for e in engineers:
            if e.station == user.station:
                target_engineer = e
                break
    old_version = analysis.version
    old_status = analysis.status
    old_handler = analysis.current_handler_id
    old_node = analysis.current_node
    analysis.current_node = NODE_VERIFICATION
    analysis.current_handler_id = target_engineer.id
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    is_timeout, timeout_responsible = check_timeout(analysis, old_node, processing_time)
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_REGISTRATION,
        node_name=NODE_NAMES[NODE_REGISTRATION],
        action=ACTION_SUBMIT,
        action_name=ACTION_NAMES[ACTION_SUBMIT],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_PENDING,
        previous_handler_id=old_handler,
        new_handler_id=target_engineer.id,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', ''),
        correction_reason=data.get('correction_reason'),
        processing_time=processing_time,
        is_timeout=is_timeout,
        timeout_responsible_id=timeout_responsible if is_timeout else None,
    )
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='node_transition',
        content=f'提交至过程核验节点，处理人：{target_engineer.name}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    for er in analysis.exception_reasons.filter_by(resolved=False).all():
        if er.exception_type in [EXCEPTION_MISSING_EVIDENCE, EXCEPTION_RETURNED]:
            er.resolved = True
            er.resolved_at = processing_time
            er.resolved_by = user.id
            er.resolution_note = '证据已补全，提交至下一节点'
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': f'已提交至运维工程师 {target_engineer.name} 进行过程核验',
        'record_id': record.id,
    })

@bp.route('/analyses/<int:analysis_id>/verification/approve', methods=['POST'])
@require_roles(ROLE_ENGINEER)
@validate_analysis_permission(node=NODE_VERIFICATION)
def approve_verification(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    evidence_check = check_evidence_logic(analysis_id)
    if not evidence_check['has_all_evidence']:
        message = f'证据材料不完整，缺少：{", ".join(evidence_check["missing_names"])}。请要求巡检员补全证据后再核验。'
        record, exception = _record_failed_operation(
            analysis, user, NODE_VERIFICATION, ACTION_APPROVE,
            EXCEPTION_MISSING_EVIDENCE, message, note_type='missing_evidence'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_MISSING_EVIDENCE,
            'error_type': EXCEPTION_MISSING_EVIDENCE,
            'message': message,
            'missing_evidence': evidence_check['missing_categories'],
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    update_warning_status(analysis)
    if analysis.is_overdue:
        processing_time = datetime.utcnow()
        record = ProcessingRecord(
            analysis_id=analysis.id,
            node=NODE_VERIFICATION,
            node_name=NODE_NAMES[NODE_VERIFICATION],
            action=ACTION_APPROVE,
            action_name=ACTION_NAMES[ACTION_APPROVE],
            user_id=user.id,
            previous_status=analysis.status,
            new_status=analysis.status,
            previous_handler_id=analysis.current_handler_id,
            new_handler_id=analysis.current_handler_id,
            version_before=analysis.version,
            version_after=analysis.version,
            comment='核验拦截：单据已逾期，操作被拒绝',
            processing_time=processing_time,
            is_failed=True,
            failure_reason=EXCEPTION_OVERDUE,
        )
        db.session.add(record)
        db.session.flush()
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_OVERDUE,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
            description='过程核验时检测到单据已逾期，已拦截，无法通过核验。',
            user_id=user.id,
            processing_record_id=record.id,
        )
        db.session.add(exception)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='overdue_blocked',
            content='核验通过被拦截：单据已逾期，请先处理逾期问题。',
            reference_record_id=record.id,
        )
        db.session.add(audit)
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_OVERDUE,
            'error_type': EXCEPTION_OVERDUE,
            'message': '该单据已逾期，无法核验通过。请先处理逾期问题。',
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    is_overdue_before = analysis.is_overdue
    managers = User.query.filter_by(role=ROLE_MANAGER).all()
    if not managers:
        return jsonify({
            'error': 'no_manager_available',
            'message': '系统中没有区域负责人，无法分配处理人'
        }), 500
    target_manager = managers[0]
    old_version = analysis.version
    old_status = analysis.status
    old_handler = analysis.current_handler_id
    old_node = analysis.current_node
    analysis.current_node = NODE_REVIEW
    analysis.current_handler_id = target_manager.id
    analysis.status = STATUS_PENDING
    analysis.verification_user_id = user.id
    analysis.verification_at = datetime.utcnow()
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    is_timeout, timeout_responsible = check_timeout(analysis, old_node, processing_time)
    if is_overdue_before:
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_OVERDUE,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
            description='过程核验节点处理超时，已逾期。',
            user_id=user.id,
        )
        db.session.add(exception)
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_VERIFICATION,
        node_name=NODE_NAMES[NODE_VERIFICATION],
        action=ACTION_APPROVE,
        action_name=ACTION_NAMES[ACTION_APPROVE],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_PENDING,
        previous_handler_id=old_handler,
        new_handler_id=target_manager.id,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', ''),
        processing_time=processing_time,
        is_timeout=is_timeout,
        timeout_responsible_id=timeout_responsible if is_timeout else None,
    )
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='verification',
        content=f'过程核验通过，提交至区域负责人 {target_manager.name} 复核',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': f'核验通过，已提交至区域负责人 {target_manager.name} 复核',
        'record_id': record.id,
    })

@bp.route('/analyses/<int:analysis_id>/verification/return', methods=['POST'])
@require_roles(ROLE_ENGINEER)
@validate_analysis_permission(node=NODE_VERIFICATION)
def return_verification(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    return_opinion = data.get('return_opinion')
    if not return_opinion:
        return jsonify({
            'error': 'missing_return_opinion',
            'error_type': 'missing_return_opinion',
            'message': '退回时必须填写退回意见',
            'analysis': analysis.to_dict(include_details=True),
        }), 400
    old_version = analysis.version
    old_status = analysis.status
    old_handler = analysis.current_handler_id
    old_node = analysis.current_node
    analysis.current_node = NODE_REGISTRATION
    analysis.current_handler_id = analysis.registration_user_id
    analysis.status = STATUS_PENDING
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    is_timeout, timeout_responsible = check_timeout(analysis, old_node, processing_time)
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_VERIFICATION,
        node_name=NODE_NAMES[NODE_VERIFICATION],
        action=ACTION_RETURN,
        action_name=ACTION_NAMES[ACTION_RETURN],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_PENDING,
        previous_handler_id=old_handler,
        new_handler_id=analysis.registration_user_id,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', ''),
        return_opinion=return_opinion,
        processing_time=processing_time,
        is_timeout=is_timeout,
        timeout_responsible_id=timeout_responsible if is_timeout else None,
    )
    db.session.add(record)
    exception = ExceptionReason(
        analysis_id=analysis.id,
        exception_type=EXCEPTION_RETURNED,
        exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_RETURNED],
        description=f'退回补正：{return_opinion}',
        user_id=user.id,
        processing_record_id=record.id,
    )
    db.session.add(exception)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='return',
        content=f'退回至登记节点：{return_opinion}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': f'已退回至巡检员 {analysis.registration_user.name} 补正',
        'record_id': record.id,
        'exception_id': exception.id,
    })

@bp.route('/analyses/<int:analysis_id>/review/approve', methods=['POST'])
@require_roles(ROLE_MANAGER)
@validate_analysis_permission(node=NODE_REVIEW)
def approve_review(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    evidence_check = check_evidence_logic(analysis_id)
    if not evidence_check['has_all_evidence']:
        message = f'证据材料不完整，缺少：{", ".join(evidence_check["missing_names"])}。无法完成复核。'
        record, exception = _record_failed_operation(
            analysis, user, NODE_REVIEW, ACTION_REVIEW,
            EXCEPTION_MISSING_EVIDENCE, message, note_type='missing_evidence'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_MISSING_EVIDENCE,
            'error_type': EXCEPTION_MISSING_EVIDENCE,
            'message': message,
            'missing_evidence': evidence_check['missing_categories'],
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    update_warning_status(analysis)
    if analysis.is_overdue:
        processing_time = datetime.utcnow()
        record = ProcessingRecord(
            analysis_id=analysis.id,
            node=NODE_REVIEW,
            node_name=NODE_NAMES[NODE_REVIEW],
            action=ACTION_REVIEW,
            action_name=ACTION_NAMES[ACTION_REVIEW],
            user_id=user.id,
            previous_status=analysis.status,
            new_status=analysis.status,
            previous_handler_id=analysis.current_handler_id,
            new_handler_id=analysis.current_handler_id,
            version_before=analysis.version,
            version_after=analysis.version,
            comment='复核拦截：单据已逾期，操作被拒绝',
            processing_time=processing_time,
            is_failed=True,
            failure_reason=EXCEPTION_OVERDUE,
        )
        db.session.add(record)
        db.session.flush()
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_OVERDUE,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
            description='复核通过时检测到单据已逾期，已拦截，无法复核通过。',
            user_id=user.id,
            processing_record_id=record.id,
        )
        db.session.add(exception)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='overdue_blocked',
            content='复核通过被拦截：单据已逾期，请先处理逾期问题。',
            reference_record_id=record.id,
        )
        db.session.add(audit)
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_OVERDUE,
            'error_type': EXCEPTION_OVERDUE,
            'message': '该单据已逾期，无法复核通过。请先处理逾期问题。',
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    old_version = analysis.version
    old_status = analysis.status
    old_handler = analysis.current_handler_id
    old_node = analysis.current_node
    analysis.current_node = NODE_REVIEW
    analysis.current_handler_id = None
    analysis.status = STATUS_APPROVED
    analysis.review_user_id = user.id
    analysis.review_at = datetime.utcnow()
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    is_timeout, timeout_responsible = check_timeout(analysis, old_node, processing_time)
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_REVIEW,
        node_name=NODE_NAMES[NODE_REVIEW],
        action=ACTION_REVIEW,
        action_name=ACTION_NAMES[ACTION_REVIEW],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_APPROVED,
        previous_handler_id=old_handler,
        new_handler_id=None,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', ''),
        processing_time=processing_time,
        is_timeout=is_timeout,
        timeout_responsible_id=timeout_responsible if is_timeout else None,
    )
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='review',
        content='复核通过，状态更新为"审核通过"',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    for er in analysis.exception_reasons.filter_by(resolved=False).all():
        er.resolved = True
        er.resolved_at = processing_time
        er.resolved_by = user.id
        er.resolution_note = '复核通过，异常已解决'
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': '复核通过，状态已更新为"审核通过"',
        'record_id': record.id,
    })

@bp.route('/analyses/<int:analysis_id>/review/return', methods=['POST'])
@require_roles(ROLE_MANAGER)
@validate_analysis_permission(node=NODE_REVIEW)
def return_review(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    return_opinion = data.get('return_opinion')
    if not return_opinion:
        return jsonify({
            'error': 'missing_return_opinion',
            'error_type': 'missing_return_opinion',
            'message': '退回时必须填写退回意见',
            'analysis': analysis.to_dict(include_details=True),
        }), 400
    old_version = analysis.version
    old_status = analysis.status
    old_handler = analysis.current_handler_id
    analysis.current_node = NODE_VERIFICATION
    analysis.current_handler_id = analysis.verification_user_id
    analysis.status = STATUS_PENDING
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_REVIEW,
        node_name=NODE_NAMES[NODE_REVIEW],
        action=ACTION_RETURN,
        action_name=ACTION_NAMES[ACTION_RETURN],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_PENDING,
        previous_handler_id=old_handler,
        new_handler_id=analysis.verification_user_id,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', ''),
        return_opinion=return_opinion,
        processing_time=processing_time,
    )
    db.session.add(record)
    exception = ExceptionReason(
        analysis_id=analysis.id,
        exception_type=EXCEPTION_RETURNED,
        exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_RETURNED],
        description=f'复核退回补正：{return_opinion}',
        user_id=user.id,
        processing_record_id=record.id,
    )
    db.session.add(exception)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='return',
        content=f'复核退回至核验节点：{return_opinion}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': f'已退回至运维工程师 {analysis.verification_user.name} 重新核验',
        'record_id': record.id,
        'exception_id': exception.id,
    })

@bp.route('/analyses/<int:analysis_id>/sync', methods=['POST'])
@require_roles(ROLE_MANAGER)
@validate_analysis_permission(node=NODE_REVIEW, action=ACTION_SYNC)
def sync_analysis(analysis_id):
    analysis = g.analysis
    user = g.current_user
    data = request.get_json() or {}
    client_version = data.get('version')
    if client_version is not None and client_version != analysis.version:
        message = f'版本冲突：当前版本为 {analysis.version}，您提交的版本为 {client_version}。请刷新页面后重试。'
        record, exception = _record_failed_operation(
            analysis, user, NODE_REVIEW, ACTION_SYNC,
            EXCEPTION_VERSION_CONFLICT, message, note_type='version_conflict'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_VERSION_CONFLICT,
            'error_type': EXCEPTION_VERSION_CONFLICT,
            'message': message,
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 409
    if analysis.status != STATUS_APPROVED:
        message = f'只有"审核通过"状态的单据才能同步归档，当前状态：{analysis.status}'
        record, exception = _record_failed_operation(
            analysis, user, NODE_REVIEW, ACTION_SYNC,
            EXCEPTION_STATUS_CONFLICT, message, note_type='status_conflict'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_STATUS_CONFLICT,
            'error_type': EXCEPTION_STATUS_CONFLICT,
            'message': message,
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 409
    evidence_check = check_evidence_logic(analysis_id)
    if not evidence_check['has_all_evidence']:
        message = f'证据材料不完整，缺少：{", ".join(evidence_check["missing_names"])}。无法同步归档。'
        record, exception = _record_failed_operation(
            analysis, user, NODE_REVIEW, ACTION_SYNC,
            EXCEPTION_MISSING_EVIDENCE, message, note_type='missing_evidence'
        )
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_MISSING_EVIDENCE,
            'error_type': EXCEPTION_MISSING_EVIDENCE,
            'message': message,
            'missing_evidence': evidence_check['missing_categories'],
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    update_warning_status(analysis)
    if analysis.is_overdue:
        processing_time = datetime.utcnow()
        record = ProcessingRecord(
            analysis_id=analysis.id,
            node=NODE_REVIEW,
            node_name=NODE_NAMES[NODE_REVIEW],
            action=ACTION_SYNC,
            action_name=ACTION_NAMES[ACTION_SYNC],
            user_id=user.id,
            previous_status=analysis.status,
            new_status=analysis.status,
            previous_handler_id=analysis.current_handler_id,
            new_handler_id=analysis.current_handler_id,
            version_before=analysis.version,
            version_after=analysis.version,
            comment='同步拦截：单据已逾期，操作被拒绝',
            processing_time=processing_time,
            is_failed=True,
            failure_reason=EXCEPTION_OVERDUE,
        )
        db.session.add(record)
        db.session.flush()
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_OVERDUE,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
            description='同步归档时检测到单据已逾期，已拦截，无法同步。',
            user_id=user.id,
            processing_record_id=record.id,
        )
        db.session.add(exception)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='overdue_blocked',
            content='同步归档被拦截：单据已逾期，请先处理逾期问题。',
            reference_record_id=record.id,
        )
        db.session.add(audit)
        db.session.commit()
        return jsonify({
            'error': EXCEPTION_OVERDUE,
            'error_type': EXCEPTION_OVERDUE,
            'message': '该单据已逾期，无法同步归档。请先处理逾期问题。',
            'exception_id': exception.id,
            'record_id': record.id,
            'analysis': analysis.to_dict(include_details=True),
        }), 422
    old_version = analysis.version
    old_status = analysis.status
    analysis.status = STATUS_SYNCED
    analysis.version = old_version + 1
    processing_time = datetime.utcnow()
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=NODE_REVIEW,
        node_name=NODE_NAMES[NODE_REVIEW],
        action=ACTION_SYNC,
        action_name=ACTION_NAMES[ACTION_SYNC],
        user_id=user.id,
        previous_status=old_status,
        new_status=STATUS_SYNCED,
        previous_handler_id=None,
        new_handler_id=None,
        version_before=old_version,
        version_after=analysis.version,
        comment=data.get('comment', '同步归档'),
        processing_time=processing_time,
    )
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='sync',
        content='发电分析单已同步归档',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'analysis': analysis.to_dict(include_details=True),
        'message': '发电分析单已同步归档',
        'record_id': record.id,
    })

@bp.route('/analyses/batch/process', methods=['POST'])
@require_auth
def batch_process():
    user = g.current_user
    data = request.get_json() or {}
    analysis_ids = data.get('analysis_ids', [])
    action = data.get('action')
    if not analysis_ids:
        return jsonify({
            'error': 'missing_analysis_ids',
            'message': '请选择要批量处理的单据'
        }), 400
    if not action:
        return jsonify({
            'error': 'missing_action',
            'message': '请指定批量处理操作'
        }), 400
    allowed_actions = []
    if user.role == ROLE_INSPECTOR:
        allowed_actions = ['submit']
    elif user.role == ROLE_ENGINEER:
        allowed_actions = ['approve', 'return']
    elif user.role == ROLE_MANAGER:
        allowed_actions = ['review_approve', 'review_return', 'sync']
    if action not in allowed_actions:
        return jsonify({
            'error': EXCEPTION_PERMISSION_DENIED,
            'error_type': EXCEPTION_PERMISSION_DENIED,
            'message': f'当前角色不支持该批量操作'
        }), 403
    results = []
    for aid in analysis_ids:
        try:
            result = process_single_batch(aid, action, user, data)
            if 'analysis' not in result:
                temp_analysis = PowerGenerationAnalysis.query.get(aid)
                if temp_analysis:
                    result['analysis'] = temp_analysis.to_dict(include_details=True)
            results.append(result)
        except Exception as e:
            err_result = {
                'analysis_id': aid,
                'success': False,
                'error': str(e),
                'message': f'处理失败：{str(e)}'
            }
            temp_analysis = PowerGenerationAnalysis.query.get(aid)
            if temp_analysis:
                err_result['analysis'] = temp_analysis.to_dict(include_details=True)
            results.append(err_result)
    success_count = sum(1 for r in results if r.get('success'))
    fail_count = len(results) - success_count
    return jsonify({
        'success': True,
        'total': len(results),
        'success_count': success_count,
        'fail_count': fail_count,
        'results': results,
        'message': f'批量处理完成：成功 {success_count} 条，失败 {fail_count} 条'
    })

def process_single_batch(analysis_id, action, user, data):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return {
            'analysis_id': analysis_id,
            'success': False,
            'error': 'analysis_not_found',
            'message': '单据不存在'
        }
    update_warning_status(analysis)
    versions = data.get('versions', {}) if isinstance(data, dict) else {}
    client_version = versions.get(analysis_id)
    if client_version is not None and client_version != analysis.version:
        processing_time = datetime.utcnow()
        record = ProcessingRecord(
            analysis_id=analysis.id,
            node=analysis.current_node,
            node_name=NODE_NAMES.get(analysis.current_node, analysis.current_node),
            action=ACTION_REVIEW,
            action_name='批量操作',
            user_id=user.id,
            previous_status=analysis.status,
            new_status=analysis.status,
            previous_handler_id=analysis.current_handler_id,
            new_handler_id=analysis.current_handler_id,
            version_before=analysis.version,
            version_after=analysis.version,
            comment=f'批量操作拦截：版本冲突，客户端版本{client_version}，当前版本{analysis.version}',
            processing_time=processing_time,
            is_failed=True,
            failure_reason=EXCEPTION_VERSION_CONFLICT,
        )
        db.session.add(record)
        db.session.flush()
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_VERSION_CONFLICT,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_VERSION_CONFLICT],
            description=f'批量操作版本冲突：客户端版本{client_version}，当前版本{analysis.version}。请刷新页面后重试。',
            user_id=user.id,
            processing_record_id=record.id,
        )
        db.session.add(exception)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='version_conflict',
            content=f'批量操作版本冲突：客户端版本{client_version}，当前版本{analysis.version}',
            reference_record_id=record.id,
        )
        db.session.add(audit)
        db.session.commit()
        return {
            'analysis_id': analysis_id,
            'analysis_no': analysis.analysis_no,
            'success': False,
            'error': EXCEPTION_VERSION_CONFLICT,
            'message': f'版本冲突：当前版本为 {analysis.version}，您提交的版本为 {client_version}。请刷新页面后重试。',
            'exception_id': exception.id,
            'record_id': record.id,
        }
    if analysis.status == STATUS_SYNCED:
        return {
            'analysis_id': analysis_id,
            'analysis_no': analysis.analysis_no,
            'success': False,
            'error': EXCEPTION_STATUS_CONFLICT,
            'message': '该单据已同步归档，无法处理',
            'analysis': analysis.to_dict(include_details=True),
        }
    if user.role == ROLE_INSPECTOR:
        if analysis.current_node != NODE_REGISTRATION:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_STATUS_CONFLICT,
                'message': f'当前节点为{analysis.current_node_name}，不是登记节点，无法提交',
                'analysis': analysis.to_dict(include_details=True),
            }
        if analysis.current_handler_id != user.id:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_PERMISSION_DENIED,
                'message': '您不是该单据的当前处理人',
                'analysis': analysis.to_dict(include_details=True),
            }
        evidence_check = check_evidence_logic(analysis_id)
        if not evidence_check['has_all_evidence']:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_MISSING_EVIDENCE,
                'message': f'证据不完整，缺少：{", ".join(evidence_check["missing_names"])}',
                'analysis': analysis.to_dict(include_details=True),
            }
        if analysis.is_overdue:
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_OVERDUE,
                exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
                description='批量提交时检测到单据已逾期，已拦截。',
                user_id=user.id,
            )
            db.session.add(exception)
            db.session.commit()
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_OVERDUE,
                'message': '该单据已逾期，请在详情页单独处理逾期问题'
            }
    elif user.role == ROLE_ENGINEER:
        if analysis.current_node != NODE_VERIFICATION:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_STATUS_CONFLICT,
                'message': f'当前节点为{analysis.current_node_name}，无法处理'
            }
        if analysis.current_handler_id and analysis.current_handler_id != user.id:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_PERMISSION_DENIED,
                'message': '您不是该单据的当前处理人'
            }
        evidence_check = check_evidence_logic(analysis_id)
        if not evidence_check['has_all_evidence']:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_MISSING_EVIDENCE,
                'message': f'证据不完整，缺少：{", ".join(evidence_check["missing_names"])}'
            }
        if analysis.is_overdue:
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_OVERDUE,
                exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
                description='批量核验时检测到单据已逾期，已拦截。',
                user_id=user.id,
            )
            db.session.add(exception)
            db.session.commit()
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_OVERDUE,
                'message': '该单据已逾期，请在详情页单独处理逾期问题'
            }
    elif user.role == ROLE_MANAGER:
        if action == 'sync' and analysis.status != STATUS_APPROVED:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_STATUS_CONFLICT,
                'message': f'只有审核通过的单据才能同步，当前状态：{analysis.status}'
            }
        if action in ['review_approve', 'review_return'] and analysis.current_node != NODE_REVIEW:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_STATUS_CONFLICT,
                'message': f'当前节点为{analysis.current_node_name}，无法复核'
            }
        if action in ['review_approve', 'sync']:
            evidence_check = check_evidence_logic(analysis_id)
            if not evidence_check['has_all_evidence']:
                return {
                    'analysis_id': analysis_id,
                    'analysis_no': analysis.analysis_no,
                    'success': False,
                    'error': EXCEPTION_MISSING_EVIDENCE,
                    'message': f'证据不完整，缺少：{", ".join(evidence_check["missing_names"])}'
                }
        update_warning_status(analysis)
        if analysis.is_overdue:
            processing_time = datetime.utcnow()
            action_name_map = {
                'review_approve': '批量复核通过',
                'review_return': '批量退回补正',
                'sync': '批量同步归档',
            }
            action_name = action_name_map.get(action, '批量操作')
            record = ProcessingRecord(
                analysis_id=analysis.id,
                node=analysis.current_node,
                node_name=NODE_NAMES.get(analysis.current_node, analysis.current_node),
                action=ACTION_REVIEW if action == 'review_approve' else (ACTION_SYNC if action == 'sync' else ACTION_RETURN),
                action_name=ACTION_NAMES.get(ACTION_REVIEW if action == 'review_approve' else (ACTION_SYNC if action == 'sync' else ACTION_RETURN), action_name),
                user_id=user.id,
                previous_status=analysis.status,
                new_status=analysis.status,
                previous_handler_id=analysis.current_handler_id,
                new_handler_id=analysis.current_handler_id,
                version_before=analysis.version,
                version_after=analysis.version,
                comment=f'{action_name}拦截：单据已逾期，操作被拒绝',
                processing_time=processing_time,
                is_failed=True,
                failure_reason=EXCEPTION_OVERDUE,
            )
            db.session.add(record)
            db.session.flush()
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_OVERDUE,
                exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_OVERDUE],
                description=f'{action_name}时检测到单据已逾期，已拦截。',
                user_id=user.id,
                processing_record_id=record.id,
            )
            db.session.add(exception)
            audit = AuditNote(
                analysis_id=analysis.id,
                user_id=user.id,
                note_type='overdue_blocked',
                content=f'{action_name}被拦截：单据已逾期，请先在详情页处理逾期问题。',
                reference_record_id=record.id,
            )
            db.session.add(audit)
            db.session.commit()
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_OVERDUE,
                'message': '该单据已逾期，请在详情页单独处理逾期问题',
                'exception_id': exception.id,
                'record_id': record.id,
            }
    processing_time = datetime.utcnow()
    old_version = analysis.version
    old_status = analysis.status
    old_node = analysis.current_node
    old_handler = analysis.current_handler_id
    record_data = {
        'analysis_id': analysis.id,
        'node': old_node,
        'node_name': NODE_NAMES.get(old_node, old_node),
        'user_id': user.id,
        'previous_status': old_status,
        'version_before': old_version,
        'version_after': old_version + 1,
        'processing_time': processing_time,
    }
    if action == 'submit' and user.role == ROLE_INSPECTOR:
        engineers = User.query.filter_by(role=ROLE_ENGINEER).all()
        target_engineer = engineers[0] if engineers else None
        if not target_engineer:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': 'no_engineer',
                'message': '没有可用的运维工程师'
            }
        analysis.current_node = NODE_VERIFICATION
        analysis.current_handler_id = target_engineer.id
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_SUBMIT,
            'action_name': ACTION_NAMES[ACTION_SUBMIT],
            'new_status': STATUS_PENDING,
            'previous_handler_id': old_handler,
            'new_handler_id': target_engineer.id,
            'comment': '批量提交',
        })
    elif action == 'approve' and user.role == ROLE_ENGINEER:
        managers = User.query.filter_by(role=ROLE_MANAGER).all()
        target_manager = managers[0] if managers else None
        if not target_manager:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': 'no_manager',
                'message': '没有可用的区域负责人'
            }
        analysis.current_node = NODE_REVIEW
        analysis.current_handler_id = target_manager.id
        analysis.verification_user_id = user.id
        analysis.verification_at = processing_time
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_APPROVE,
            'action_name': ACTION_NAMES[ACTION_APPROVE],
            'new_status': STATUS_PENDING,
            'previous_handler_id': old_handler,
            'new_handler_id': target_manager.id,
            'comment': '批量核验通过',
        })
    elif action == 'return' and user.role == ROLE_ENGINEER:
        return_opinion = data.get('return_opinion', '批量退回')
        analysis.current_node = NODE_REGISTRATION
        analysis.current_handler_id = analysis.registration_user_id
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_RETURN,
            'action_name': ACTION_NAMES[ACTION_RETURN],
            'new_status': STATUS_PENDING,
            'previous_handler_id': old_handler,
            'new_handler_id': analysis.registration_user_id,
            'comment': '批量退回',
            'return_opinion': return_opinion,
        })
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_RETURNED,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_RETURNED],
            description=f'批量退回补正：{return_opinion}',
            user_id=user.id,
        )
        db.session.add(exception)
    elif action == 'review_approve' and user.role == ROLE_MANAGER:
        analysis.status = STATUS_APPROVED
        analysis.current_handler_id = None
        analysis.review_user_id = user.id
        analysis.review_at = processing_time
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_REVIEW,
            'action_name': ACTION_NAMES[ACTION_REVIEW],
            'new_status': STATUS_APPROVED,
            'previous_handler_id': old_handler,
            'new_handler_id': None,
            'comment': '批量复核通过',
        })
        for er in analysis.exception_reasons.filter_by(resolved=False).all():
            er.resolved = True
            er.resolved_at = processing_time
            er.resolved_by = user.id
            er.resolution_note = '批量复核通过，异常已解决'
    elif action == 'review_return' and user.role == ROLE_MANAGER:
        return_opinion = data.get('return_opinion', '批量退回')
        analysis.current_node = NODE_VERIFICATION
        analysis.current_handler_id = analysis.verification_user_id
        analysis.status = STATUS_PENDING
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_RETURN,
            'action_name': ACTION_NAMES[ACTION_RETURN],
            'new_status': STATUS_PENDING,
            'previous_handler_id': old_handler,
            'new_handler_id': analysis.verification_user_id,
            'comment': '批量退回',
            'return_opinion': return_opinion,
        })
        exception = ExceptionReason(
            analysis_id=analysis.id,
            exception_type=EXCEPTION_RETURNED,
            exception_type_name=EXCEPTION_TYPE_NAMES[EXCEPTION_RETURNED],
            description=f'批量复核退回：{return_opinion}',
            user_id=user.id,
        )
        db.session.add(exception)
    elif action == 'sync' and user.role == ROLE_MANAGER:
        if analysis.is_overdue:
            return {
                'analysis_id': analysis_id,
                'analysis_no': analysis.analysis_no,
                'success': False,
                'error': EXCEPTION_OVERDUE,
                'message': '该单据已逾期，无法同步归档'
            }
        analysis.status = STATUS_SYNCED
        analysis.current_handler_id = None
        analysis.version = old_version + 1
        record_data.update({
            'action': ACTION_SYNC,
            'action_name': ACTION_NAMES[ACTION_SYNC],
            'new_status': STATUS_SYNCED,
            'previous_handler_id': old_handler,
            'new_handler_id': None,
            'comment': '批量同步归档',
        })
    is_timeout, timeout_responsible = check_timeout(analysis, old_node, processing_time)
    record_data['is_timeout'] = is_timeout
    record_data['timeout_responsible_id'] = timeout_responsible if is_timeout else None
    record = ProcessingRecord(**record_data)
    db.session.add(record)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='batch',
        content=f'批量处理：{record_data["action_name"]}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return {
        'analysis_id': analysis_id,
        'analysis_no': analysis.analysis_no,
        'success': True,
        'new_status': analysis.status,
        'new_node': analysis.current_node,
        'new_node_name': NODE_NAMES.get(analysis.current_node, analysis.current_node),
        'message': f'{record_data["action_name"]}成功',
        'record_id': record.id,
        'analysis': analysis.to_dict(include_details=True),
    }

@bp.route('/analyses/<int:analysis_id>/attachments', methods=['POST'])
@require_auth
def upload_attachment(analysis_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return jsonify({
            'error': 'analysis_not_found',
            'message': '发电分析单不存在'
        }), 404
    if analysis.status == STATUS_SYNCED:
        return jsonify({
            'error': EXCEPTION_STATUS_CONFLICT,
            'error_type': EXCEPTION_STATUS_CONFLICT,
            'message': '该单据已同步归档，无法上传附件',
            'analysis': analysis.to_dict(include_details=True),
        }), 409
    user = g.current_user
    if analysis.current_handler_id and analysis.current_handler_id != user.id:
        return jsonify({
            'error': EXCEPTION_PERMISSION_DENIED,
            'error_type': EXCEPTION_PERMISSION_DENIED,
            'message': '您不是当前处理人，无法上传附件',
            'analysis': analysis.to_dict(include_details=True),
        }), 403
    if 'file' not in request.files:
        return jsonify({
            'error': 'missing_file',
            'message': '请选择要上传的文件'
        }), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({
            'error': 'empty_filename',
            'message': '文件名不能为空'
        }), 400
    if file:
        filename = secure_filename(file.filename)
        ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''
        if ext not in current_app.config['ALLOWED_EXTENSIONS']:
            return jsonify({
                'error': 'invalid_extension',
                'message': f'不支持的文件类型。支持的类型：{", ".join(current_app.config["ALLOWED_EXTENSIONS"])}'
            }), 400
        unique_filename = f'{uuid.uuid4().hex}_{filename}'
        file_path = os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename)
        os.makedirs(current_app.config['UPLOAD_FOLDER'], exist_ok=True)
        file.save(file_path)
        file_size = os.path.getsize(file_path)
        category = request.form.get('category', 'other')
        attachment = Attachment(
            analysis_id=analysis.id,
            file_name=filename,
            file_path=file_path,
            file_type=ext,
            file_size=file_size,
            category=category,
            uploaded_by=user.id,
        )
        db.session.add(attachment)
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=user.id,
            note_type='attachment',
            content=f'上传附件：{filename}（类别：{category}）',
        )
        db.session.add(audit)
        db.session.commit()
        return jsonify({
            'success': True,
            'attachment': attachment.to_dict(),
            'message': '附件上传成功'
        }), 201
    return jsonify({
        'error': 'upload_failed',
        'message': '文件上传失败'
    }), 500

@bp.route('/analyses/<int:analysis_id>/attachments/<int:attachment_id>', methods=['DELETE'])
@require_auth
def delete_attachment(analysis_id, attachment_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return jsonify({
            'error': 'analysis_not_found',
            'message': '发电分析单不存在'
        }), 404
    if analysis.status == STATUS_SYNCED:
        return jsonify({
            'error': EXCEPTION_STATUS_CONFLICT,
            'error_type': EXCEPTION_STATUS_CONFLICT,
            'message': '该单据已同步归档，无法删除附件',
            'analysis': analysis.to_dict(include_details=True),
        }), 409
    attachment = Attachment.query.get(attachment_id)
    if not attachment or attachment.analysis_id != analysis_id:
        return jsonify({
            'error': 'attachment_not_found',
            'message': '附件不存在'
        }), 404
    user = g.current_user
    if attachment.uploaded_by != user.id:
        return jsonify({
            'error': EXCEPTION_PERMISSION_DENIED,
            'error_type': EXCEPTION_PERMISSION_DENIED,
            'message': '只有上传者可以删除该附件',
            'analysis': analysis.to_dict(include_details=True),
        }), 403
    if os.path.exists(attachment.file_path):
        os.remove(attachment.file_path)
    db.session.delete(attachment)
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='attachment',
        content=f'删除附件：{attachment.file_name}',
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'message': '附件删除成功'
    })

@bp.route('/analyses/<int:analysis_id>/exception/<int:exception_id>/resolve', methods=['POST'])
@require_auth
def resolve_exception(analysis_id, exception_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    if not analysis:
        return jsonify({
            'error': 'analysis_not_found',
            'message': '发电分析单不存在'
        }), 404
    exception = ExceptionReason.query.get(exception_id)
    if not exception or exception.analysis_id != analysis_id:
        return jsonify({
            'error': 'exception_not_found',
            'message': '异常记录不存在'
        }), 404
    user = g.current_user
    data = request.get_json() or {}
    resolution_note = data.get('resolution_note')
    if not resolution_note:
        return jsonify({
            'error': 'missing_resolution_note',
            'message': '请填写解决说明'
        }), 400
    if exception.exception_type == EXCEPTION_OVERDUE:
        if user.role != ROLE_MANAGER:
            return jsonify({
                'error': EXCEPTION_PERMISSION_DENIED,
                'error_type': EXCEPTION_PERMISSION_DENIED,
                'message': '只有区域负责人可以处理逾期异常',
                'analysis': analysis.to_dict(include_details=True),
            }), 403
        new_deadline_days = data.get('new_deadline_days')
        if new_deadline_days:
            try:
                new_deadline_days = int(new_deadline_days)
                analysis.deadline = datetime.utcnow() + timedelta(days=new_deadline_days)
                update_warning_status(analysis)
            except (ValueError, TypeError):
                pass
    elif exception.exception_type == EXCEPTION_RETURNED:
        if analysis.current_handler_id != user.id:
            return jsonify({
                'error': EXCEPTION_PERMISSION_DENIED,
                'error_type': EXCEPTION_PERMISSION_DENIED,
                'message': '只有当前处理人可以处理退回异常',
                'analysis': analysis.to_dict(include_details=True),
            }), 403
    old_version = analysis.version
    analysis.version = old_version + 1
    exception.resolved = True
    exception.resolved_at = datetime.utcnow()
    exception.resolved_by = user.id
    exception.resolution_note = resolution_note
    processing_time = datetime.utcnow()
    record = ProcessingRecord(
        analysis_id=analysis.id,
        node=analysis.current_node,
        node_name=NODE_NAMES.get(analysis.current_node, analysis.current_node),
        action=ACTION_EXCEPTION_RESOLVE,
        action_name=ACTION_NAMES[ACTION_EXCEPTION_RESOLVE],
        user_id=user.id,
        previous_status=analysis.status,
        new_status=analysis.status,
        previous_handler_id=analysis.current_handler_id,
        new_handler_id=analysis.current_handler_id,
        version_before=old_version,
        version_after=analysis.version,
        comment=f'解决[{exception.exception_type_name}]：{resolution_note}',
        processing_time=processing_time,
    )
    db.session.add(record)
    db.session.flush()
    audit = AuditNote(
        analysis_id=analysis.id,
        user_id=user.id,
        note_type='exception_resolve',
        content=f'解决异常[{exception.exception_type_name}]：{resolution_note}',
        reference_record_id=record.id,
    )
    db.session.add(audit)
    db.session.commit()
    return jsonify({
        'success': True,
        'exception': exception.to_dict(),
        'analysis': analysis.to_dict(include_details=True),
        'message': '异常已解决'
    })

def check_evidence_logic(analysis_id):
    analysis = PowerGenerationAnalysis.query.get(analysis_id)
    attachments = analysis.attachments.all()
    provided_categories = set(a.category for a in attachments if a.category)
    missing_categories = [c for c in REQUIRED_EVIDENCE_CATEGORIES if c not in provided_categories]
    category_names = {
        'operation_log': '运行日志',
        'meter_reading': '电表读数',
        'abnormal_report': '异常报告',
    }
    missing_names = [category_names.get(c, c) for c in missing_categories]
    return {
        'has_all_evidence': len(missing_categories) == 0,
        'missing_categories': missing_categories,
        'missing_names': missing_names,
        'provided_categories': list(provided_categories),
    }
