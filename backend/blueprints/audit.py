from datetime import datetime
from flask import Blueprint, request, jsonify, g
from app import db
from models import (
    MerchantFiling, ProcessingRecord, AuditNote, ExceptionReason,
    ImportBatch, User
)
from utils import login_required, role_required

audit_bp = Blueprint('audit', __name__)


@audit_bp.route('/trail/<int:filing_id>', methods=['GET'])
@login_required
def get_audit_trail(filing_id):
    filing = MerchantFiling.query.get(filing_id)
    if not filing:
        return jsonify({'success': False, 'error': '商户备案单不存在', 'error_code': 'filing_not_found'}), 404

    records = ProcessingRecord.query.filter_by(filing_id=filing_id).order_by(ProcessingRecord.created_at.desc()).all()
    notes = AuditNote.query.filter_by(filing_id=filing_id).order_by(AuditNote.created_at.desc()).all()
    exceptions = ExceptionReason.query.filter_by(filing_id=filing_id).order_by(ExceptionReason.created_at.desc()).all()

    return jsonify({
        'success': True,
        'data': {
            'filing': filing.to_dict(),
            'processing_records': [r.to_dict() for r in records],
            'audit_notes': [n.to_dict() for n in notes],
            'exception_reasons': [e.to_dict() for e in exceptions]
        }
    })


@audit_bp.route('/batches/<int:batch_id>/audit', methods=['POST'])
@role_required(User.ROLE_LEADER)
def audit_batch(batch_id):
    data = request.get_json() or {}
    user = g.current_user
    audit_note = data.get('audit_note', '').strip()

    batch = ImportBatch.query.get(batch_id)
    if not batch:
        return jsonify({'success': False, 'error': '批次不存在', 'error_code': 'batch_not_found'}), 404

    if not audit_note:
        return jsonify({
            'success': False,
            'error': '审计备注不能为空',
            'error_code': 'missing_audit_note'
        }), 400

    if batch.audited:
        return jsonify({
            'success': False,
            'error': '该批次已审计，不可重复审计',
            'error_code': 'already_audited'
        }), 400

    batch.audited = True
    batch.audited_by = user.id
    batch.audited_at = datetime.utcnow()
    batch.audit_note = audit_note
    batch.status = ImportBatch.STATUS_AUDITED

    for filing in batch.filings:
        note = AuditNote(
            filing_id=filing.id,
            note_content=f'批量审计【{batch.batch_no}】：{audit_note}',
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role
        )
        db.session.add(note)

        if filing.status not in [MerchantFiling.STATUS_SIGN_COMPLETE, MerchantFiling.STATUS_EXCEPTION_RETURN]:
            rec = ProcessingRecord(
                filing_id=filing.id,
                action='audit',
                from_status=filing.status,
                to_status=filing.status,
                operator_id=user.id,
                operator_name=user.real_name,
                operator_role=user.role,
                result=ProcessingRecord.RESULT_SUCCESS,
                remark=f'批次【{batch.batch_no}】批量审计：{audit_note}'
            )
            db.session.add(rec)

    db.session.commit()

    return jsonify({
        'success': True,
        'data': batch.to_dict(),
        'message': '批次审计完成'
    })


@audit_bp.route('/trail/all', methods=['GET'])
@login_required
def get_all_trails():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 50, type=int)
    action = request.args.get('action')
    operator_id = request.args.get('operator_id')
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')

    query = ProcessingRecord.query
    if action:
        query = query.filter_by(action=action)
    if operator_id:
        query = query.filter_by(operator_id=int(operator_id))
    if start_date:
        query = query.filter(ProcessingRecord.created_at >= datetime.strptime(start_date, '%Y-%m-%d'))
    if end_date:
        query = query.filter(ProcessingRecord.created_at <= datetime.strptime(end_date + ' 23:59:59', '%Y-%m-%d %H:%M:%S'))

    query = query.order_by(ProcessingRecord.created_at.desc())
    total = query.count()
    records = query.offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': {
            'items': [r.to_dict() for r in records],
            'total': total,
            'page': page,
            'per_page': per_page
        }
    })
