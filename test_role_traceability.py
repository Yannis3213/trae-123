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
print("材料报验单角色队列与追溯详情闭环 - 验证测试")
print("=" * 70)

print("\n【1/8】登录测试")
result = api_call('POST', '/login', {'username': 'registrar'})
registrar_id = result['data']['user']['id']
print(f"  ✓ 登记员: {result['data']['user']['name']} (id: {registrar_id[:8]})")

result = api_call('POST', '/login', {'username': 'supervisor'})
supervisor_id = result['data']['user']['id']
print(f"  ✓ 审核主管: {result['data']['user']['name']} (id: {supervisor_id[:8]})")

result = api_call('POST', '/login', {'username': 'reviewer'})
reviewer_id = result['data']['user']['id']
print(f"  ✓ 复核负责人: {result['data']['user']['name']} (id: {reviewer_id[:8]})")

print("\n【2/8】测试：列表权限收敛 - 登记员只能看到自己的单")
print("  以登记员身份查询列表...")
result = api_call('GET', '/inspections?page=1&page_size=20', user_id=registrar_id)
registrar_items = result['data']['items']
print(f"  登记员可见: {len(registrar_items)} 条")
for item in registrar_items:
    created_ok = item['created_by'] == registrar_id
    handler_ok = item.get('current_handler_id') == registrar_id
    role_ok = created_ok or handler_ok
    status_ok = item['status'] in ['draft', 'returned_for_correction']
    print(f"    {item['inspection_no']}: status={item['status']}, created_by_me={created_ok}, handler_me={handler_ok}, visible={role_ok}")

all_ok = all(
    (item['created_by'] == registrar_id or item.get('current_handler_id') == registrar_id)
    for item in registrar_items
)
status = '✓' if all_ok else '✗'
print(f"  {status} 登记员列表权限收敛正确")

print("\n【3/8】测试：列表权限收敛 - 主管只能看到待审核和退回补正的单")
print("  以主管身份查询列表...")
result = api_call('GET', '/inspections?page=1&page_size=20', user_id=supervisor_id)
supervisor_items = result['data']['items']
print(f"  主管可见: {len(supervisor_items)} 条")
for item in supervisor_items:
    status_ok = item['status'] in ['pending_supervisor', 'returned_for_correction']
    handler_ok = item.get('current_handler_id') == supervisor_id
    visible_ok = status_ok or handler_ok
    print(f"    {item['inspection_no']}: status={item['status']}, handler_me={handler_ok}, visible={visible_ok}")

all_ok = all(
    item['status'] in ['pending_supervisor', 'returned_for_correction'] 
    or item.get('current_handler_id') == supervisor_id
    for item in supervisor_items
)
status = '✓' if all_ok else '✗'
print(f"  {status} 主管列表权限收敛正确")

print("\n【4/8】测试：列表权限收敛 - 复核负责人只能看到待复核和已归档的单")
print("  以复核负责人身份查询列表...")
result = api_call('GET', '/inspections?page=1&page_size=20', user_id=reviewer_id)
reviewer_items = result['data']['items']
print(f"  复核负责人可见: {len(reviewer_items)} 条")
for item in reviewer_items:
    status_ok = item['status'] in ['pending_review', 'archived']
    handler_ok = item.get('current_handler_id') == reviewer_id
    visible_ok = status_ok or handler_ok
    print(f"    {item['inspection_no']}: status={item['status']}, handler_me={handler_ok}, visible={visible_ok}")

all_ok = all(
    item['status'] in ['pending_review', 'archived'] 
    or item.get('current_handler_id') == reviewer_id
    for item in reviewer_items
)
status = '✓' if all_ok else '✗'
print(f"  {status} 复核负责人列表权限收敛正确")

