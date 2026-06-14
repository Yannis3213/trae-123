from datetime import datetime
from flask import Blueprint, request
from app import db
from app.models import ImmuneRecord, ImmunePlan, Attachment, ProcessLog, AuditNote, User
from app.utils import (
    login_required, role_required, validate_status_transition,
    validate_required_evidence, validate_version, write_process_log,
    write_audit_note, get_next_handler, generate_record_no,
    paginate_query, error_response, success_response,
    compute_allowed_actions
)

records_bp = Blueprint('records', __name__)


@records_bp.route('/records', methods=['GET'])
@login_required
def list_records():
    user = request.current_user
    status = request.args.get('status')
    role_view = request.args.get('role_view')
    page = request.args.get('page', 1)
    page_size = request.args.get('page_size', 20)

    query = ImmuneRecord.query.filter_by(is_deleted=0)

    if user.role == 'breeder':
        query = query.filter(ImmuneRecord.created_by == user.id)
    elif user.role == 'vet':
        query = query.filter(ImmuneRecord.status.in_(
            ['pending_verify', 'vet_pass', 'verify_reject', 'abnormal']
        ))
    elif user.role == 'manager':
        query = query.filter(ImmuneRecord.status.in_(
            ['pending_confirm', 'confirm_pass', 'confirm_reject', 'abnormal', 'vet_pass', 'pending_verify']
        ))

    if status:
        query = query.filter(ImmuneRecord.status == status)

    status_counts = {}
    for s in ['pending_submit', 'pending_verify', 'vet_pass', 'verify_reject',
              'pending_confirm', 'confirm_pass', 'confirm_reject', 'abnormal']:
        count_query = ImmuneRecord.query.filter_by(is_deleted=0, status=s)
        if user.role == 'breeder':
            count_query = count_query.filter(ImmuneRecord.created_by == user.id)
        elif user.role == 'vet':
            count_query = count_query.filter(ImmuneRecord.status.in_(
                ['pending_verify', 'vet_pass', 'verify_reject', 'abnormal']
            ))
        status_counts[s] = count_query.count()

    query = query.order_by(ImmuneRecord.created_at.desc())
    items, total, page, page_size = paginate_query(query, page, page_size)

    items_data = []
    for r in items:
        rd = r.to_dict()
        allowed, disallowed = compute_allowed_actions(r, user, role_view)
        rd['allowed_actions'] = allowed
        rd['disallowed_actions'] = disallowed
        items_data.append(rd)

    return success_response({
        'items': items_data,
        'total': total,
        'page': page,
        'page_size': page_size,
        'summary': status_counts
    })


@records_bp.route('/records', methods=['POST'])
@role_required('breeder')
def create_record():
    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    required_fields = ['animal_type', 'ear_tag', 'vaccine_name']
    for f in required_fields:
        if not data.get(f):
            return error_response('400', f'缺少必填字段: {f}')

    record_no = data.get('record_no') or generate_record_no()
    if ImmuneRecord.query.filter_by(record_no=record_no).first():
        return error_response('400', '记录编号已存在')

    inoculate_date = data.get('inoculate_date')
    if inoculate_date:
        try:
            inoculate_date = datetime.strptime(inoculate_date, '%Y-%m-%d').date()
        except ValueError:
            return error_response('400', '接种日期格式错误，应为 YYYY-MM-DD')

    next_date = data.get('next_date')
    if next_date:
        try:
            next_date = datetime.strptime(next_date, '%Y-%m-%d').date()
        except ValueError:
            return error_response('400', '下次免疫日期格式错误，应为 YYYY-MM-DD')

    deadline = data.get('deadline')
    if deadline:
        try:
            deadline = datetime.strptime(deadline, '%Y-%m-%d').date()
        except ValueError:
            return error_response('400', '截止日期格式错误，应为 YYYY-MM-DD')

    user = request.current_user
    record = ImmuneRecord(
        record_no=record_no,
        plan_id=data.get('plan_id'),
        animal_type=data['animal_type'],
        ear_tag=data['ear_tag'],
        vaccine_name=data['vaccine_name'],
        inoculate_date=inoculate_date,
        inoculator=data.get('inoculator'),
        batch_no=data.get('batch_no'),
        next_date=next_date,
        status='pending_submit',
        current_handler=user.id,
        created_by=user.id,
        version=1,
        deadline=deadline,
        overdue_flag=0
    )
    db.session.add(record)
    db.session.flush()

    write_process_log(
        record.id, 'create', None, 'pending_submit',
        user.id, user.role, user.id, '创建免疫记录'
    )
    db.session.commit()

    return success_response(record.to_dict(), '创建成功')


@records_bp.route('/records/<int:record_id>', methods=['GET'])
@login_required
def get_record(record_id):
    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    user = request.current_user
    if user.role == 'breeder' and record.created_by != user.id:
        return error_response('403', '无权查看此记录', 403)

    attachments = Attachment.query.filter_by(record_id=record_id).all()
    process_logs = ProcessLog.query.filter_by(record_id=record_id).order_by(ProcessLog.created_at.desc()).all()
    audit_notes = AuditNote.query.filter_by(record_id=record_id).order_by(AuditNote.created_at.desc()).all()
    plan = ImmunePlan.query.get(record.plan_id) if record.plan_id else None

    result = record.to_dict()
    result['attachments'] = [a.to_dict() for a in attachments]
    result['process_logs'] = [l.to_dict() for l in process_logs]
    result['audit_notes'] = [n.to_dict() for n in audit_notes]
    result['plan'] = plan.to_dict() if plan else None

    allowed, disallowed = compute_allowed_actions(record, user, request.args.get('role_view'))
    result['allowed_actions'] = allowed
    result['disallowed_actions'] = disallowed

    return success_response(result)


