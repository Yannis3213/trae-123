from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify, g
from app import db
from models import (
    MerchantFiling, ImportBatch, BatchItemResult, ProcessingRecord,
    User, ExceptionReason, AuditNote, Attachment
)
from utils import login_required, role_required, generate_filing_no, generate_batch_no, validate_version

batch_bp = Blueprint('batch', __name__)


@batch_bp.route('/batches', methods=['GET'])
@login_required
def list_batches():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status')
    keyword = request.args.get('keyword')

    query = ImportBatch.query
    if status:
        query = query.filter_by(status=status)
    if keyword:
        query = query.filter(
            (ImportBatch.batch_no.like(f'%{keyword}%')) |
            (ImportBatch.batch_name.like(f'%{keyword}%'))
        )
    query = query.order_by(ImportBatch.created_at.desc())

    total = query.count()
    batches = query.offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': {
            'items': [b.to_dict() for b in batches],
            'total': total,
            'page': page,
            'per_page': per_page
        }
    })


@batch_bp.route('/batches/<int:batch_id>', methods=['GET'])
@login_required
def get_batch(batch_id):
    batch = ImportBatch.query.get(batch_id)
    if not batch:
        return jsonify({'success': False, 'error': '批次不存在', 'error_code': 'batch_not_found'}), 404

    data = batch.to_dict()
    items = BatchItemResult.query.filter_by(batch_id=batch_id).order_by(BatchItemResult.row_index).all()
    data['items'] = [item.to_dict() for item in items]

    return jsonify({
        'success': True,
        'data': data
    })


@batch_bp.route('/import', methods=['POST'])
@role_required(User.ROLE_COMMUNITY)
def batch_import():
    data = request.get_json()
    user = g.current_user
    items = data.get('items', [])
    batch_name = data.get('batch_name', '批量导入')
    source = data.get('source', '离线台账导入')

    if not items:
        return jsonify({
            'success': False,
            'error': '导入数据为空',
            'error_code': 'empty_import'
        }), 400

    batch = ImportBatch(
        batch_no=generate_batch_no(),
        batch_name=batch_name,
        source=source,
        total_count=len(items),
        imported_by=user.id,
        imported_by_name=user.real_name,
        status=ImportBatch.STATUS_PROCESSING
    )
    db.session.add(batch)
    db.session.flush()

    street_clerks = User.query.filter_by(role=User.ROLE_STREET).all()
    handler = street_clerks[0] if street_clerks else None

    success_count = 0
    fail_count = 0
    result_items = []

    for idx, item in enumerate(items):
        row_idx = idx + 1
        merchant_name = item.get('merchant_name', '')
        business_license = item.get('business_license', '')

        error_code = None
        error_message = None
        filing_id = None

        try:
            if not merchant_name:
                error_code = BatchItemResult.ERROR_MISSING_FIELD
                error_message = f'第{row_idx}行：缺少商户名称'
            elif business_license and MerchantFiling.query.filter_by(business_license=business_license).first():
                existing = MerchantFiling.query.filter_by(business_license=business_license).first()
                error_code = BatchItemResult.ERROR_DUPLICATE
                error_message = f'第{row_idx}行：统一社会信用代码【{business_license}】已存在，备案单号：{existing.filing_no}'
            else:
                deadline = None
                if item.get('deadline'):
                    try:
                        deadline = datetime.strptime(item['deadline'], '%Y-%m-%d')
                    except:
                        deadline = datetime.now() + timedelta(days=10)
                else:
                    deadline = datetime.now() + timedelta(days=10)

                filing = MerchantFiling(
                    filing_no=generate_filing_no(),
                    merchant_name=merchant_name,
                    merchant_type=item.get('merchant_type'),
                    business_license=business_license or None,
                    legal_person=item.get('legal_person'),
                    contact_phone=item.get('contact_phone'),
                    address=item.get('address'),
                    business_scope=item.get('business_scope'),
                    responsible_person=user.real_name,
                    priority=item.get('priority', MerchantFiling.PRIORITY_NORMAL),
                    deadline=deadline,
                    current_handler=handler.real_name if handler else None,
                    current_handler_id=handler.id if handler else None,
                    status=MerchantFiling.STATUS_PENDING_SIGN,
                    workflow_stage=MerchantFiling.STAGE_REVIEW,
                    batch_id=batch.id,
                    created_by=user.id,
                    review_deadline=datetime.now() + timedelta(days=3),
                    site_check_deadline=datetime.now() + timedelta(days=7)
                )
                db.session.add(filing)
                db.session.flush()
                filing_id = filing.id
                success_count += 1

                record = ProcessingRecord(
                    filing_id=filing.id,
                    action=ProcessingRecord.ACTION_SUBMIT,
                    from_status=MerchantFiling.STATUS_DRAFT,
                    to_status=MerchantFiling.STATUS_PENDING_SIGN,
                    operator_id=user.id,
                    operator_name=user.real_name,
                    operator_role=user.role,
                    result=ProcessingRecord.RESULT_SUCCESS,
                    remark=f'批量导入提交（批次：{batch.batch_no}）'
                )
                db.session.add(record)

        except Exception as e:
            error_code = BatchItemResult.ERROR_VALIDATION
            error_message = f'第{row_idx}行：处理异常 - {str(e)}'
            fail_count += 1

        if error_code:
            fail_count += 1

        result_item = BatchItemResult(
            batch_id=batch.id,
            filing_id=filing_id,
            row_index=row_idx,
            merchant_name=merchant_name,
            business_license=business_license,
            success=(error_code is None),
            error_code=error_code,
            error_message=error_message
        )
        db.session.add(result_item)
        result_items.append(result_item)

    if fail_count == 0:
        batch.status = ImportBatch.STATUS_COMPLETED
    elif success_count > 0:
        batch.status = ImportBatch.STATUS_PARTIAL
    else:
        batch.status = ImportBatch.STATUS_PROCESSING

    batch.success_count = success_count
    batch.fail_count = fail_count

    db.session.commit()

    return jsonify({
        'success': True,
        'data': {
            'batch': batch.to_dict(),
            'items': [item.to_dict() for item in result_items]
        },
        'message': f'批量导入完成：成功 {success_count} 条，失败 {fail_count} 条'
    })


