from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify, g
from app import db
from models import MerchantFiling, ProcessingRecord, User, Attachment, ExceptionReason, AuditNote
from utils import (
    login_required, role_required, validate_filing_permission,
    validate_version, generate_filing_no, validate_resubmit_evidence
)

filing_bp = Blueprint('filing', __name__)


@filing_bp.route('', methods=['GET'])
@login_required
def list_filings():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status')
    workflow_stage = request.args.get('workflow_stage')
    priority = request.args.get('priority')
    keyword = request.args.get('keyword')
    responsible_person = request.args.get('responsible_person')
    current_handler_id = request.args.get('current_handler_id')
    has_exception = request.args.get('has_exception')

    query = MerchantFiling.query

    if status:
        query = query.filter(MerchantFiling.status == status)
    if workflow_stage:
        query = query.filter(MerchantFiling.workflow_stage == workflow_stage)
    if priority:
        query = query.filter(MerchantFiling.priority == priority)
    if keyword:
        query = query.filter(
            (MerchantFiling.merchant_name.like(f'%{keyword}%')) |
            (MerchantFiling.filing_no.like(f'%{keyword}%')) |
            (MerchantFiling.business_license.like(f'%{keyword}%'))
        )
    if responsible_person:
        query = query.filter(MerchantFiling.responsible_person == responsible_person)
    if current_handler_id:
        query = query.filter(MerchantFiling.current_handler_id == int(current_handler_id))
    if has_exception == 'true':
        query = query.filter(MerchantFiling.exception_tags.isnot(None)).filter(MerchantFiling.exception_tags != '')

    query = query.order_by(MerchantFiling.created_at.desc())

    total = query.count()
    filings = query.offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': {
            'items': [f.to_dict() for f in filings],
            'total': total,
            'page': page,
            'per_page': per_page
        }
    })


@filing_bp.route('/statistics', methods=['GET'])
@login_required
def get_statistics():
    user = g.current_user
    all_filings = MerchantFiling.query.all()

    total = len(all_filings)
    by_status = {}
    for s, n in MerchantFiling.STATUS_NAMES.items():
        by_status[s] = {
            'name': n,
            'count': MerchantFiling.query.filter_by(status=s).count()
        }

    by_stage = {}
    for st, n in MerchantFiling.STAGE_NAMES.items():
        by_stage[st] = {
            'name': n,
            'count': MerchantFiling.query.filter_by(workflow_stage=st).count()
        }

    my_todo = 0
    if user.role == User.ROLE_COMMUNITY:
        my_todo = MerchantFiling.query.filter(
            MerchantFiling.created_by == user.id,
            MerchantFiling.status.in_([MerchantFiling.STATUS_DRAFT, MerchantFiling.STATUS_EXCEPTION_RETURN])
        ).count()
    elif user.role == User.ROLE_STREET:
        my_todo = MerchantFiling.query.filter(
            MerchantFiling.current_handler_id == user.id,
            MerchantFiling.status.in_([
                MerchantFiling.STATUS_PENDING_SIGN,
                MerchantFiling.STATUS_REVIEWING,
                MerchantFiling.STATUS_SITE_CHECKING
            ])
        ).count()
    elif user.role == User.ROLE_LEADER:
        my_todo = MerchantFiling.query.filter(
            MerchantFiling.status == MerchantFiling.STATUS_PENDING_SIGN
        ).count()

    exception_count = MerchantFiling.query.filter(
        MerchantFiling.exception_tags.isnot(None)
    ).filter(MerchantFiling.exception_tags != '').count()

    now = datetime.now()
    overdue_count = MerchantFiling.query.filter(
        (MerchantFiling.deadline < now) |
        (MerchantFiling.review_deadline < now) |
        (MerchantFiling.site_check_deadline < now)
    ).filter(MerchantFiling.status != MerchantFiling.STATUS_SIGN_COMPLETE).count()

    return jsonify({
        'success': True,
        'data': {
            'total': total,
            'by_status': by_status,
            'by_stage': by_stage,
            'my_todo': my_todo,
            'exception_count': exception_count,
            'overdue_count': overdue_count
        }
    })


@filing_bp.route('/<int:filing_id>', methods=['GET'])
@login_required
def get_filing(filing_id):
    filing = MerchantFiling.query.get(filing_id)
    if not filing:
        return jsonify({'success': False, 'error': '商户备案单不存在', 'error_code': 'filing_not_found'}), 404
    return jsonify({
        'success': True,
        'data': filing.to_dict(include_relations=True)
    })


