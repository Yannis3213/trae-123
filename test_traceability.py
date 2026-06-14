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
print("材料报验单补正追溯闭环 - 验证测试")
print("=" * 70)

print("\n【1/7】登录测试")
result = api_call('POST', '/login', {'username': 'registrar'})
registrar_id = result['data']['user']['id']
print(f"  ✓ 登记员: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'supervisor'})
supervisor_id = result['data']['user']['id']
print(f"  ✓ 审核主管: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'reviewer'})
reviewer_id = result['data']['user']['id']
print(f"  ✓ 复核负责人: {result['data']['user']['name']}")

print("\n【2/7】测试：编辑版本冲突异常双写")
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

    result = api_call('PUT', f"/inspections/{test_insp['id']}",
                      {'version': 0, 'material_name': '测试'},
                      user_id=registrar_id)
    print(f"  编辑版本冲突: {result['message'][:50]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 编辑版本冲突异常原因和审计备注都已写入")

print("\n【3/7】测试：编辑越权异常双写")
test_insp = insp_map.get('MI-2026-0002')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} (待审核)")
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    before_exceptions = len(before_detail['data']['exceptions'])
    before_audits = len(before_detail['data']['audit_notes'])
    print(f"  测试前: 异常原因 {before_exceptions} 条, 审计备注 {before_audits} 条")

    result = api_call('PUT', f"/inspections/{test_insp['id']}",
                      {'version': 1, 'material_name': '越权测试'},
                      user_id=registrar_id)
    print(f"  编辑越权拦截: {result['message'][:40]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 编辑越权异常原因和审计备注都已写入")

print("\n【4/7】测试：附件上传越权异常双写")
test_insp = insp_map.get('MI-2026-0003')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} (待复核)")
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=reviewer_id)
    before_exceptions = len(before_detail['data']['exceptions'])
    before_audits = len(before_detail['data']['audit_notes'])
    print(f"  测试前: 异常原因 {before_exceptions} 条, 审计备注 {before_audits} 条")

    result = api_call('POST', f"/inspections/{test_insp['id']}/attachments",
                      {'file_name': '越权测试.pdf', 'file_type': 'application/pdf', 'file_size': 1000},
                      user_id=registrar_id)
    print(f"  附件越权上传拦截: {result['message'][:40]}")

    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=reviewer_id)
    after_exceptions = len(after_detail['data']['exceptions'])
    after_audits = len(after_detail['data']['audit_notes'])
    print(f"  测试后: 异常原因 {after_exceptions} 条, 审计备注 {after_audits} 条")

    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    status = '✓' if exception_added and audit_added else '✗'
    print(f"  {status} 附件越权异常原因和审计备注都已写入")

print("\n【5/7】测试：退回补正单详情 - 上一处理人追溯信息")
test_insp = insp_map.get('MI-2026-0005')
if test_insp:
    print(f"  测试报验单: {test_insp['inspection_no']} (退回补正)")
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    d = detail['data']
    
    last_opinion = d.get('last_opinion')
    last_audit = d.get('last_audit_note')
    last_atts = d.get('last_attachments', [])
    
    print(f"  状态: {d['inspection']['status']}")
    print(f"  版本: v{d['inspection']['version']}")
    print(f"  last_opinion: {'有' if last_opinion else '无'}")
    if last_opinion:
        print(f"    → {last_opinion[:40]}...")
    print(f"  last_audit_note: {'有' if last_audit else '无'}")
    if last_audit:
        print(f"    → {last_audit[:40]}...")
    print(f"  last_attachments: {len(last_atts)} 个")
    for att in last_atts:
        print(f"    → {att['file_name']} ({att.get('evidence_type', 'N/A')})")
    
    has_opinion = bool(last_opinion)
    has_audit = bool(last_audit)
    has_atts = len(last_atts) > 0
    all_ok = has_opinion and has_audit and has_atts
    status = '✓' if all_ok else '✗'
    print(f"  {status} 上一处理人追溯信息完整")

print("\n【6/7】测试：退回补正单 - 异常原因与附件数量验证")
test_insp = insp_map.get('MI-2026-0005')
if test_insp:
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    d = detail['data']
    
    exceptions = d['exceptions']
    unresolved = [e for e in exceptions if not e['resolved']]
    attachments = d['attachments']
    
    print(f"  异常原因总数: {len(exceptions)} 条")
    print(f"  未解决异常: {len(unresolved)} 条")
    if unresolved:
        print(f"    → {unresolved[0]['exception_type']}: {unresolved[0]['description'][:40]}")
    
    print(f"  附件总数: {len(attachments)} 个")
    for att in attachments:
        print(f"    → {att['file_name']} ({att.get('evidence_type', 'N/A')}) by {att['uploaded_by_name']})")
    
    has_exception = len(unresolved) > 0
    has_multiple_atts = len(attachments) >= 3
    status = '✓' if has_exception and has_multiple_atts else '✗'
    print(f"  {status} 补正追溯数据可复现")

print("\n【7/7】测试：批量结果带回报验单号、状态、版本、异常原因")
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
    all_ok = True
    for item in result['data']['results']:
        has_fields = item.get('inspection_no') and item.get('status') and item.get('version') is not None
        if not item['success']:
            has_exception = item.get('exception_reason') is not None
        else:
            has_exception = True
        ok = has_fields and has_exception
        if not ok:
            all_ok = False
        status = '✓' if ok else '✗'
        no = item.get('inspection_no') or item['id'][:8]
        print(f"    {status} {no}: 版本 v{item.get('version')}, 状态={item.get('status')}, 异常原因={'有' if item.get('exception_reason') else '无'}")
    status = '✓' if all_ok else '✗'
    print(f"  {status} 批量结果字段完整")

print("\n" + "=" * 70)
print("测试完成！补正追溯闭环验证")
print("=" * 70)
