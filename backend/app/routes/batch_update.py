from flask import Blueprint, request
from app import db
from app.models import ImmuneRecord, ProcessLog, AuditNote
from app.utils import (
    login_required, role_required, validate_status_transition,
    validate_required_evidence, validate_version, write_process_log,
    write_audit_note, get_next_handler, paginate_query,
    error_response, success_response, compute_allowed_actions
)

batch_update_bp = Blueprint('batch_update', __name__)


@batch_update_bp.route('/update', methods=['POST'])
@login_required
def batch_update():
    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    ids = data.get('ids', [])
    target_status = data.get('target_status')
    common_comment = data.get('common_comment', '')
    items = data.get('items', [])

    if not ids and not items:
        return error_response('400', '必须指定 ids 或 items')

    if not target_status:
        return error_response('400', '缺少 target_status 字段')

    user = request.current_user
    role_view = data.get('role_view') if data else None

    if not items:
        items = [{'id': rid} for rid in ids]

    total = len(items)
    success_count = 0
    fail_count = 0
    results = []

    for item in items:
        rid = item.get('id')
        if not rid:
            fail_count += 1
            results.append({
                'id': rid,
                'success': False,
                'error': '缺少记录ID',
                'from_status': None,
                'to_status': None,
                'allowed_actions': [],
                'disallowed_actions': []
            })
            continue

        submitted_version = item.get('version')
        comment = item.get('comment', common_comment)
        audit_status = item.get('audit_status')
        abnormal_reason = item.get('abnormal_reason')
        reject_reason = item.get('reject_reason')

        try:
            record = ImmuneRecord.query.filter_by(id=rid, is_deleted=0).first()
            if not record:
                fail_count += 1
                results.append({
                    'id': rid,
                    'success': False,
                    'error': '记录不存在',
                    'from_status': None,
                    'to_status': None,
                    'allowed_actions': [],
                    'disallowed_actions': []
                })
                continue

            current_status = record.status

            allowed_actions, disallowed_actions = compute_allowed_actions(record, user, role_view)

            ok, err = validate_version(record.version, submitted_version)
            if not ok:
                fail_count += 1
                results.append({
                    'id': rid,
                    'success': False,
                    'error': err,
                    'from_status': current_status,
                    'to_status': None,
                    'allowed_actions': allowed_actions,
                    'disallowed_actions': disallowed_actions
                })
                continue

            ok, err = validate_status_transition(
                current_status, target_status, user.role,
                record.current_handler, user.id
            )
            if not ok:
                fail_count += 1
                results.append({
                    'id': rid,
                    'success': False,
                    'error': err,
                    'from_status': current_status,
                    'to_status': None,
                    'allowed_actions': allowed_actions,
                    'disallowed_actions': disallowed_actions
                })
                continue

            ok, err = validate_required_evidence(rid, target_status)
            if not ok:
                fail_count += 1
                results.append({
                    'id': rid,
                    'success': False,
                    'error': err,
                    'from_status': current_status,
                    'to_status': None,
                    'allowed_actions': allowed_actions,
                    'disallowed_actions': disallowed_actions
                })
                continue

            next_handler = get_next_handler(target_status)

            if target_status == 'vet_pass':
                intermediate_status = 'pending_confirm'
                intermediate_handler = get_next_handler(intermediate_status)

                rows_affected = ImmuneRecord.query.filter_by(
                    id=rid, version=record.version
                ).update({
                    'status': intermediate_status,
                    'current_handler': intermediate_handler,
                    'version': ImmuneRecord.version + 1,
                    'reject_reason': None
                })

                if rows_affected == 0:
                    db.session.rollback()
                    fail_count += 1
                    results.append({
                        'id': rid,
                        'success': False,
                        'error': '版本冲突：数据已被他人修改',
                        'from_status': current_status,
                        'to_status': None,
                        'allowed_actions': allowed_actions,
                        'disallowed_actions': disallowed_actions
                    })
                    continue

                write_process_log(
                    rid, 'batch_vet_approve', current_status, 'vet_pass',
                    user.id, user.role, user.id, comment
                )
                write_process_log(
                    rid, 'batch_auto_transfer', 'vet_pass', intermediate_status,
                    user.id, user.role, intermediate_handler, '批量操作，系统自动流转至待确认'
                )

                if audit_status:
                    write_audit_note(
                        rid, user.id, user.role, audit_status, comment, 1
                    )

                db.session.commit()
                success_count += 1
                refreshed = ImmuneRecord.query.filter_by(id=rid).first()
                final_allowed, final_disallowed = compute_allowed_actions(refreshed, user) if refreshed else (allowed_actions, disallowed_actions)
                results.append({
                    'id': rid,
                    'success': True,
                    'error': None,
                    'from_status': current_status,
                    'to_status': intermediate_status,
                    'allowed_actions': final_allowed,
                    'disallowed_actions': final_disallowed
                })

            else:
                update_data = {
                    'status': target_status,
                    'version': ImmuneRecord.version + 1
                }

                if target_status == 'abnormal' and abnormal_reason:
                    update_data['abnormal_reason'] = abnormal_reason

                if target_status in ['verify_reject', 'confirm_reject'] and reject_reason:
                    update_data['reject_reason'] = reject_reason
                    update_data['abnormal_reason'] = None
                elif target_status not in ['abnormal']:
                    update_data['reject_reason'] = None

                if next_handler:
                    update_data['current_handler'] = next_handler

                rows_affected = ImmuneRecord.query.filter_by(
                    id=rid, version=record.version
                ).update(update_data)

                if rows_affected == 0:
                    db.session.rollback()
                    fail_count += 1
                    results.append({
                        'id': rid,
                        'success': False,
                        'error': '版本冲突：数据已被他人修改',
                        'from_status': current_status,
                        'to_status': None,
                        'allowed_actions': allowed_actions,
                        'disallowed_actions': disallowed_actions
                    })
                    continue

                action_map = {
                    'pending_verify': 'batch_submit',
                    'vet_pass': 'batch_vet_approve',
                    'verify_reject': 'batch_vet_reject',
                    'pending_confirm': 'batch_auto_transfer',
                    'confirm_pass': 'batch_confirm_approve',
                    'confirm_reject': 'batch_confirm_reject',
                    'abnormal': 'batch_mark_abnormal'
                }
                action = action_map.get(target_status, 'batch_status_update')

                write_process_log(
                    rid, action, current_status, target_status,
                    user.id, user.role, next_handler, comment
                )

                if audit_status:
                    write_audit_note(
                        rid, user.id, user.role, audit_status, comment, 1
                    )

                db.session.commit()
                success_count += 1
                refreshed = ImmuneRecord.query.filter_by(id=rid).first()
                final_allowed, final_disallowed = compute_allowed_actions(refreshed, user) if refreshed else (allowed_actions, disallowed_actions)
                results.append({
                    'id': rid,
                    'success': True,
                    'error': None,
                    'from_status': current_status,
                    'to_status': target_status,
                    'allowed_actions': final_allowed,
                    'disallowed_actions': final_disallowed
                })

        except Exception as e:
            db.session.rollback()
            fail_count += 1
            results.append({
                'id': rid,
                'success': False,
                'error': f'操作失败: {str(e)}',
                'from_status': current_status if 'current_status' in locals() else None,
                'to_status': None,
                'allowed_actions': allowed_actions if 'allowed_actions' in locals() else [],
                'disallowed_actions': disallowed_actions if 'disallowed_actions' in locals() else []
            })

    return success_response({
        'total': total,
        'success_count': success_count,
        'fail_count': fail_count,
        'results': results
    }, '批量操作完成')


@batch_update_bp.route('/audits', methods=['GET'])
@role_required('vet', 'manager')
def list_batch_audits():
    page = request.args.get('page', 1)
    page_size = request.args.get('page_size', 20)
    user = request.current_user

    query = ProcessLog.query.filter(
        ProcessLog.action.like('batch_%')
    ).order_by(ProcessLog.created_at.desc())

    items, total, page, page_size = paginate_query(query, page, page_size)

    unique_batch_logs = {}
    for log in items:
        key = log.created_at.strftime('%Y%m%d%H%M') + '_' + str(log.operator)
        if key not in unique_batch_logs:
            unique_batch_logs[key] = {
                'batch_key': key,
                'operator': log.operator,
                'operator_name': log.operator_name,
                'operator_role': log.operator_role,
                'created_at': log.created_at.strftime('%Y-%m-%d %H:%M:%S'),
                'action': log.action,
                'count': 0
            }
        unique_batch_logs[key]['count'] += 1

    return success_response({
        'items': list(unique_batch_logs.values()),
        'raw_logs': [l.to_dict() for l in items],
        'total': total,
        'page': page,
        'page_size': page_size
    })
