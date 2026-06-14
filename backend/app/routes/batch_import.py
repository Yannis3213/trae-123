import os
import json
import csv
from datetime import datetime
from io import StringIO
from flask import Blueprint, request, current_app
from app import db
from app.models import ImmuneRecord, ImmunePlan, ImportBatch, ImportRecord, User, ProcessLog
from app.utils import (
    login_required, role_required, generate_batch_no,
    generate_record_no, get_next_handler, write_process_log,
    paginate_query, error_response, success_response,
    compute_allowed_actions
)

batch_import_bp = Blueprint('batch_import', __name__)


@batch_import_bp.route('/import', methods=['POST'])
@role_required('vet', 'manager')
def batch_import():
    if 'file' not in request.files:
        return error_response('400', '未找到上传文件')

    file = request.files['file']
    if file.filename == '':
        return error_response('400', '未选择文件')

    if not file.filename.lower().endswith('.csv'):
        return error_response('400', '仅支持 CSV 文件')

    source = request.form.get('source', 'batch_import')
    override = request.form.get('override', 'false').lower() == 'true'
    user = request.current_user

    batch_no = generate_batch_no()

    content = file.read().decode('utf-8-sig')
    reader = csv.DictReader(StringIO(content))
    rows = list(reader)

    if not rows:
        return error_response('400', 'CSV 文件为空')

    total_count = len(rows)
    success_count = 0
    fail_count = 0
    results = []

    batch = ImportBatch(
        batch_no=batch_no,
        source=source,
        file_name=file.filename,
        total_count=total_count,
        imported_by=user.id,
        status='processing'
    )
    db.session.add(batch)
    db.session.flush()

    for idx, row in enumerate(rows):
        record_no = row.get('record_no', '').strip()
        error_msg = None
        duplicate_flag = 0
        conflict_flag = 0
        override_flag = 0
        raw_data = json.dumps(row, ensure_ascii=False)

        if not record_no:
            record_no = generate_record_no()
        else:
            existing = ImmuneRecord.query.filter_by(record_no=record_no, is_deleted=0).first()
            if existing:
                duplicate_flag = 1
                if not override:
                    override_flag = 0
                    error_msg = f'记录编号 {record_no} 已存在，未启用覆盖模式'
                    fail_count += 1
                    import_record = ImportRecord(
                        batch_id=batch.id,
                        record_no=record_no,
                        raw_data=raw_data,
                        status='fail',
                        error_msg=error_msg,
                        duplicate_flag=duplicate_flag,
                        conflict_flag=conflict_flag,
                        override_flag=override_flag
                    )
                    db.session.add(import_record)
                    results.append({
                        'row': idx + 1,
                        'record_no': record_no,
                        'success': False,
                        'error': error_msg,
                        'flags': {
                            'duplicate': duplicate_flag == 1,
                            'conflict': conflict_flag == 1,
                            'override': override_flag == 1
                        }
                    })
                    continue
                else:
                    override_flag = 1

        ear_tag = row.get('ear_tag', '').strip()
        vaccine_name = row.get('vaccine_name', '').strip()
        inoculate_date_str = row.get('inoculate_date', '').strip()

        if ear_tag and vaccine_name and inoculate_date_str:
            try:
                inoculate_date = datetime.strptime(inoculate_date_str, '%Y-%m-%d').date()
                conflict = ImmuneRecord.query.filter(
                    ImmuneRecord.ear_tag == ear_tag,
                    ImmuneRecord.vaccine_name == vaccine_name,
                    ImmuneRecord.inoculate_date == inoculate_date,
                    ImmuneRecord.is_deleted == 0,
                    ImmuneRecord.record_no != record_no if duplicate_flag else True
                ).first()
                if conflict:
                    conflict_flag = 1
                    if not override:
                        error_msg = f'耳标 {ear_tag} + 疫苗 {vaccine_name} + 接种日期 {inoculate_date_str} 冲突'
                        fail_count += 1
                        import_record = ImportRecord(
                            batch_id=batch.id,
                            record_no=record_no,
                            raw_data=raw_data,
                            status='fail',
                            error_msg=error_msg,
                            duplicate_flag=duplicate_flag,
                            conflict_flag=conflict_flag,
                            override_flag=override_flag
                        )
                        db.session.add(import_record)
                        results.append({
                            'row': idx + 1,
                            'record_no': record_no,
                            'success': False,
                            'error': error_msg,
                            'flags': {
                                'duplicate': duplicate_flag == 1,
                                'conflict': conflict_flag == 1,
                                'override': override_flag == 1
                            }
                        })
                        continue
            except ValueError:
                pass

        animal_type = row.get('animal_type', '').strip()
        if not animal_type or not ear_tag or not vaccine_name:
            error_msg = '缺少必填字段: animal_type, ear_tag, vaccine_name'
            fail_count += 1
            import_record = ImportRecord(
                batch_id=batch.id,
                record_no=record_no,
                raw_data=raw_data,
                status='fail',
                error_msg=error_msg,
                duplicate_flag=duplicate_flag,
                conflict_flag=conflict_flag,
                override_flag=override_flag
            )
            db.session.add(import_record)
            results.append({
                'row': idx + 1,
                'record_no': record_no,
                'success': False,
                'error': error_msg,
                'flags': {
                    'duplicate': duplicate_flag == 1,
                    'conflict': conflict_flag == 1,
                    'override': override_flag == 1
                }
            })
            continue

        try:
            if override and duplicate_flag:
                existing = ImmuneRecord.query.filter_by(record_no=record_no, is_deleted=0).first()
                if existing:
                    existing.animal_type = animal_type
                    existing.ear_tag = ear_tag
                    existing.vaccine_name = vaccine_name
                    existing.inoculator = row.get('inoculator', '').strip() or None
                    existing.batch_no = row.get('batch_no', '').strip() or None
                    if row.get('inoculate_date', '').strip():
                        try:
                            existing.inoculate_date = datetime.strptime(row['inoculate_date'].strip(), '%Y-%m-%d').date()
                        except ValueError:
                            pass
                    if row.get('next_date', '').strip():
                        try:
                            existing.next_date = datetime.strptime(row['next_date'].strip(), '%Y-%m-%d').date()
                        except ValueError:
                            pass
                    if row.get('plan_no', '').strip():
                        plan = ImmunePlan.query.filter_by(plan_no=row['plan_no'].strip()).first()
                        if plan:
                            existing.plan_id = plan.id
                    existing.version += 1
                    created_id = existing.id

                    write_process_log(
                        created_id, 'batch_import_override', existing.status, existing.status,
                        user.id, user.role, existing.current_handler,
                        f'批量导入覆盖，批次号: {batch_no}'
                    )
            else:
                breeder = User.query.filter_by(role='breeder').first()
                handler_id = breeder.id if breeder else user.id
                new_record = ImmuneRecord(
                    record_no=record_no,
                    animal_type=animal_type,
                    ear_tag=ear_tag,
                    vaccine_name=vaccine_name,
                    inoculator=row.get('inoculator', '').strip() or None,
                    batch_no=row.get('batch_no', '').strip() or None,
                    status='pending_submit',
                    current_handler=handler_id,
                    created_by=handler_id,
                    version=1,
                    overdue_flag=0
                )
                if row.get('inoculate_date', '').strip():
                    try:
                        new_record.inoculate_date = datetime.strptime(row['inoculate_date'].strip(), '%Y-%m-%d').date()
                    except ValueError:
                        pass
                if row.get('next_date', '').strip():
                    try:
                        new_record.next_date = datetime.strptime(row['next_date'].strip(), '%Y-%m-%d').date()
                    except ValueError:
                        pass
                if row.get('plan_no', '').strip():
                    plan = ImmunePlan.query.filter_by(plan_no=row['plan_no'].strip()).first()
                    if plan:
                        new_record.plan_id = plan.id
                db.session.add(new_record)
                db.session.flush()
                created_id = new_record.id

                write_process_log(
                    created_id, 'batch_import', None, 'pending_submit',
                    user.id, user.role, handler_id,
                    f'批量导入，批次号: {batch_no}'
                )

            success_count += 1
            import_record = ImportRecord(
                batch_id=batch.id,
                record_no=record_no,
                raw_data=raw_data,
                status='success',
                duplicate_flag=duplicate_flag,
                conflict_flag=conflict_flag,
                override_flag=override_flag
            )
            db.session.add(import_record)
            results.append({
                'row': idx + 1,
                'record_no': record_no,
                'success': True,
                'error': None,
                'flags': {
                    'duplicate': duplicate_flag == 1,
                    'conflict': conflict_flag == 1,
                    'override': override_flag == 1
                }
            })

        except Exception as e:
            fail_count += 1
            error_msg = f'导入失败: {str(e)}'
            import_record = ImportRecord(
                batch_id=batch.id,
                record_no=record_no,
                raw_data=raw_data,
                status='fail',
                error_msg=error_msg,
                duplicate_flag=duplicate_flag,
                conflict_flag=conflict_flag,
                override_flag=override_flag
            )
            db.session.add(import_record)
            results.append({
                'row': idx + 1,
                'record_no': record_no,
                'success': False,
                'error': error_msg,
                'flags': {
                    'duplicate': duplicate_flag == 1,
                    'conflict': conflict_flag == 1,
                    'override': override_flag == 1
                }
            })

    batch.success_count = success_count
    batch.fail_count = fail_count
    batch.status = 'completed'
    batch.remark = f'来源:{source}|重复:{sum(1 for r in results if r["flags"]["duplicate"])}|冲突:{sum(1 for r in results if r["flags"]["conflict"])}|覆盖:{sum(1 for r in results if r["flags"]["override"])}'

    dup_count = sum(1 for r in results if r['flags']['duplicate'])
    conflict_count = sum(1 for r in results if r['flags']['conflict'])
    override_count = sum(1 for r in results if r['flags']['override'])

    import_log = ProcessLog(
        record_id=0,
        action='batch_import',
        from_status=None,
        to_status=None,
        operator=user.id,
        operator_role=user.role,
        handler_after=None,
        comment=f'批次:{batch_no}|来源:{source}|总数:{total_count}|成功:{success_count}|失败:{fail_count}|重复:{dup_count}|冲突:{conflict_count}|覆盖:{override_count}',
        ip=request.remote_addr
    )
    db.session.add(import_log)

    db.session.commit()

    return success_response({
        'batch_no': batch_no,
        'total_count': total_count,
        'success_count': success_count,
        'fail_count': fail_count,
        'duplicate_count': dup_count,
        'conflict_count': conflict_count,
        'override_count': override_count,
        'results': results
    }, '批量导入完成')


@batch_import_bp.route('/imports', methods=['GET'])
@login_required
def list_import_batches():
    page = request.args.get('page', 1)
    page_size = request.args.get('page_size', 20)

    query = ImportBatch.query.order_by(ImportBatch.imported_at.desc())
    items, total, page, page_size = paginate_query(query, page, page_size)

    return success_response({
        'items': [b.to_dict() for b in items],
        'total': total,
        'page': page,
        'page_size': page_size
    })


@batch_import_bp.route('/imports/<int:batch_id>', methods=['GET'])
@login_required
def get_import_batch(batch_id):
    batch = ImportBatch.query.get(batch_id)
    if not batch:
        return error_response('404', '批次不存在', 404)

    records = ImportRecord.query.filter_by(batch_id=batch_id).order_by(ImportRecord.id).all()

    result = batch.to_dict()
    result['records'] = [r.to_dict() for r in records]

    return success_response(result)
