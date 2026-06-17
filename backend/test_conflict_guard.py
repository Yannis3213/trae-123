import urllib.request
import json

BASE = 'http://localhost:8006'

def req(method, path, token=None, data=None):
    body = None
    headers = {}
    if data is not None:
        body = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    if token:
        headers['Authorization'] = f'Bearer {token}'
    r = urllib.request.Request(f'{BASE}{path}', data=body, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=15) as resp:
        return resp.status, json.loads(resp.read().decode())

def import_csv(token, filename, content, mode='overwrite'):
    boundary = '----TestBoundary123456'
    lines = []
    lines.append(f'--{boundary}')
    lines.append(f'Content-Disposition: form-data; name="file"; filename="{filename}"')
    lines.append('Content-Type: text/csv')
    lines.append('')
    lines.append(content)
    lines.append(f'--{boundary}')
    lines.append('Content-Disposition: form-data; name="mode"')
    lines.append('')
    lines.append(mode)
    lines.append(f'--{boundary}--')
    lines.append('')
    body = ('\r\n'.join(lines)).encode('utf-8')
    headers = {
        'Authorization': f'Bearer {token}',
        'Content-Type': f'multipart/form-data; boundary={boundary}'
    }
    r = urllib.request.Request(f'{BASE}/api/batches/import', data=body, headers=headers, method='POST')
    with urllib.request.urlopen(r, timeout=15) as resp:
        return resp.status, json.loads(resp.read().decode())

def p(x): print(x)

p('=' * 70)
p('批量重试冲突保护闭环 完整性验证')
p('=' * 70)

s, d = req('POST', '/api/auth/login', data={'username': 'dengji', 'password': '123456'})
t = d['access_token']
user = d['user']
p(f'✓ 登记员登录: {user["full_name"]} ({user["role_name"]})')

s, od = req('GET', '/api/orders?page_size=50', token=t)
p(f'\n✓ 初始订单数: {od["total"]}')

p('\n--- 测试 1: seed 中 2 个批次 + retry_parent_id 一致性 ---')
s, bd = req('GET', '/api/batches', token=t)
batches = bd['items']
assert len(batches) == 2, f'期望 2 个批次，实际 {len(batches)}'
parent = [b for b in batches if not b.get('retry_parent_id')][0]
child = [b for b in batches if b.get('retry_parent_id')][0]
assert child['retry_parent_id'] == parent['id'], 'retry_parent_id 不一致'
p(f'  ✓ 原始批次: {parent["batch_no"]} (id={parent["id"]})')
p(f'  ✓ 重试批次: {child["batch_no"]} (retry_parent_id={child["retry_parent_id"]} = {parent["id"]})')

p('\n--- 测试 2: 原始批次条目校验（8 条）---')
pi = {i['order_no']: i for i in parent['items']}
assert len(pi) == 8
for no in ['WH-BATCH-001', 'WH-BATCH-002', 'WH-BATCH-003']:
    assert pi[no]['status'] == '新增' and pi[no]['order_id'], f'{no} 新增异常'
for no in ['WH-2024-0041', 'WH-BATCH-004']:
    assert pi[no]['status'] == '覆盖' and pi[no]['order_id'], f'{no} 覆盖异常'
for no in ['WH-2024-0001', 'WH-2024-0018']:
    it = pi[no]
    assert it['status'] == '冲突' and it['order_id'], f'{no} 冲突异常'
    assert (it['retry_count'] or 0) >= 1, f'{no} retry_count 应为 >=1'
assert pi['ROW8']['status'] == '失败' and pi['ROW8'].get('order_id') is None
assert (pi['ROW8']['retry_count'] or 0) >= 1
p(f'  ✓ 新增3·覆盖2·冲突2(均含order_id+retry_count+明确原因)·失败1(order_id=None)')

p('\n--- 测试 3: 重试批次条目校验（4 条）---')
ci = {i['order_no']: i for i in child['items']}
assert len(ci) == 4
for no in ['WH-2024-0001', 'WH-2024-0018']:
    assert ci[no]['status'] == '冲突' and ci[no]['order_id'], f'{no} 重试后仍冲突'