@filing_bp.route('', methods=['POST'])
@role_required(User.ROLE_COMMUNITY)
def create_filing():
    data = request.get_json()
    user = g.current_user

    required_fields = ['merchant_name']
    for field in required_fields:
        if not data.get(field):
            return jsonify({
                'success': False,
                'error': f'缺少必填字段：{field}',
                'error_code': 'missing_field'
            }), 400

    if data.get('business_license'):
        existing = MerchantFiling.query.filter_by(business_license=data['business_license']).first()
        if existing:
            return jsonify({
                'success': False,
                'error': f'统一社会信用代码【{data["business_license"]}】已存在，备案单号：{existing.filing_no}',
                'error_code': 'duplicate_license',
                'existing_filing_no': existing.filing_no
            }), 409

    street_clerks = User.query.filter_by(role=User.ROLE_STREET).all()
    handler = street_clerks[0] if street_clerks else None

    filing = MerchantFiling(
        filing_no=generate_filing_no(),
        merchant_name=data['merchant_name'],
        merchant_type=data.get('merchant_type'),
        business_license=data.get('business_license'),
        legal_person=data.get('legal_person'),
        contact_phone=data.get('contact_phone'),
        address=data.get('address'),
        business_scope=data.get('business_scope'),
        responsible_person=user.real_name,
        priority=data.get('priority', MerchantFiling.PRIORITY_NORMAL),
        deadline=datetime.strptime(data['deadline'], '%Y-%m-%d') if data.get('deadline') else None,
        current_handler=handler.real_name if handler else None,
        current_handler_id=handler.id if handler else None,
        status=MerchantFiling.STATUS_DRAFT,
        workflow_stage=MerchantFiling.STAGE_FILING,
        created_by=user.id
    )

    db.session.add(filing)
    db.session.flush()

    record = ProcessingRecord(
        filing_id=filing.id,
        action='create',
        from_status=None,
        to_status=MerchantFiling.STATUS_DRAFT,
        operator_id=user.id,
        operator_name=user.real_name,
        operator_role=user.role,
        result=ProcessingRecord.RESULT_SUCCESS,
        remark='创建商户备案单'
    )
    db.session.add(record)
    db.session.commit()

    return jsonify({
        'success': True,
        'data': filing.to_dict()
    })


@filing_bp.route('/<int:filing_id>/submit', methods=['POST'])
@role_required(User.ROLE_COMMUNITY)
def submit_filing(filing_id):
    data = request.get_json() or {}
    user = g.current_user

    filing, err, code = validate_filing_permission(filing_id, 'submit')
    if err:
        return jsonify(err), code

    err, code = validate_version(filing, data.get('version'))
    if err:
        return jsonify(err), code

    is_resubmit = filing.status == MerchantFiling.STATUS_EXCEPTION_RETURN
    if is_resubmit:
        evidence_errors = validate_resubmit_evidence(filing)
        if evidence_errors:
            return jsonify({
                'success': False,
                'error': '重新提交校验失败：' + '、'.join(evidence_errors),
                'error_code': 'resubmit_validation_failed',
                'details': evidence_errors
            }), 400

    old_status = filing.status
    filing.status = MerchantFiling.STATUS_PENDING_SIGN
    if is_resubmit:
        filing.workflow_stage = filing.workflow_stage or MerchantFiling.STAGE_REVIEW
    else:
        filing.workflow_stage = MerchantFiling.STAGE_REVIEW
    filing.version += 1
    filing.return_reason = None

    street_clerks = User.query.filter_by(role=User.ROLE_STREET).all()
    if is_resubmit and filing.workflow_stage == MerchantFiling.STAGE_SITE_CHECK:
        filing.current_handler = user.real_name
        filing.current_handler_id = user.id
    elif street_clerks:
        filing.current_handler = street_clerks[0].real_name
        filing.current_handler_id = street_clerks[0].id
    else:
        filing.current_handler = None
        filing.current_handler_id = None

    if is_resubmit:
        tags_to_remove = ['缺材料', '证据不足', '状态冲突']
        tags = [t for t in (filing.exception_tags or '').split(',') if t and t not in tags_to_remove]
        filing.exception_tags = ','.join(tags) if tags else None

        for exc in filing.exception_reasons.filter(
            ExceptionReason.reason_type.in_([
                ExceptionReason.TYPE_MISSING_MATERIAL,
                ExceptionReason.TYPE_EVIDENCE_INSUFFICIENT,
                ExceptionReason.TYPE_STATE_CONFLICT
            ]),
            ExceptionReason.resolved == False
        ):
            exc.resolved = True
            exc.resolved_at = datetime.utcnow()

    record = ProcessingRecord(
        filing_id=filing.id,
        action=ProcessingRecord.ACTION_RE_SUBMIT if is_resubmit else ProcessingRecord.ACTION_SUBMIT,
        from_status=old_status,
        to_status=MerchantFiling.STATUS_PENDING_SIGN,
        operator_id=user.id,
        operator_name=user.real_name,
        operator_role=user.role,
        result=ProcessingRecord.RESULT_SUCCESS,
        remark=data.get('remark', '重新提交备案单' if is_resubmit else '提交商户备案单')
    )
    db.session.add(record)
    db.session.commit()

    return jsonify({
        'success': True,
        'data': filing.to_dict(),
        'message': '提交成功，等待街道科员审核'
    })