@batch_bp.route('/batches/<int:batch_id>/retry', methods=['POST'])
@role_required(User.ROLE_COMMUNITY)
def batch_retry(batch_id):
    data = request.get_json() or {}
    user = g.current_user
    item_ids = data.get('item_ids', [])

    batch = ImportBatch.query.get(batch_id)
    if not batch:
        return jsonify({'success': False, 'error': '批次不存在', 'error_code': 'batch_not_found'}), 404

    street_clerks = User.query.filter_by(role=User.ROLE_STREET).all()
    handler = street_clerks[0] if street_clerks else None

    query = BatchItemResult.query.filter_by(batch_id=batch_id, success=False)
    if item_ids:
        query = query.filter(BatchItemResult.id.in_(item_ids))
    failed_items = query.all()

    new_success = 0
    new_fail = 0
    result_items = []

    for item in failed_items:
        merchant_name = item.merchant_name
        business_license = item.business_license
        error_code = None
        error_message = None

        try:
            if not merchant_name:
                error_code = BatchItemResult.ERROR_MISSING_FIELD
                error_message = '缺少商户名称'
            elif business_license and MerchantFiling.query.filter(
                MerchantFiling.business_license == business_license,
                MerchantFiling.id != item.filing_id
            ).first():
                existing = MerchantFiling.query.filter_by(business_license=business_license).first()
                error_code = BatchItemResult.ERROR_DUPLICATE
                error_message = f'统一社会信用代码【{business_license}】已存在，备案单号：{existing.filing_no}'
            else:
                if item.filing_id:
                    filing = MerchantFiling.query.get(item.filing_id)
                    if filing:
                        filing.status = MerchantFiling.STATUS_PENDING_SIGN
                        filing.workflow_stage = MerchantFiling.STAGE_REVIEW
                        filing.version += 1
                        filing.current_handler = handler.real_name if handler else None
                        filing.current_handler_id = handler.id if handler else None
                else:
                    filing = MerchantFiling(
                        filing_no=generate_filing_no(),
                        merchant_name=merchant_name,
                        business_license=business_license or None,
                        responsible_person=user.real_name,
                        priority=MerchantFiling.PRIORITY_NORMAL,
                        deadline=datetime.now() + timedelta(days=10),
                        current_handler=handler.real_name if handler else None,
                        current_handler_id=handler.id if handler else None,
                        status=MerchantFiling.STATUS_PENDING_SIGN,
                        workflow_stage=MerchantFiling.STAGE_REVIEW,
                        batch_id=batch.id,
                        created_by=user.id,
                        review_deadline=datetime.now() + timedelta(days=3),
                        site_check_deadline=datetime.now() + timedelta(days=7)
                    )
                    db.session.add(filing)
                    db.session.flush()
                    item.filing_id = filing.id

                item.success = True
                item.error_code = None
                item.error_message = None
                item.retry_count = (item.retry_count or 0) + 1
                item.last_retry_at = datetime.now()
                new_success += 1

        except Exception as e:
            error_code = BatchItemResult.ERROR_VALIDATION
            error_message = f'重试异常 - {str(e)}'
            item.retry_count = (item.retry_count or 0) + 1
            item.last_retry_at = datetime.now()
            new_fail += 1

        if error_code:
            item.error_code = error_code
            item.error_message = error_message
            new_fail += 1

        result_items.append(item)

    batch.success_count += new_success
    batch.fail_count = max(0, batch.fail_count - new_success)
    if batch.fail_count == 0:
        batch.status = ImportBatch.STATUS_COMPLETED

    db.session.commit()

    return jsonify({
        'success': True,
        'data': {
            'batch': batch.to_dict(),
            'items': [item.to_dict() for item in result_items]
        },
        'message': f'重试完成：新成功 {new_success} 条，仍失败 {new_fail} 条'
    })