print("\n【5/8】测试：详情接口 - 上一处理人最新审计备注（5选1）")
test_insp = next((i for i in registrar_items if i['inspection_no'] == 'MI-2026-0005'), None)
if test_insp:
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    d = detail['data']
    
    audit_notes = d['audit_notes']
    supervisor_notes = [n for n in audit_notes if n['operator_id'] == supervisor_id]
    
    print(f"  测试报验单: {test_insp['inspection_no']}")
    print(f"  主管审计备注总数: {len(supervisor_notes)} 条")
    for i, note in enumerate(supervisor_notes):
        is_latest = note['content'] == d.get('last_audit_note')
        mark = "← last_audit_note" if is_latest else ""
        print(f"    [{i+1}] {note['created_at'][:19]} {note['note_type']}: {note['content'][:30]} {mark}")
    
    last_note = d.get('last_audit_note')
    expected_latest = supervisor_notes[-1]['content'] if supervisor_notes else None
    correct = last_note == expected_latest
    status = '✓' if correct else '✗'
    print(f"  {status} last_audit_note 正确选择最新备注")
    if correct and last_note:
        print(f"    最新备注内容: {last_note}")

print("\n【6/8】测试：详情接口 - 上一处理人补正附件列表")
if test_insp:
    d = detail['data']
    last_atts = d.get('last_attachments', [])
    all_atts = d['attachments']
    supervisor_atts = [a for a in all_atts if a['uploaded_by'] == supervisor_id]
    
    print(f"  主管上传附件总数: {len(supervisor_atts)} 个")
    print(f"  last_attachments 数量: {len(last_atts)} 个")
    
    for att in last_atts:
        print(f"    ✓ {att['file_name']} ({att.get('evidence_type', 'N/A')}) by {att['uploaded_by_name']}")
    
    ids_match = set(a['id'] for a in last_atts) == set(a['id'] for a in supervisor_atts)
    count_match = len(last_atts) == len(supervisor_atts)
    status = '✓' if ids_match and count_match else '✗'
    print(f"  {status} last_attachments 正确包含上一处理人所有附件")

print("\n【7/8】测试：详情接口 - 上一处理人处理意见")
if test_insp:
    d = detail['data']
    records = d['processing_records']
    opinions = [r for r in records if r.get('opinion')]
    
    print(f"  有意见的处理记录: {len(opinions)} 条")
    for i, r in enumerate(opinions):
        is_last = r['opinion'] == d.get('last_opinion')
        mark = "← last_opinion" if is_last else ""
        print(f"    [{i+1}] {r['handler_name']} ({r['handler_role']}): {r['opinion'][:30]} {mark}")
    
    last_opinion = d.get('last_opinion')
    expected = opinions[-1]['opinion'] if opinions else None
    correct = last_opinion == expected
    status = '✓' if correct else '✗'
    print(f"  {status} last_opinion 正确选择最新处理意见")

print("\n【8/8】测试：权限拦截审计 - 越权操作被拦截且记录审计")
print("  以登记员身份审核 MI-2026-0002（待审核，属于主管）...")
test_insp = next((i for i in supervisor_items if i['inspection_no'] == 'MI-2026-0002'), None)
if test_insp:
    before_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    before_audits = len(before_detail['data']['audit_notes'])
    before_exceptions = len(before_detail['data']['exceptions'])
    
    result = api_call('POST', f"/inspections/{test_insp['id']}/supervisor-review",
                     {'version': test_insp['version'], 'approved': True, 'opinion': '越权测试'},
                     user_id=registrar_id)
    
    after_detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=supervisor_id)
    after_audits = len(after_detail['data']['audit_notes'])
    after_exceptions = len(after_detail['data']['exceptions'])
    
    print(f"  越权审核结果: {result.get('message', result.get('success'))}")
    print(f"  测试前: 异常 {before_exceptions} 条, 审计 {before_audits} 条")
    print(f"  测试后: 异常 {after_exceptions} 条, 审计 {after_audits} 条")
    
    forbidden = '权限不足' in result.get('message', '')
    exception_added = after_exceptions > before_exceptions
    audit_added = after_audits > before_audits
    all_ok = forbidden and exception_added and audit_added
    status = '✓' if all_ok else '✗'
    print(f"  {status} 越权操作被拦截且异常/审计双写记录")
    if exception_added and audit_added:
        after_ex = after_detail['data']['exceptions'][-1]
        print(f"    异常记录: {after_ex['exception_type']} - {after_ex['description'][:30]}")

print("\n" + "=" * 70)
print("测试完成！角色队列与追溯详情闭环验证")
print("=" * 70)
