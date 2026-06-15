#!/usr/bin/env python3
import sys
import os
import json

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('FLASK_ENV', 'testing')

from app import create_app, db
from models import User, MerchantFiling, ImportBatch


def run_tests():
    app = create_app()
    client = app.test_client()
    passed = 0
    failed = 0

    def log(msg, ok=True):
        nonlocal passed, failed
        if ok:
            passed += 1
            print(f"  ✅ {msg}")
        else:
            failed += 1
            print(f"  ❌ {msg}")

    def check(cond, msg):
        log(msg, cond)
        return cond

    def auth_headers(user_id):
        return {'X-User-Id': str(user_id), 'Content-Type': 'application/json'}

    print("\n" + "=" * 60)
    print("【街道办事处-批量导入后校验商户备案单系统】接口测试")
    print("=" * 60)

    with app.app_context():
        users = User.query.all()
        community_id = users[0].id
        community2_id = users[1].id
        street_id = users[2].id
        street2_id = users[3].id
        leader_id = users[4].id

    print("\n📌 1. 用户认证与权限校验")
    r = client.post('/api/auth/login', json={'username': 'community1', 'password': '123456'})
    if check(r.status_code == 200 and r.json.get('success'), '社区专干登录成功'):
        check('user' in r.json.get('data', {}), '返回用户信息')

    r = client.post('/api/auth/login', json={'username': 'wrong', 'password': 'wrong'})
    check(r.status_code == 401, '错误账号登录返回 401')

    r = client.get('/api/filing')
    check(r.status_code == 401, '未登录访问列表返回 401')

    print("\n📌 2. 商户备案单列表查询")
    r = client.get('/api/filing', headers=auth_headers(community_id))
    if check(r.status_code == 200 and r.json.get('success'), '社区专干可查备案列表'):
        data = r.json['data']
        check('items' in data and 'total' in data, '返回分页数据结构')
        items = data['items']
        if len(items) > 0:
            item = items[0]
            check(all(k in item for k in [
                'filing_no', 'merchant_name', 'status', 'status_name',
                'responsible_person', 'priority', 'priority_name',
                'deadline', 'current_handler', 'workflow_stage_name', 'exception_tags'
            ]), '列表项包含责任人、优先级、截止时间、处理人、异常标签等字段')

    r = client.get('/api/filing?status=pending_sign', headers=auth_headers(community_id))
    check(r.status_code == 200 and r.json.get('success'), '按状态筛选正常')

    r = client.get('/api/filing?workflow_stage=review', headers=auth_headers(community_id))
    check(r.status_code == 200, '按工作区筛选正常')

    r = client.get('/api/filing?has_exception=true', headers=auth_headers(community_id))
    check(r.status_code == 200, '仅异常筛选正常')

    r = client.get('/api/filing/statistics', headers=auth_headers(street_id))
    check(r.status_code == 200 and r.json.get('success'), '统计数据接口正常')

    print("\n📌 3. 商户备案单详情")
    with app.app_context():
        filing = MerchantFiling.query.filter_by(status=MerchantFiling.STATUS_PENDING_SIGN).first()
        filing_id = filing.id
        version = filing.version

    r = client.get(f'/api/filing/{filing_id}', headers=auth_headers(community_id))
    if check(r.status_code == 200 and r.json.get('success'), '详情接口正常'):
        d = r.json['data']
        check('attachments' in d and 'processing_records' in d and 'audit_notes' in d, '详情包含附件、处理记录、审计备注')

    r = client.get('/api/filing/99999', headers=auth_headers(community_id))
    check(r.status_code == 404, '不存在的备案单返回 404')

    print("\n📌 4. 角色与权限校验 - 越权访问")
    r = client.post(f'/api/filing/{filing_id}/confirm',
                    headers=auth_headers(street_id), json={})
    check(r.status_code == 403 and r.json.get('error_code') == 'wrong_role_confirm',
          '街道科员越权执行领导签收返回 403，含明确错误码')

    r = client.post(f'/api/filing/{filing_id}/review',
                    headers=auth_headers(leader_id), json={'approve': True})
    check(r.status_code == 403 and r.json.get('error_code') == 'wrong_role_review',
          '分管领导越权执行材料审核返回 403')

    r = client.post(f'/api/filing/{filing_id}/submit',
                    headers=auth_headers(street_id), json={})
    check(r.status_code == 403, '街道科员越权提交备案单返回 403')

    with app.app_context():
        pending = MerchantFiling.query.filter_by(status=MerchantFiling.STATUS_PENDING_SIGN).first()
        other_street_pending = pending.id

    r = client.post(f'/api/filing/{other_street_pending}/review',
                    headers=auth_headers(street2_id), json={'approve': True})
    check(r.status_code == 403 and r.json.get('error_code') == 'not_current_handler',
          '非当前处理人越权审核返回 403，错误码明确')

    print("\n📌 5. 版本冲突与状态冲突校验")
    r = client.post(f'/api/filing/{filing_id}/review',
                    headers=auth_headers(street_id),
                    json={'version': 999, 'approve': True})
    check(r.status_code == 409 and r.json.get('error_code') == 'version_conflict',
          '旧版本提交返回 409，含 version_conflict 错误码')

    with app.app_context():
        completed = MerchantFiling.query.filter_by(status=MerchantFiling.STATUS_SIGN_COMPLETE).first()
        completed_id = completed.id

    r = client.post(f'/api/filing/{completed_id}/review',
                    headers=auth_headers(street_id), json={'approve': True})
    check(r.status_code == 400 and r.json.get('error_code') == 'invalid_status_review',
          '已完成状态不能再次审核，含明确错误码')

    r = client.post(f'/api/filing/{completed_id}/confirm',
                    headers=auth_headers(leader_id), json={})
    check(r.status_code == 400, '已完成状态不能再次签收')

    print("\n📌 6. 正常流程流转（四种数据场景）")
    print("  场景 1：正常流转")
    with app.app_context():
        draft = MerchantFiling(
            filing_no='TEST-NORMAL-001',
            merchant_name='正常流转测试商户',
            responsible_person='张社区',
            current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_DRAFT,
            workflow_stage=MerchantFiling.STAGE_FILING,
            has_materials=True,
            has_evidence=True,
            created_by=community_id,
        )
        db.session.add(draft)
        db.session.commit()
        normal_id = draft.id

    r = client.post(f'/api/filing/{normal_id}/submit', headers=auth_headers(community_id), json={})
    check(r.status_code == 200 and r.json.get('data', {}).get('status') == MerchantFiling.STATUS_PENDING_SIGN,
          '社区专干提交 → 待签收')

    r = client.post(f'/api/filing/{normal_id}/review', headers=auth_headers(street_id), json={'approve': True})
    check(r.status_code == 200 and r.json.get('data', {}).get('status') == MerchantFiling.STATUS_SITE_CHECKING,
          '街道科员材料审核通过 → 现场核查中')

    r = client.post(f'/api/filing/{normal_id}/site-check', headers=auth_headers(street_id), json={'approve': True})
    check(r.status_code == 200 and r.json.get('data', {}).get('status') == MerchantFiling.STATUS_PENDING_SIGN,
          '街道科员现场核查通过 → 待签收（领导）')

    r = client.post(f'/api/filing/{normal_id}/confirm', headers=auth_headers(leader_id), json={'audit_note': '测试正常签收'})
    check(r.status_code == 200 and r.json.get('data', {}).get('status') == MerchantFiling.STATUS_SIGN_COMPLETE,
          '分管领导确认 → 签收完成')

    print("  场景 2：缺材料")
    with app.app_context():
        no_mat = MerchantFiling(
            filing_no='TEST-MISSING-001',
            merchant_name='缺材料测试商户',
            responsible_person='张社区',
            current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_PENDING_SIGN,
            workflow_stage=MerchantFiling.STAGE_REVIEW,
            has_materials=False,
            has_evidence=False,
            created_by=community_id,
        )
        db.session.add(no_mat)
        db.session.commit()
        no_mat_id = no_mat.id

    r = client.post(f'/api/filing/{no_mat_id}/review', headers=auth_headers(street_id),
                    json={'approve': True})
    check(r.status_code == 400 and r.json.get('error_code') == 'missing_materials',
          '缺材料时审核通过报错，明确返回 missing_materials')

    r = client.post(f'/api/filing/{no_mat_id}/review', headers=auth_headers(street_id),
                    json={'approve': False, 'return_reason': '缺少营业执照复印件和经营场所证明'})
    check(r.status_code == 200 and r.json.get('data', {}).get('status') == MerchantFiling.STATUS_EXCEPTION_RETURN,
          '材料审核退回 → 异常回传')

    r = client.post(f'/api/filing/{no_mat_id}/submit', headers=auth_headers(community_id), json={})
    check(r.status_code == 400 and r.json.get('error_code') == 'missing_materials',
          '缺材料时重新提交失败，返回 missing_materials')

    print("  场景 3：超时逾期")
    with app.app_context():
        from datetime import datetime, timedelta
        overdue = MerchantFiling(
            filing_no='TEST-OVERDUE-001',
            merchant_name='超时测试商户',
            responsible_person='张社区',
            current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_PENDING_SIGN,
            workflow_stage=MerchantFiling.STAGE_REVIEW,
            has_materials=True,
            has_evidence=False,
            review_deadline=datetime.now() - timedelta(days=3),
            deadline=datetime.now() - timedelta(days=1),
            exception_tags='超时逾期',
            created_by=community_id,
        )
        db.session.add(overdue)
        db.session.commit()
        overdue_id = overdue.id

    r = client.get(f'/api/filing/{overdue_id}', headers=auth_headers(community_id))
    d = r.json.get('data', {})
    check('超时逾期' in d.get('exception_tags', []), '列表和详情可查询到逾期异常标签')
    check(d.get('review_deadline') is not None, '材料审核时限已记录')

    print("  场景 4：退回补正与状态冲突")
    with app.app_context():
        ret = MerchantFiling(
            filing_no='TEST-RETURN-001',
            merchant_name='退回补正测试商户',
            responsible_person='张社区',
            current_handler='张社区',
            current_handler_id=community_id,
            status=MerchantFiling.STATUS_EXCEPTION_RETURN,
            workflow_stage=MerchantFiling.STAGE_SITE_CHECK,
            has_materials=True,
            has_evidence=False,
            return_reason='现场核查证据不足',
            exception_tags='证据不足,状态冲突',
            created_by=community_id,
        )
        db.session.add(ret)
        db.session.commit()
        ret_id = ret.id

    r = client.post(f'/api/filing/{ret_id}/submit', headers=auth_headers(community_id), json={})
    check(r.status_code == 400, '核查证据不足时重新提交失败，退回补正校验生效')

    with app.app_context():
        f = MerchantFiling.query.get(ret_id)
        f.has_evidence = True
        db.session.commit()

    r = client.post(f'/api/filing/{ret_id}/submit', headers=auth_headers(community_id), json={})
    check(r.status_code == 200, '补正后重新提交成功')

    print("\n📌 7. 批量导入与批量处理")
    batch_items = [
        {'merchant_name': '批量商户A', 'business_license': '91110000BATCH0001', 'legal_person': 'A', 'contact_phone': '13900000001'},
        {'merchant_name': '批量商户B', 'business_license': '91110000BATCH0002', 'legal_person': 'B', 'contact_phone': '13900000002'},
        {'merchant_name': '', 'business_license': '91110000BATCH0003'},
        {'merchant_name': '批量商户A重复', 'business_license': '91110000BATCH0001'},
    ]

    r = client.post('/api/batch/import', headers=auth_headers(community_id),
                    json={'batch_name': '测试批量导入', 'source': '测试来源', 'items': batch_items})
    if check(r.status_code == 200 and r.json.get('success'), '批量导入接口返回成功'):
        data = r.json['data']
        batch = data['batch']
        items = data['items']
        check(batch['total_count'] == 4, '批次总数正确')
        success = [i for i in items if i['success']]
        fail = [i for i in items if not i['success']]
        check(len(success) >= 1, f'有成功记录（实际 {len(success)} 条）')
        check(len(fail) >= 2, f'有失败记录（缺商户名、重复统一信用代码，实际 {len(fail)} 条）')

        has_dup = any(i.get('error_code') == 'duplicate' for i in fail)
        check(has_dup, '失败含重复数据错误码 duplicate')
        has_missing = any(i.get('error_code') == 'missing_field' for i in fail)
        check(has_missing, '失败含缺字段错误码 missing_field')

        batch_id = batch['id']
        for it in items:
            if not it['success'] and it.get('error_message'):
                check(True, f'  - 第{it.get("row_index")}条失败原因明确：{it["error_message"]}')
                break

    print("\n📌 8. 批量处理（部分成功）")
    with app.app_context():
        f1 = MerchantFiling(
            filing_no='TEST-BATCH-001', merchant_name='批量处理1',
            responsible_person='张社区', current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_PENDING_SIGN, workflow_stage=MerchantFiling.STAGE_REVIEW,
            has_materials=True, created_by=community_id,
        )
        f2 = MerchantFiling(
            filing_no='TEST-BATCH-002', merchant_name='批量处理2',
            responsible_person='张社区', current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_PENDING_SIGN, workflow_stage=MerchantFiling.STAGE_REVIEW,
            has_materials=False, created_by=community_id,
        )
        f3 = MerchantFiling(
            filing_no='TEST-BATCH-003', merchant_name='批量处理3',
            responsible_person='张社区', current_handler='王街道',
            current_handler_id=street_id,
            status=MerchantFiling.STATUS_PENDING_SIGN, workflow_stage=MerchantFiling.STAGE_REVIEW,
            has_materials=True, created_by=community_id,
        )
        db.session.add_all([f1, f2, f3])
        db.session.commit()
        b_ids = [f1.id, f2.id, f3.id]

    r = client.post('/api/batch/process', headers=auth_headers(street_id),
                    json={'filing_ids': b_ids, 'action': 'review', 'approve': True, 'remark': '批量审核测试'})
    if check(r.status_code == 200 and r.json.get('success'), '批量审核请求成功'):
        d = r.json['data']
        check(d['success_count'] == 2 and d['fail_count'] == 1,
              f'部分成功：2条通过，1条因缺材料失败（实际成功{d["success_count"]} 失败{d["fail_count"]}）')
        for res in d['results']:
            if not res['success']:
                check('缺材料' in (res.get('error') or ''), f'  - 失败项错误原因明确：{res.get("error")}')

    print("\n📌 9. 审计轨迹")
    r = client.get('/api/audit/trail/all', headers=auth_headers(leader_id))
    check(r.status_code == 200 and r.json.get('success'), '审计轨迹查询正常')
    records = r.json['data']['items']
    check(len(records) > 0, f'有审计记录（共 {len(records)} 条）')

    r = client.get(f'/api/audit/trail/{normal_id}', headers=auth_headers(leader_id))
    if check(r.status_code == 200 and r.json.get('success'), '单条备案单审计轨迹正常'):
        d = r.json['data']
        check('processing_records' in d and len(d['processing_records']) >= 4,
              f'包含完整处理记录链（实际 {len(d.get("processing_records", []))} 条）')

    print("\n📌 10. SQLite 持久化一致性")
    with app.app_context():
        total_filings = MerchantFiling.query.count()
        list_total = None
    r = client.get('/api/filing?per_page=1000', headers=auth_headers(community_id))
    if r.status_code == 200:
        list_total = r.json['data']['total']
    check(list_total == total_filings,
          f'列表统计与数据库一致（DB:{total_filings}，API:{list_total}）')

    with app.app_context():
        f = MerchantFiling.query.get(normal_id)
        records_count = f.processing_records.count()
    r = client.get(f'/api/filing/{normal_id}', headers=auth_headers(community_id))
    api_records = len(r.json.get('data', {}).get('processing_records', []))
    check(records_count == api_records,
          f'详情处理记录数一致（DB:{records_count}，API:{api_records}）')

    with app.app_context():
        batch_count = ImportBatch.query.count()
    r = client.get('/api/batch/batches?per_page=1000', headers=auth_headers(community_id))
    api_batch_count = r.json.get('data', {}).get('total', 0)
    check(batch_count == api_batch_count,
          f'批次总数一致（DB:{batch_count}，API:{api_batch_count}）')

    print("\n" + "=" * 60)
    print(f"测试完成：✅ 通过 {passed} 项，❌ 失败 {failed} 项")
    print("=" * 60)

    return failed == 0


if __name__ == '__main__':
    success = run_tests()
    sys.exit(0 if success else 1)
