from flask import Blueprint, request
from app import db
from app.models import ImmuneRecord, AuditNote
from app.utils import (
    login_required, role_required, write_audit_note,
    error_response, success_response
)

audit_bp = Blueprint('audit', __name__)


@audit_bp.route('/records/<int:record_id>/audit', methods=['POST'])
@login_required
def add_audit_note(record_id):
    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    audit_status = data.get('audit_status')
    comment = data.get('comment', '')
    evidence_checked = data.get('evidence_checked', 0)

    valid_statuses = ['pending_check', 'check_failed', 'check_completed']
    if audit_status and audit_status not in valid_statuses:
        return error_response('400', f'audit_status 必须是: {", ".join(valid_statuses)}')

    user = request.current_user

    if record.status in ['pending_verify', 'vet_pass', 'verify_reject']:
        if user.role not in ['vet', 'manager']:
            return error_response('403', '只有兽医或场长可以添加审计备注', 403)
    elif record.status in ['pending_confirm', 'confirm_pass', 'confirm_reject']:
        if user.role != 'manager':
            return error_response('403', '只有场长可以添加审计备注', 403)

    final_audit_status = audit_status or 'pending_check'
    final_evidence = 1 if evidence_checked else 0

    write_audit_note(
        record_id, user.id, user.role,
        final_audit_status, comment, final_evidence
    )
    db.session.commit()

    return success_response(None, '审计备注添加成功')


@audit_bp.route('/records/<int:record_id>/audits', methods=['GET'])
@login_required
def list_audit_notes(record_id):
    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    notes = AuditNote.query.filter_by(record_id=record_id).order_by(AuditNote.created_at.desc()).all()
    return success_response([n.to_dict() for n in notes])


@audit_bp.route('/audits/pending', methods=['GET'])
@role_required('vet', 'manager')
def list_pending_audits():
    from app.models import ImmuneRecord
    user = request.current_user
    page = request.args.get('page', 1)
    page_size = request.args.get('page_size', 20)

    statuses = ['pending_verify', 'vet_pass', 'verify_reject']
    if user.role == 'manager':
        statuses.extend(['pending_confirm', 'confirm_pass', 'confirm_reject'])

    query = ImmuneRecord.query.filter(
        ImmuneRecord.status.in_(statuses),
        ImmuneRecord.is_deleted == 0
    ).order_by(ImmuneRecord.created_at.desc())

    from app.utils import paginate_query
    items, total, page, page_size = paginate_query(query, page, page_size)

    return success_response({
        'items': [r.to_dict() for r in items],
        'total': total,
        'page': page,
        'page_size': page_size
    })
