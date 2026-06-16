import urllib.request
import json

BASE = 'http://localhost:8010'

def http(method, url, token=None, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def login(u, p):
    r = http('POST', f'{BASE}/api/auth/login', data={'username': u, 'password': p})
    return r['token']

clerk_t = login('clerk01', 'clerk123')
officer_t = login('officer01', 'officer123')
print('✓ 登录成功')

# 1. 创建 → 审批科员办理池
r = http('POST', f'{BASE}/api/appointment-forms', clerk_t, {
    'ticket_number': 'A-VERIFY-001',
    'priority': 'high',
    'responsible_person': '测试',
    'window_number': 'W1',
    'deadline': '2026-12-31T18:00:00Z'
})
fid = r['id']
r2 = http('GET', f'{BASE}/api/appointment-forms/{fid}', clerk_t)
f = r2['form']
assert f['current_handler'] == '审批科员办理池'
assert f['current_handler_role'] == 'approval_officer'
print('✓ 创建后 → 审批科员办理池 (handler+role正确)')

# 2. 签收 → officer01 个人
http('PUT', f'{BASE}/api/appointment-forms/{fid}/status', officer_t, {
    'to_status': 'signed',
    'version': 1,
    'audit_remarks': '签收备注测试'
})
r3 = http('GET', f'{BASE}/api/appointment-forms/{fid}', officer_t)
f3 = r3['form']
assert f3['current_handler'] == 'officer01'
assert f3['processing_result'] == '已签收，待确认'
sign_trail = [t for t in r3['audit_trails'] if t['action'] == '签收'][0]
assert sign_trail['remarks'] == '签收备注测试'
print('✓ 签收后 → officer01 个人，审计轨迹记录业务备注')

# 3. 退回 → 创建窗口受理员
r = http('POST', f'{BASE}/api/appointment-forms', clerk_t, {
    'ticket_number': 'A-VERIFY-002',
    'priority': 'medium',
    'responsible_person': '测试退回',
    'window_number': 'W2',
    'deadline': '2026-12-31T18:00:00Z'
})
fid2 = r['id']
http('PUT', f'{BASE}/api/appointment-forms/{fid2}/status', officer_t, {
    'to_status': 'exception_return',
    'return_reason': '缺少身份证复印件',
    'version': 1
})
r4 = http('GET', f'{BASE}/api/appointment-forms/{fid2}', clerk_t)
f4 = r4['form']
assert f4['current_handler'] == 'clerk01'
assert f4['current_handler_role'] == 'window_clerk'
return_trail = [t for t in r4['audit_trails'] if t['action'] == '退回'][0]
assert return_trail['remarks'] == '缺少身份证复印件'
print('✓ 退回后 → 创建窗口受理员(clerk01)，审计轨迹记录退回原因')

# 4. 重新提交 → 审批科员办理池
http('PUT', f'{BASE}/api/appointment-forms/{fid2}/status', clerk_t, {
    'to_status': 'pending_sign',
    'version': 2,
    'missing_evidence_reason': '重新提交：超时截图已补',
    'audit_remarks': '已补充材料ABC'
})
r5 = http('GET', f'{BASE}/api/appointment-forms/{fid2}', clerk_t)
f5 = r5['form']
assert f5['current_handler'] == '审批科员办理池'
assert f5['current_handler_role'] == 'approval_officer'
assert f5['missing_evidence_reason'] == '重新提交：超时截图已补'
resubmit_trail = [t for t in r5['audit_trails'] if t['action'] == '重新提交'][0]
assert resubmit_trail['remarks'] == '已补充材料ABC'
print('✓ 重新提交 → 审批科员办理池，缺证据原因持久化，审计轨迹记录业务备注')

print()
print('=' * 50)
print('✓✓✓ 全部责任流转验证通过 ✓✓✓')
print('=' * 50)