@filing_bp.route('/<int:filing_id>/review', methods=['POST'])
@role_required(User.ROLE_STREET)
def review_filing(filing_id):
    data = request.get_json() or {}
    user = g.current_user
    approve = data.get('approve', True)
    return_reason = data.get('return_reason')

    filing, err, code = validate_filing_permission(filing_id, 'review' if approve else 'return')
    if err:
        return jsonify(err), code

    err, code = validate_version(filing, data.get('version'))
    if err:
        return jsonify(err), code

    old_status = filing.status

    if approve:
        if not filing.has_materials:
            return jsonify({
                'success': False,
                'error': '备案材料不完整，无法通过审核，请先确认材料已上传',
                'error_code': 'missing_materials'
            }), 400

        filing.status = MerchantFiling.STATUS_SITE_CHECKING
        filing.workflow_stage = MerchantFiling.STAGE_SITE_CHECK
        filing.version += 1

        filing.current_handler = user.real_name
        filing.current_handler_id = user.id

        for exc in filing.exception_reasons.filter_by(reason_type=ExceptionReason.TYPE_MISSING_MATERIAL, resolved=False):
            exc.resolved = True
            exc.resolved_at = datetime.utcnow()

        current_tags = [t for t in (filing.exception_tags or '').split(',') if t and t != '缺材料']
        filing.exception_tags = ','.join(current_tags) if current_tags else None

        record = ProcessingRecord(
            filing_id=filing.id,
            action=ProcessingRecord.ACTION_REVIEW,
            from_status=old_status,
            to_status=MerchantFiling.STATUS_SITE_CHECKING,
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role,
            result=ProcessingRecord.RESULT_SUCCESS,
            remark=data.get('remark', '材料审核通过，转入现场核查')
        )
    else:
        if not return_reason:
            return jsonify({
                'success': False,
                'error': '退回时必须填写退回原因',
                'error_code': 'missing_return_reason'
            }), 400

        filing.status = MerchantFiling.STATUS_EXCEPTION_RETURN
        filing.return_reason = return_reason
        filing.version += 1

        creator = User.query.get(filing.created_by) if filing.created_by else None
        if creator and creator.role == User.ROLE_COMMUNITY:
            filing.current_handler = creator.real_name
            filing.current_handler_id = creator.id
        else:
            creators = User.query.filter_by(role=User.ROLE_COMMUNITY).all()
            filing.current_handler = creators[0].real_name if creators else filing.responsible_person
            filing.current_handler_id = creators[0].id if creators else None

        current_tags = [t for t in (filing.exception_tags or '').split(',') if t]
        if not filing.has_materials and '缺材料' not in current_tags:
            current_tags.append('缺材料')
        if old_status in [MerchantFiling.STATUS_SIGN_COMPLETE, MerchantFiling.STATUS_PENDING_SIGN] and '状态冲突' not in current_tags:
            current_tags.append('状态冲突')
        filing.exception_tags = ','.join(current_tags) if current_tags else '缺材料'

        reason_type = ExceptionReason.TYPE_MISSING_MATERIAL if not filing.has_materials else ExceptionReason.TYPE_DATA_ERROR
        if old_status in [MerchantFiling.STATUS_SIGN_COMPLETE, MerchantFiling.STATUS_PENDING_SIGN] and filing.has_materials:
            reason_type = ExceptionReason.TYPE_STATE_CONFLICT
        exc = ExceptionReason(
            filing_id=filing.id,
            reason_type=reason_type,
            reason_detail=return_reason,
            operator_id=user.id,
            operator_name=user.real_name
        )
        db.session.add(exc)

        record = ProcessingRecord(
            filing_id=filing.id,
            action=ProcessingRecord.ACTION_RETURN,
            from_status=old_status,
            to_status=MerchantFiling.STATUS_EXCEPTION_RETURN,
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role,
            result=ProcessingRecord.RESULT_FAIL,
            remark=f'退回原因：{return_reason}'
        )

    db.session.add(record)
    db.session.commit()

    return jsonify({
        'success': True,
        'data': filing.to_dict(),
        'message': '材料审核通过，转入现场核查' if approve else '已退回社区专干补正'
    })