@records_bp.route('/records/<int:record_id>/status', methods=['PUT'])
@login_required
def update_status(record_id):
    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    target_status = data.get('target_status')
    if not target_status:
        return error_response('400', '缺少 target_status 字段')

    submitted_version = data.get('version')
    comment = data.get('comment', '')
    audit_status = data.get('audit_status')
    abnormal_reason = data.get('abnormal_reason')
    reject_reason = data.get('reject_reason')

    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    user = request.current_user
    current_status = record.status

    ok, err = validate_version(record.version, submitted_version)
    if not ok:
        return error_response('409', err, 409)

    ok, err = validate_status_transition(
        current_status, target_status, user.role,
        record.current_handler, user.id
    )
    if not ok:
        return error_response('400', err)

    ok, err = validate_required_evidence(record_id, target_status)
    if not ok:
        return error_response('400', err)

    try:
        next_handler = get_next_handler(target_status)

        if target_status == 'vet_pass':
            intermediate_status = 'pending_confirm'
            intermediate_handler = get_next_handler(intermediate_status)

            rows_affected = ImmuneRecord.query.filter_by(
                id=record_id, version=record.version
            ).update({
                'status': intermediate_status,
                'current_handler': intermediate_handler,
                'version': ImmuneRecord.version + 1,
                'reject_reason': None
            })

            if rows_affected == 0:
                db.session.rollback()
                return error_response('409', '版本冲突：数据已被他人修改，请刷新后重试', 409)

            write_process_log(
                record_id, 'vet_approve', current_status, 'vet_pass',
                user.id, user.role, user.id, comment
            )

            if audit_status:
                write_audit_note(
                    record_id, user.id, user.role,
                    audit_status, comment, 1
                )

            write_process_log(
                record_id, 'auto_transfer', 'vet_pass', intermediate_status,
                user.id, user.role, intermediate_handler, '系统自动流转至待确认'
            )

            final_status = intermediate_status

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
                id=record_id, version=record.version
            ).update(update_data)

            if rows_affected == 0:
                db.session.rollback()
                return error_response('409', '版本冲突：数据已被他人修改，请刷新后重试', 409)

            action_map = {
                'pending_verify': 'submit',
                'vet_pass': 'vet_approve',
                'verify_reject': 'vet_reject',
                'pending_confirm': 'auto_transfer',
                'confirm_pass': 'confirm_approve',
                'confirm_reject': 'confirm_reject',
                'abnormal': 'mark_abnormal'
            }
            action = action_map.get(target_status, 'status_update')

            write_process_log(
                record_id, action, current_status, target_status,
                user.id, user.role, next_handler, comment
            )

            if audit_status:
                write_audit_note(
                    record_id, user.id, user.role,
                    audit_status, comment, 1
                )

            final_status = target_status

        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return error_response('500', f'操作失败: {str(e)}', 500)

    updated_record = ImmuneRecord.query.get(record_id)
    return success_response(updated_record.to_dict(), '状态更新成功')


@records_bp.route('/records/<int:record_id>', methods=['PUT'])
@login_required
def update_record(record_id):
    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    user = request.current_user
    if user.role == 'breeder' and record.created_by != user.id:
        return error_response('403', '无权修改此记录', 403)

    if record.status not in ['pending_submit', 'verify_reject']:
        return error_response('400', '当前状态不允许修改')

    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    updatable_fields = ['animal_type', 'ear_tag', 'vaccine_name', 'inoculator', 'batch_no']
    for field in updatable_fields:
        if field in data and data[field] is not None:
            setattr(record, field, data[field])

    date_fields = ['inoculate_date', 'next_date', 'deadline']
    for field in date_fields:
        if field in data and data[field]:
            try:
                setattr(record, field, datetime.strptime(data[field], '%Y-%m-%d').date())
            except ValueError:
                return error_response('400', f'{field} 格式错误，应为 YYYY-MM-DD')

    if 'plan_id' in data:
        record.plan_id = data['plan_id']

    db.session.commit()
    return success_response(record.to_dict(), '更新成功')


@records_bp.route('/records/<int:record_id>', methods=['DELETE'])
@role_required('breeder', 'manager')
def delete_record(record_id):
    record = ImmuneRecord.query.filter_by(id=record_id, is_deleted=0).first()
    if not record:
        return error_response('404', '记录不存在', 404)

    user = request.current_user
    if user.role == 'breeder' and record.created_by != user.id:
        return error_response('403', '无权删除此记录', 403)

    record.is_deleted = 1
    db.session.commit()
    return success_response(None, '删除成功')


@records_bp.route('/plans', methods=['GET'])
@login_required
def list_plans():
    plans = ImmunePlan.query.order_by(ImmunePlan.created_at.desc()).all()
    return success_response([p.to_dict() for p in plans])


@records_bp.route('/plans', methods=['POST'])
@role_required('vet', 'manager')
def create_plan():
    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')

    required_fields = ['plan_no', 'animal_type', 'vaccine_name', 'plan_date']
    for f in required_fields:
        if not data.get(f):
            return error_response('400', f'缺少必填字段: {f}')

    if ImmunePlan.query.filter_by(plan_no=data['plan_no']).first():
        return error_response('400', '计划编号已存在')

    try:
        plan_date = datetime.strptime(data['plan_date'], '%Y-%m-%d').date()
    except ValueError:
        return error_response('400', '计划日期格式错误')

    user = request.current_user
    plan = ImmunePlan(
        plan_no=data['plan_no'],
        animal_type=data['animal_type'],
        vaccine_name=data['vaccine_name'],
        plan_date=plan_date,
        dose=data.get('dose'),
        created_by=user.id
    )
    db.session.add(plan)
    db.session.commit()
    return success_response(plan.to_dict(), '创建成功')