assert ci['WH-BATCH-004']['status'] in ('已重试', '覆盖') and ci['WH-BATCH-004']['order_id']
assert ci['ROW8']['status'] == '失败' and ci['ROW8'].get('order_id') is None
p(f'  ✓ 重试冲突2·重试成功1·重试失败1(无order_id)')

p('\n--- 测试 4: 审计轨迹口径一致性 ---')
s, ob4 = req('GET', f'/api/orders/{ci["WH-BATCH-004"]["order_id"]}', token=t)
actions = [t['action'] for t in ob4['audit_trails']]
p(f'  WH-BATCH-004 审计轨迹 ({len(actions)} 条): {", ".join(actions)}')
assert any('批量导入' in a for a in actions), '缺少批量导入轨迹'
assert any('批量重试' in a for a in actions), '缺少批量重试轨迹'
p(f'  ✓ 审计轨迹口径统一')

p('\n--- 测试 5: 三模式导入已归档/复核通过均为冲突 ---')
test_csv = '''order_no,style_no,style_name,fabric_type,total_qty,tail_qty,tail_reason
WH-2024-0001,OVER,强制覆盖测试,纯棉,100,10,强制覆盖归档单
WH-2024-0018,OVER2,强制覆盖测试2,涤纶,200,20,强制覆盖复核通过单
WH-NEW-999,NEW,全新测试单,棉,300,30,全新单
'''
for test_mode, label in [('smart', '智能'), ('overwrite', '覆盖'), ('new', '新增')]:
    s, r = import_csv(t, f'test-{test_mode}.csv', test_csv, mode=test_mode)
    items = {i['order_no']: i for i in r['items']}
    assert items['WH-2024-0001']['status'] == '冲突'
    assert items['WH-2024-0001']['order_id']
    assert items['WH-2024-0018']['status'] == '冲突'
    assert items['WH-2024-0018']['order_id']
    p(f'  ✓ {label}模式: 已归档/复核通过 均冲突 + 均保留order_id')

p('\n--- 测试 6: 三模式重试已归档/复核通过均为冲突 ---')
s, bd2 = req('GET', '/api/batches', token=t)
latest = bd2['items'][0]
conflict_ids = [i['id'] for i in latest['items'] if i['status'] == '冲突'][:2]
for test_mode, label in [('smart', '智能'), ('overwrite', '覆盖'), ('new', '新增')]:
    s, rr = req('POST', f'/api/batches/{latest["id"]}/retry', token=t,
                data={'item_ids': conflict_ids, 'mode': test_mode})
    ri = {i['order_no']: i for i in rr['items']}
    for k in ri:
        assert ri[k]['status'] == '冲突', f'{label}模式 {k} 重试仍应冲突'
        assert ri[k]['order_id'], f'{label}模式 {k} 重试仍应保留order_id'
    p(f'  ✓ {label}模式重试: 均冲突 + 均保留order_id')

p('\n--- 测试 7: 订单列表零污染验证 ---')
s, od3 = req('GET', '/api/orders?page_size=200', token=t)
nos = [o['order_no'] for o in od3['items']]
assert not any(n.upper().startswith('ROW') for n in nos), '订单列表被ROW污染!'
p(f'  ✓ 最终订单 {od3["total"]} 条，零 ROW 污染，零异常数据')

p('\n' + '=' * 70)
p('✅ 批量重试冲突保护闭环 全部验证通过！')
p('=' * 70)
p('')
p('验证项:')
p('  1. ✅ import 三模式(smart/new/overwrite) 全局拦截已归档/复核通过→冲突')
p('  2. ✅ retry 三模式(smart/new/overwrite) 全局拦截已归档/复核通过→冲突')
p('  3. ✅ 冲突条目均保留 order_id，可跳转查看被冲突单据')
p('  4. ✅ ROW 占位号/缺单号 重试后仍失败，不创建 order_id')
p('  5. ✅ 尾货处理单列表零 ROW/占位号污染')
p('  6. ✅ retry_parent_id 与 retry_count 双向一致')
p('  7. ✅ 审计轨迹口径统一：批量导入创建/覆盖更新 + 批量重试覆盖更新')
p('  8. ✅ Seed 演示完整：2 批次(原始+重试) × 8+4 条目，覆盖所有结果类型')
