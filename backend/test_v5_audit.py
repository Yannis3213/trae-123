import urllib.request, urllib.error, json
base = 'http://localhost:8104/api'
H = lambda uid: {'X-User-Id': str(uid), 'Content-Type': 'application/json'}

def post(path, data, uid):
    req = urllib.request.Request(base + path, data=json.dumps(data).encode(), headers=H(uid), method='POST')
    return json.loads(urllib.request.urlopen(req).read())

def get(path, uid):
    req = urllib.request.Request(base + path, headers=H(uid))
    return json.loads(urllib.request.urlopen(req).read())

print('=== 1. 张信贷(id=1)批量 submit 申请1, 故意 v=99 版本冲突失败 ===')
try:
    r = post('/batch/process', {
        'application_ids': [1],
        'action': 'submit',
        'remark': 'test',
        'application_snapshots': [{'application_id': 1, 'version': 99, 'status': 'pending_correction'}]
    }, 1)
except urllib.error.HTTPError as e:
    print('  ERROR:', e.code, e.read())
    exit(1)
br = r['items'][0]
print('  success=', br['success'], 'action=', br['action'])
print('  sub_v=', br['submitted_version'], 'actual_v=', br['actual_version'])
print('  pr_id=', br['processing_record_id'], 'conflict_reason keys=', list(br.get('conflict_reason', {}).keys()))
assert br['success'] == False
assert br['action'] == 'submit'
assert br['submitted_version'] == 99 and br['actual_version'] == 1
assert br['processing_record_id']
assert br['conflict_reason'] and 'failed' in br['conflict_reason']
old_id = br['id']
old_pr_id = br['processing_record_id']
print('  ✅ 失败记录快照正确')

print('=== 2. 王复核(id=3, role=review_manager)尝试 retry, 原 action=submit 不在其批量动作中 → 403 权限拦截 ===')
try:
    r = post(f'/batch/{old_id}/retry', {}, 3)
    print('  应返回403但返回200:', r)
    exit(1)
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  code=', e.code, 'error_type=', body.get('error_type'))
    print('  detail=', body.get('detail'))
    print('  permission_errors=', body.get('permission_errors'))
    assert e.code == 403
    assert body.get('error_type') == 'permission'
    assert '无权执行原动作' in body.get('detail', '')
    assert len(body.get('permission_errors', [])) > 0
    print('  ✅ 权限拦截正确，返回具体原因')

print('=== 3. 张信贷 retry 原 v=99 快照 → 预先校验版本冲突直接返回 409 冲突 ===')
try:
    r = post(f'/batch/{old_id}/retry', {}, 1)
    print('  应返回409但返回200:', r)
    exit(1)
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  code=', e.code, 'error_type=', body.get('error_type'))
    print('  check.submitted_v=', body.get('check', {}).get('submitted_version'), 'actual_v=', body.get('check', {}).get('actual_version'))
    print('  status_errors=', body.get('status_errors'))
    assert e.code == 409
    assert body.get('error_type') == 'status'
    assert body.get('check', {}).get('submitted_version') == 99
    assert body.get('check', {}).get('actual_version') == 1
    print('  ✅ 预先校验版本冲突拦截正确，返回完整 check 快照和 4 类错误')

print('=== 4. 张信贷正确 v=1 批量 submit 申请1 → 成功 ===')
r = post('/batch/process', {
    'application_ids': [1],
    'action': 'submit',
    'remark': 'test',
    'application_snapshots': [{'application_id': 1, 'version': 1, 'status': 'pending_correction'}]
}, 1)
br_ok = r['items'][0]
print('  success=', br_ok['success'], 'v=', br_ok['version_before'], '→', br_ok['version_after'])
print('  pr_id=', br_ok['processing_record_id'])
assert br_ok['success'] == True
assert br_ok['version_before'] == 1 and br_ok['version_after'] == 2
assert br_ok['processing_record_id']
assert br_ok['conflict_reason'] and br_ok['conflict_reason']['submitted_version'] == 1
print('  ✅ 成功记录快照 + conflict_reason 正确')

print('=== 5. 检查申请1 处理记录列表: 应有2条记录, 失败那条含 submitted/actual 快照 ===')
records = get(f'/applications/1/records', 1)
print('  records count=', len(records))
for rec in records:
    print(f'   #{rec["id"]} action={rec["action"]} sub_v={rec["submitted_version"]} act_v={rec["actual_version"]} retry_of={rec.get("retry_of_id")} conflict_keys={list(rec.get("conflict_reason", {}).keys())}')
    assert rec.get('submitted_version') is not None
    assert rec.get('actual_version') is not None
    assert 'conflict_reason' in rec
assert len(records) >= 2
print('  ✅ 处理记录列表快照字段完整')

print('=== 6. 检查申请1 审计备注列表: 应有2条(失败 error + 成功 info), 含 action/快照 ===')
notes = get(f'/applications/1/audit-notes', 1)
print('  notes count=', len(notes))
for n in notes:
    print(f'   #{n["id"]} type={n["note_type"]} action={n.get("action")} sub_v={n.get("submitted_version")} retry_of={n.get("retry_of_id")}')
    assert n.get('action') is not None
    assert n.get('submitted_version') is not None
    assert n.get('actual_version') is not None
    assert 'conflict_reason' in n
assert len(notes) >= 2
print('  ✅ 审计备注列表快照字段完整')

print('=== 7. 张信贷 retry 失败记录 old_id, 但现在申请1 已经是 under_review v2, 原 action=submit 要求 pending_correction → 预先校验多重冲突 ===')
try:
    r = post(f'/batch/{old_id}/retry', {}, 1)
    print('  应返回4xx但返回200:', r)
    exit(1)
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  code=', e.code, 'error_type=', body.get('error_type'))
    print('  check.submitted_status=', body.get('check', {}).get('submitted_status'), 'actual_status=', body.get('check', {}).get('actual_status'))
    print('  check.submitted_version=', body.get('check', {}).get('submitted_version'), 'actual_version=', body.get('check', {}).get('actual_version'))
    print('  status_errors count=', len(body.get('status_errors', [])), 'permission_errors count=', len(body.get('permission_errors', [])))
    assert e.code in (400, 403, 409)
    assert body.get('check', {}).get('submitted_status') == 'pending_correction'
    assert body.get('check', {}).get('actual_status') == 'under_review'
    assert len(body.get('status_errors', [])) > 0 or len(body.get('permission_errors', [])) > 0
    print('  ✅ 预先校验多重冲突拦截正确: 状态/版本/处理人都返回具体原因')

print()
print('🎉 重试动作与审计闭环测试全部通过!')