@filing_bp.route('/<int:filing_id>/site-check', methods=['POST'])
@role_required(User.ROLE_STREET)
def site_check_filing(filing_id):
    data = request.get_json() or {}
    user = g.current_user
    approve = data.get('approve', True)
    return_reason = data.get('return_reason')

    filing, err, code = validate_filing_permission(filing_id, 'site_check' if approve else 'return')
    if err:
        return jsonify(err), code

    err, code = validate_version(filing, data.get('version'))
    if err:
        return jsonify(err), code

    old_status = filing.status

    if approve:
        if not filing.has_evidence:
            return jsonify({
                'success': False,
                'error': '现场核查证据不足，请上传现场核查证据（如照片、证明材料等）',
                'error_code': 'missing_evidence'
            }), 400

        leaders = User.query.filter_by(role=User.ROLE_LEADER).all()
        filing.current_handler = leaders[0].real_name if leaders else None
        filing.current_handler_id = leaders[0].id if leaders else None
        filing.status = MerchantFiling.STATUS_PENDING_SIGN
        filing.workflow_stage = MerchantFiling.STAGE_CONFIRM
        filing.version += 1

        for exc in filing.exception_reasons.filter(ExceptionReason.reason_type.in_([
            ExceptionReason.TYPE_EVIDENCE_INSUFFICIENT,
            ExceptionReason.TYPE_OVERDUE
        ]), ExceptionReason.resolved == False):
            exc.resolved = True
            exc.resolved_at = datetime.utcnow()

        current_tags = [t for t in (filing.exception_tags or '').split(',') if t and t not in ['证据不足', '超时逾期']]
        filing.exception_tags = ','.join(current_tags) if current_tags else None

        record = ProcessingRecord(
            filing_id=filing.id,
            action=ProcessingRecord.ACTION_SITE_CHECK,
            from_status=old_status,
            to_status=MerchantFiling.STATUS_PENDING_SIGN,
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role,
            result=ProcessingRecord.RESULT_SUCCESS,
            remark=data.get('remark', '现场核查通过，提交领导签收')
        )
    else:
        if not return_reason:
            return jsonify({
                'success': False,
                'error': '退回时必须填写退回原因',
                'error_code': 'missing_return_reason'
            }), 400

        filing.status = MerchantFiling.STATUS_EXCEPTION_RETURN
        filing.workflow_stage = MerchantFiling.STAGE_SITE_CHECK
        filing.return_reason = return_reason
        filing.version += 1

        creator = User.query.get(filing.created_by) if filing.created_by else None
        if creator and creator.role == User.ROLE_COMMUNITY:
            filing.current_handler = creator.real_name
            filing.current_handler_id = creator.id
        else:
            creators = User.query.filter_by(role=User.ROLE_COMMUNITY).all()
            filing.current_handler = creators[0].real_name if creators else filing.responsible_person
            filing.current_handler_id = creators[0].id if creators else None

        current_tags = [t for t in (filing.exception_tags or '').split(',') if t]
        if '证据不足' not in current_tags:
            current_tags.append('证据不足')
        filing.exception_tags = ','.join(current_tags)

        exc = ExceptionReason(
            filing_id=filing.id,
            reason_type=ExceptionReason.TYPE_EVIDENCE_INSUFFICIENT,
            reason_detail=return_reason,
            operator_id=user.id,
            operator_name=user.real_name
        )
        db.session.add(exc)

        record = ProcessingRecord(
            filing_id=filing.id,
            action=ProcessingRecord.ACTION_RETURN,
            from_status=old_status,
            to_status=MerchantFiling.STATUS_EXCEPTION_RETURN,
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role,
            result=ProcessingRecord.RESULT_FAIL,
            remark=f'现场核查退回：{return_reason}'
        )

    db.session.add(record)
    db.session.commit()

    return jsonify({
        'success': True,
        'data': filing.to_dict(),
        'message': '现场核查通过，提交领导签收' if approve else '已退回，核查证据需补充'
    })


