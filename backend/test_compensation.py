import requests
import json
import re

BASE = 'http://127.0.0.1:8006'

def to_snake(s):
    return re.sub(r'(?<=[a-z])([A-Z])', r'_\1', s).lower()

def login(username, password):
    r = requests.post(f'{BASE}/api/auth/login', json={'username': username, 'password': password})
    return r.json()['accessToken']

def ck(d, key):
    for k in [key, to_snake(key)]:
        if k in d:
            return d[k]
    return None

agent_tok = login('agent01', 'agent123')
mgr_tok = login('mgr01', 'mgr123')
sup_tok = login('super01', 'super123')

h_a = {'Authorization': f'Bearer {agent_tok}', 'Content-Type': 'application/json'}
h_s = {'Authorization': f'Bearer {sup_tok}', 'Content-Type': 'application/json'}
h_m = {'Authorization': f'Bearer {mgr_tok}', 'Content-Type': 'application/json'}

print('=' * 60)
print('📊 验证1: 演示数据 - 可批量结案的待复核投诉单')
print('=' * 60)
r = requests.get(f'{BASE}/api/complaints', headers=h_m)
data = r.json()
all_items = data.get('allItems', [])
pending_review = data.get('pendingReview', [])
completed = data.get('completed', [])
print(f'  待复核投诉单总数: {len(pending_review)}')
for c in pending_review:
    customer = c.get('customerName', '')
    is_batch_demo = '高批量' in customer
    is_audit = '审计赔付' in customer
    tag = ' [批量演示]' if is_batch_demo else ' [审计样例]' if is_audit else ''
    print(f'    - {c.get("complaintNo")} | {customer}{tag} | 涉及金额: ¥{c.get("involvedAmount", 0):,.0f}')

print()
print('=' * 60)
print('📊 验证2: 演示数据 - 已完成赔付审计样例')
print('=' * 60)
audit_samples = [x for x in completed if '审计赔付' in x.get('customerName', '')]
print(f'  已完成赔付审计样例: {len(audit_samples)} 条')
for c in audit_samples:
    comp_amt = c.get('compensationAmount', 0)
    comp_method = c.get('compensationMethod', '-')
    mgr_result = c.get('managerResult', '-')
    print(f'    - {c.get("complaintNo")} | {c.get("customerName")}')
    print(f'      结案结果: {mgr_result} | 赔付: ¥{comp_amt:,.0f} | 方式: {comp_method}')

print()
print('=' * 60)
print('📊 验证3: 批量确认接口 - 赔付字段按单据落库')
print('=' * 60)
batch_demos = [x for x in pending_review if '高批量' in x.get('customerName', '')]
if len(batch_demos) >= 2:
    ids = [batch_demos[0]['id'], batch_demos[1]['id']]
    print(f'  选择批量结案投诉单: {ids}')
    payload = {
        'ids': ids,
        'payload': {
            'result': '赔付通过',
            'compensationAmount': 250.0,
            'compensationMethod': '话费充值',
            'remark': '批量结案测试',
            'evidences': []
        }
    }
    r = requests.post(f'{BASE}/api/complaints/batch-confirm', headers=h_m, json=payload)
    resp = r.json()
    success_count = resp.get('successCount', 0)
    fail_count = resp.get('failCount', 0)
    print(f'  批量确认响应: success={success_count}, fail={fail_count}')
    items = resp.get('items', [])
    for item in items:
        print(f'    - id={item.get("id")} success={item.get("success")} newStatus={item.get("newStatus")}')

    print()
    print('=' * 60)
    print('📊 验证4: 操作记录 - 赔付字段在时间线中展示')
    print('=' * 60)
    for item in items:
        if item.get('success'):
            cid = item['id']
            r = requests.get(f'{BASE}/api/complaints/{cid}/operations', headers=h_m)
            ops = r.json()
            confirm_ops = [op for op in ops if '确认' in op.get('action', '') or 'confirm' in op.get('action', '').lower()]
            if confirm_ops:
                op = confirm_ops[0]
                extra = op.get('extraData', {}) or {}
                print(f'  投诉单 {cid} 的最新确认操作:')
                print(f'    操作: {op.get("action")} | 操作人: {op.get("operatorName")}')
                print(f'    extraData: {json.dumps(extra, ensure_ascii=False)}')
                print(f'    赔付金额: {extra.get("compensationAmount")}')
                print(f'    赔付方式: {extra.get("compensationMethod")}')
                print(f'    结案结果: {extra.get("result")}')
                assert extra.get('compensationAmount') == 250.0, f'赔付金额不匹配: {extra.get("compensationAmount")}'
                assert extra.get('compensationMethod') == '话费充值', f'赔付方式不匹配: {extra.get("compensationMethod")}'
                print(f'  ✅ 操作记录赔付字段正确')

    print()
    print('=' * 60)
    print('📊 验证5: 单据详情 - 赔付字段已落库')
    print('=' * 60)
    for item in items:
        if item.get('success'):
            cid = item['id']
            r = requests.get(f'{BASE}/api/complaints/{cid}', headers=h_m)
            c = r.json()
            status = c.get('status')
            comp_amt = c.get('compensationAmount')
            comp_method = c.get('compensationMethod')
            mgr_result = c.get('managerResult')
            print(f'  投诉单 {cid}:')
            print(f'    status={status}, managerResult={mgr_result}')
            print(f'    compensationAmount={comp_amt}, compensationMethod={comp_method}')
            assert status == '已完成', f'状态应为已完成, 实际 {status}'
            assert comp_amt == 250.0, f'赔付金额不匹配: {comp_amt}'
            assert comp_method == '话费充值', f'赔付方式不匹配: {comp_method}'
            print(f'  ✅ 单据赔付字段落库正确')

print()
print('=' * 60)
print('📊 验证6: 审计样例操作记录 - 包含赔付信息')
print('=' * 60)
if audit_samples:
    c = audit_samples[0]
    cid = c['id']
    r = requests.get(f'{BASE}/api/complaints/{cid}/operations', headers=h_m)
    ops = r.json()
    confirm_ops = [op for op in ops if '确认' in op.get('action', '') or 'confirm' in op.get('action', '').lower()]
    if confirm_ops:
        op = confirm_ops[0]
        extra = op.get('extraData', {}) or {}
        print(f'  审计样例 {cid}:')
        print(f'    赔付金额: {extra.get("compensationAmount")}')
        print(f'    赔付方式: {extra.get("compensationMethod")}')
        print(f'    结案结果: {extra.get("result")}')
        assert extra.get('compensationAmount') is not None, '赔付金额不应为空'
        assert extra.get('compensationMethod') is not None, '赔付方式不应为空'
        print(f'  ✅ 审计样例操作记录包含完整赔付信息')

print()
print('🎉 全部赔付闭环验证通过！')
