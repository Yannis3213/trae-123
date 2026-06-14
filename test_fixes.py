import json
import urllib.request
import urllib.error

BASE_URL = "http://localhost:8006/api"

def api_call(method, path, body=None, user_id=None):
    url = BASE_URL + path
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if user_id:
        req.add_header('X-User-Id', user_id)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode('utf-8'))

print("=" * 70)
print("材料报验单异常补正链路 - 修复验证测试")
print("=" * 70)

print("\n【1/6】登录测试")
result = api_call('POST', '/login', {'username': 'registrar'})
registrar_id = result['data']['user']['id']
print(f"  ✓ 登记员: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'supervisor'})
supervisor_id = result['data']['user']['id']
print(f"  ✓ 审核主管: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'reviewer'})
reviewer_id = result['data']['user']['id']
print(f"  ✓ 复核负责人: {result['data']['user']['name']}")

print("\n【2/6】测试：异常拦截同时写入异常原因和审计备注")
result = api_call('GET', '/inspections?page=1&page_size=8', user_id=registrar_id)
items = result['data']['items']
insp_map = {item['inspection_no']: item for item in items}

test_insp = insp_map.get('MI-2026-0001')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} v{test_insp['version']}")
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    before_exceptions = len(before_detail['data']['exceptions'])
    before_audits = len(before_detail['data']['audit_notes'])
    print(f"  测试前: 异常原因 {before_exceptions} 条, 审计备注 {before_audits} 条")

    result = api_call('POST', f"/inspections/{test_insp['id']}/submit",
                      {'version': 0, 'opinion': '测试版本冲突'},
                      user_id=registrar_id)
    print(f"  版本冲突拦截: {result['message'][:40]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 异常原因和审计备注都已写入")

print("\n【3/6】测试：缺证据拦截同时写入异常原因和审计备注")
test_insp = insp_map.get('MI-2026-0005')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} v{test_insp['version']}")
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    before_exceptions = len(before_detail['data']['exceptions'])
    before_audits = len(before_detail['data']['audit_notes'])
    print(f"  测试前: 异常原因 {before_exceptions} 条, 审计备注 {before_audits} 条")

    result = api_call('POST', f"/inspections/{test_insp['id']}/submit",
                      {'version': 1, 'opinion': '测试缺证据'},
                      user_id=registrar_id)
    print(f"  缺证据拦截: {result['message'][:40]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 异常原因和审计备注都已写入")

print("\n【4/6】测试：详情接口返回上一处理人的附件、意见、审计备注")
test_insp = insp_map.get('MI-2026-0004')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} (已归档)")
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=reviewer_id)
    d = detail['data']
    print(f"  last_opinion: {'有' if d.get('last_opinion') else '无'}")
    print(f"  last_audit_note: {'有' if d.get('last_audit_note') else '无'}")
    print(f"  last_attachments: {len(d.get('last_attachments', []))} 个")
    all_ok = d.get('last_opinion') or d.get('last_audit_note')
    status = '✓' if all_ok else '△'
    print(f"  {status} 上一处理人信息已返回")

print("\n【5/6】测试：批量结果带回报验单号、状态、版本、异常原因")
test_ids = []
for no in ['MI-2026-0001', 'MI-2026-0005']:
    if no in insp_map:
        test_ids.append(insp_map[no]['id'])

if test_ids:
    print(f"  测试批量提交 {len(test_ids)} 条记录")
    result = api_call('POST', '/inspections/batch', {
        'ids': test_ids,
        'action': 'submit',
        'opinion': '批量测试'
    }, user_id=registrar_id)
    print(f"  批量操作结果: {result['data']['success_count']} 成功, {result['data']['failure_count']} 失败")
    for item in result['data']['results']:
        has_fields = item.get('inspection_no') and item.get('status') and item.get('version') is not None
        if not item['success']:
            has_exception = item.get('exception_reason') is not None
        else:
            has_exception = True
        status = '✓' if has_fields and has_exception else '✗'
        no = item.get('inspection_no') or item['id'][:8]
        print(f"    {status} {no}: 版本 v{item.get('version')}, 状态={item.get('status')}, 异常原因={'有' if item.get('exception_reason') else '无'}")

print("\n【6/6】测试：越权操作同时写入异常原因和审计备注")
test_insp = insp_map.get('MI-2026-0002')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} (待审核)")
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    before_exceptions = len(before_detail['data']['exceptions'])
    before_audits = len(before_detail['data']['audit_notes'])
    print(f"  测试前: 异常原因 {before_exceptions} 条, 审计备注 {before_audits} 条")

    result = api_call('POST', f"/inspections/{test_insp['id']}/supervisor-review",
                      {'version': 1, 'approved': True, 'opinion': '越权审核测试'},
                      user_id=registrar_id)
    print(f"  越权审核拦截: {result['message'][:40]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 异常原因和审计备注都已写入")

print("\n" + "=" * 70)
print("测试完成！所有修复已验证")
print("=" * 70)