@batch_bp.route('/process', methods=['POST'])
@login_required
def batch_process():
    data = request.get_json()
    user = g.current_user
    filing_ids = data.get('filing_ids', [])
    action = data.get('action')
    approve = data.get('approve', True)
    remark = data.get('remark', '')
    return_reason = data.get('return_reason', '')

    if not filing_ids:
        return jsonify({
            'success': False,
            'error': '请选择要处理的商户备案单',
            'error_code': 'no_filings_selected'
        }), 400

    if not action:
        return jsonify({
            'success': False,
            'error': '请指定批量操作类型',
            'error_code': 'missing_action'
        }), 400

    role_actions = {
        User.ROLE_COMMUNITY: ['submit', 'resubmit'],
        User.ROLE_STREET: ['review', 'site_check', 'return'],
        User.ROLE_LEADER: ['confirm', 'return']
    }

    if action not in role_actions.get(user.role, []):
        return jsonify({
            'success': False,
            'error': f'当前角色【{user.ROLE_NAMES.get(user.role)}】无此批量操作权限',
            'error_code': 'permission_denied'
        }), 403

    results = []
    street_clerks = User.query.filter_by(role=User.ROLE_STREET).all()
    leaders = User.query.filter_by(role=User.ROLE_LEADER).all()
    community_workers = User.query.filter_by(role=User.ROLE_COMMUNITY).all()
    handler_street = street_clerks[0] if street_clerks else None
    handler_leader = leaders[0] if leaders else None
    handler_community = community_workers[0] if community_workers else None

    for fid in filing_ids:
        filing = MerchantFiling.query.get(fid)
        if not filing:
            results.append({'filing_id': fid, 'success': False, 'error': '商户备案单不存在'})
            continue

        if user.role == User.ROLE_STREET and filing.current_handler_id and filing.current_handler_id != user.id:
            results.append({
                'filing_id': fid,
                'filing_no': filing.filing_no,
                'success': False,
                'error': f'当前处理人为【{filing.current_handler}】，您无权处理'
            })
            continue

        try:
            if action == 'submit' and user.role == User.ROLE_COMMUNITY:
                if filing.status not in [MerchantFiling.STATUS_DRAFT, MerchantFiling.STATUS_EXCEPTION_RETURN]:
                    results.append({
                        'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                        'error': f'状态【{filing.STATUS_NAMES.get(filing.status)}】不允许提交'
                    })
                    continue
                filing.status = MerchantFiling.STATUS_PENDING_SIGN
                filing.workflow_stage = MerchantFiling.STAGE_REVIEW
                filing.version += 1
                filing.current_handler = handler_street.real_name if handler_street else None
                filing.current_handler_id = handler_street.id if handler_street else None
                rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_SUBMIT,
                                       to_status=filing.status, operator_id=user.id,
                                       operator_name=user.real_name, operator_role=user.role,
                                       result='success', remark=f'批量提交：{remark}')
                db.session.add(rec)

            elif action == 'review' and user.role == User.ROLE_STREET:
                if filing.status not in [MerchantFiling.STATUS_PENDING_SIGN, MerchantFiling.STATUS_REVIEWING]:
                    results.append({
                        'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                        'error': f'状态【{filing.STATUS_NAMES.get(filing.status)}】不允许审核'
                    })
                    continue
                if approve:
                    if not filing.has_materials:
                        results.append({
                            'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                            'error': '备案材料不完整'
                        })
                        continue
                    filing.status = MerchantFiling.STATUS_SITE_CHECKING
                    filing.workflow_stage = MerchantFiling.STAGE_SITE_CHECK
                    filing.version += 1
                    rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_REVIEW,
                                           to_status=filing.status, operator_id=user.id,
                                           operator_name=user.real_name, operator_role=user.role,
                                           result='success', remark=f'批量审核通过：{remark}')
                else:
                    filing.status = MerchantFiling.STATUS_EXCEPTION_RETURN
                    filing.return_reason = return_reason
                    filing.version += 1
                    filing.current_handler = handler_community.real_name if handler_community else filing.responsible_person
                    filing.current_handler_id = handler_community.id if handler_community else None
                    rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_RETURN,
                                           to_status=filing.status, operator_id=user.id,
                                           operator_name=user.real_name, operator_role=user.role,
                                           result='fail', remark=f'批量退回：{return_reason}')
                    exc = ExceptionReason(filing_id=fid, reason_type=ExceptionReason.TYPE_MISSING_MATERIAL,
                                          reason_detail=return_reason, operator_id=user.id,
                                          operator_name=user.real_name)
                    db.session.add(exc)
                db.session.add(rec)

            elif action == 'site_check' and user.role == User.ROLE_STREET:
                if filing.status not in [MerchantFiling.STATUS_REVIEWING, MerchantFiling.STATUS_SITE_CHECKING]:
                    results.append({
                        'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                        'error': f'状态【{filing.STATUS_NAMES.get(filing.status)}】不允许现场核查'
                    })
                    continue
                if approve:
                    if not filing.has_evidence:
                        results.append({
                            'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                            'error': '现场核查证据不足'
                        })
                        continue
                    filing.status = MerchantFiling.STATUS_PENDING_SIGN
                    filing.workflow_stage = MerchantFiling.STAGE_CONFIRM
                    filing.version += 1
                    filing.current_handler = handler_leader.real_name if handler_leader else None
                    filing.current_handler_id = handler_leader.id if handler_leader else None
                    rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_SITE_CHECK,
                                           to_status=filing.status, operator_id=user.id,
                                           operator_name=user.real_name, operator_role=user.role,
                                           result='success', remark=f'批量核查通过：{remark}')
                else:
                    filing.status = MerchantFiling.STATUS_EXCEPTION_RETURN
                    filing.workflow_stage = MerchantFiling.STAGE_SITE_CHECK
                    filing.return_reason = return_reason
                    filing.version += 1
                    filing.current_handler = handler_community.real_name if handler_community else filing.responsible_person
                    filing.current_handler_id = handler_community.id if handler_community else None
                    rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_RETURN,
                                           to_status=filing.status, operator_id=user.id,
                                           operator_name=user.real_name, operator_role=user.role,
                                           result='fail', remark=f'批量核查退回：{return_reason}')
                    exc = ExceptionReason(filing_id=fid, reason_type=ExceptionReason.TYPE_EVIDENCE_INSUFFICIENT,
                                          reason_detail=return_reason, operator_id=user.id,
                                          operator_name=user.real_name)
                    db.session.add(exc)
                db.session.add(rec)

            elif action == 'confirm' and user.role == User.ROLE_LEADER:
                if filing.status != MerchantFiling.STATUS_PENDING_SIGN:
                    results.append({
                        'filing_id': fid, 'filing_no': filing.filing_no, 'success': False,
                        'error': f'状态【{filing.STATUS_NAMES.get(filing.status)}】不允许签收'
                    })
                    continue
                filing.status = MerchantFiling.STATUS_SIGN_COMPLETE
                filing.workflow_stage = MerchantFiling.STAGE_CONFIRM
                filing.version += 1
                filing.current_handler = None
                filing.current_handler_id = None
                rec = ProcessingRecord(filing_id=fid, action=ProcessingRecord.ACTION_CONFIRM,
                                       to_status=filing.status, operator_id=user.id,
                                       operator_name=user.real_name, operator_role=user.role,
                                       result='success', remark=f'批量签收：{remark}')
                db.session.add(rec)

            results.append({
                'filing_id': fid,
                'filing_no': filing.filing_no,
                'success': True,
                'new_status': filing.status,
                'new_status_name': filing.STATUS_NAMES.get(filing.status)
            })

        except Exception as e:
            results.append({
                'filing_id': fid,
                'filing_no': filing.filing_no,
                'success': False,
                'error': str(e)
            })

    db.session.commit()

    success_count = sum(1 for r in results if r['success'])
    fail_count = sum(1 for r in results if not r['success'])

    return jsonify({
        'success': True,
        'data': {
            'results': results,
            'success_count': success_count,
            'fail_count': fail_count
        },
        'message': f'批量处理完成：成功 {success_count} 条，失败 {fail_count} 条'
    })