@filing_bp.route('/<int:filing_id>/confirm', methods=['POST'])
@role_required(User.ROLE_LEADER)
def confirm_filing(filing_id):
    data = request.get_json() or {}
    user = g.current_user

    filing, err, code = validate_filing_permission(filing_id, 'confirm')
    if err:
        return jsonify(err), code

    err, code = validate_version(filing, data.get('version'))
    if err:
        return jsonify(err), code

    old_status = filing.status
    filing.status = MerchantFiling.STATUS_SIGN_COMPLETE
    filing.workflow_stage = MerchantFiling.STAGE_CONFIRM
    filing.version += 1
    filing.current_handler = None
    filing.current_handler_id = None

    for exc in filing.exception_reasons.filter_by(resolved=False):
        exc.resolved = True
        exc.resolved_at = datetime.utcnow()

    current_tags = []
    filing.exception_tags = None

    record = ProcessingRecord(
        filing_id=filing.id,
        action=ProcessingRecord.ACTION_CONFIRM,
        from_status=old_status,
        to_status=MerchantFiling.STATUS_SIGN_COMPLETE,
        operator_id=user.id,
        operator_name=user.real_name,
        operator_role=user.role,
        result=ProcessingRecord.RESULT_SUCCESS,
        remark=data.get('remark', '分管领导确认签收')
    )
    db.session.add(record)

    if data.get('audit_note'):
        note = AuditNote(
            filing_id=filing.id,
            note_content=data['audit_note'],
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role
        )
        db.session.add(note)

    db.session.commit()

    return jsonify({
        'success': True,
        'data': filing.to_dict(),
        'message': '签收完成'
    })


@filing_bp.route('/<int:filing_id>/attachments', methods=['POST'])
@login_required
def add_attachment(filing_id):
    data = request.get_json()
    user = g.current_user

    filing = MerchantFiling.query.get(filing_id)
    if not filing:
        return jsonify({'success': False, 'error': '商户备案单不存在', 'error_code': 'filing_not_found'}), 404

    attachment = Attachment(
        filing_id=filing_id,
        file_name=data['file_name'],
        file_type=data.get('file_type'),
        file_size=data.get('file_size', 0),
        category=data.get('category', Attachment.CATEGORY_OTHER),
        uploaded_by=user.id
    )
    db.session.add(attachment)

    if data.get('category') == Attachment.CATEGORY_MATERIAL:
        mat_count = Attachment.query.filter_by(
            filing_id=filing_id, category=Attachment.CATEGORY_MATERIAL
        ).count() + 1
        if mat_count >= 2:
            filing.has_materials = True
    elif data.get('category') == Attachment.CATEGORY_EVIDENCE:
        ev_count = Attachment.query.filter_by(
            filing_id=filing_id, category=Attachment.CATEGORY_EVIDENCE
        ).count() + 1
        if ev_count >= 2:
            filing.has_evidence = True

    db.session.commit()

    return jsonify({
        'success': True,
        'data': attachment.to_dict()
    })


@filing_bp.route('/<int:filing_id>/audit-notes', methods=['POST'])
@login_required
def add_audit_note(filing_id):
    data = request.get_json()
    user = g.current_user

    filing = MerchantFiling.query.get(filing_id)
    if not filing:
        return jsonify({'success': False, 'error': '商户备案单不存在', 'error_code': 'filing_not_found'}), 404

    note = AuditNote(
        filing_id=filing_id,
        note_content=data['note_content'],
        operator_id=user.id,
        operator_name=user.real_name,
        operator_role=user.role
    )
    db.session.add(note)
    db.session.commit()

    return jsonify({
        'success': True,
        'data': note.to_dict()
    })


@filing_bp.route('/statuses', methods=['GET'])
@login_required
def get_statuses():
    return jsonify({
        'success': True,
        'data': [
            {'key': k, 'name': v} for k, v in MerchantFiling.STATUS_NAMES.items()
        ]
    })


@filing_bp.route('/stages', methods=['GET'])
@login_required
def get_stages():
    return jsonify({
        'success': True,
        'data': [
            {'key': k, 'name': v} for k, v in MerchantFiling.STAGE_NAMES.items()
        ]
    })


@filing_bp.route('/priorities', methods=['GET'])
@login_required
def get_priorities():
    return jsonify({
        'success': True,
        'data': [
            {'key': k, 'name': v} for k, v in MerchantFiling.PRIORITY_NAMES.items()
        ]
    })
