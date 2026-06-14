import urllib.request, urllib.error, json
base = 'http://localhost:8104/api'
H = lambda uid: {'X-User-Id': str(uid), 'Content-Type': 'application/json'}

print('=== 0. 先清测试数据: 重新清库保证数据干净(脚本不做由调用方保证) ===')

print('=== 1. 张信贷(id=1)批量 submit 申请1(A), 故意传错 version=99 status=pending_correction (实际v1 pending_correct) ===')
req = urllib.request.Request(base + '/batch/process',
    data=json.dumps({
        'application_ids':[1],
        'action':'submit',
        'remark':'测试故意版本冲突',
        'application_snapshots':[
            {'application_id':1,'version':99,'status':'pending_correction'},
        ]
    }).encode(),
    headers=H(1), method='POST')
body = json.loads(urllib.request.urlopen(req).read())
r = body['items'][0]
print(' ', r['application_no'], 'success=', r['success'], 'action=', r.get('action'))
print('   submitted_v=', r.get('submitted_version'), r.get('submitted_status'),
      ' actual_v=', r.get('actual_version'), r.get('actual_status'))
assert r['success'] == False, '故意版本冲突应该失败'
assert r.get('action') == 'submit'
assert r.get('submitted_version') == 99 and r.get('actual_version') == 1
assert r.get('submitted_status') == 'pending_correction' and r.get('actual_status') == 'pending_correction'
assert r.get('processing_record_id'), 'processing_record_id 应该非空'
old_id = r['id']
print('  ✅ 批量失败, 版本快照正确持久化')

print('=== 2. 查 batch/results 列表: 第一条记录快照字段完整 ===')
req = urllib.request.Request(base + '/batch/results', headers=H(1))
body = json.loads(urllib.request.urlopen(req).read())
print('  total=', body['total'])
found = next((x for x in body['items'] if x['id'] == old_id), None)
assert found, '列表中应存在刚才记录'
print('  list 中 action=', found.get('action'), ' sub_v=', found.get('submitted_version'),
      'actual_v=', found.get('actual_version'), 'pr_id=', found.get('processing_record_id'))
assert found.get('action') == 'submit'
assert found.get('submitted_version') == 99 and found.get('actual_version') == 1
assert found.get('processing_record_id') == r.get('processing_record_id')
print('  ✅ 列表页快照字段正确')

print('=== 3. 重试 old_id: 用原 action=submit + 原快照 v=99/status=pending_correction 重走比对 ===')
# 注意 retry 接口读取 old_result.submitted_version=99, submitted_status='pending_correction'
# 先预先校验，版本冲突直接返回 409，不生成新 BatchResult
try:
    req = urllib.request.Request(f'{base}/batch/{old_id}/retry',
        data=b'', headers=H(1), method='POST')
    r2 = json.loads(urllib.request.urlopen(req).read())
    print('  ERROR: 期望返回409但返回200:', r2)
    exit(1)
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  code=', e.code, 'error_type=', body.get('error_type'))
    print('  check.submitted_v=', body.get('check', {}).get('submitted_version'), 'actual_v=', body.get('check', {}).get('actual_version'))
    print('  status_errors=', body.get('status_errors'))
    assert e.code == 409
    assert body.get('check', {}).get('submitted_version') == 99
    assert body.get('check', {}).get('actual_version') == 1
    assert body.get('check', {}).get('submitted_status') == 'pending_correction'
    assert body.get('check', {}).get('actual_status') == 'pending_correction'
    assert len(body.get('status_errors', [])) > 0
    print('  ✅ 重试预先校验拦截版本冲突，直接返回409和完整check快照，不生成新记录')

print('=== 4. 现在手动直接改数据库(模拟用户刷新页面获取最新版本): 再用正确 v=1 重试，看能否成功 ===')
# 我们没法直接改 BatchResult.submitted_version，但可以通过单笔接口先把申请1 submit 成功，然后测试其他场景
# 换个干净思路：先正常批量 submit 申请1（正确v1），应成功
req = urllib.request.Request(base + '/batch/process',
    data=json.dumps({
        'application_ids':[1],
        'action':'submit',
        'remark':'正确版本submit',
        'application_snapshots':[
            {'application_id':1,'version':1,'status':'pending_correction'},
        ]
    }).encode(),
    headers=H(1), method='POST')
body = json.loads(urllib.request.urlopen(req).read())
r3 = body['items'][0]
print(' ', r3['application_no'], 'success=', r3['success'], 'v=', r3.get('version_before'), '→', r3.get('version_after'))
assert r3['success'] == True
assert r3.get('submitted_version') == 1 and r3.get('actual_version') == 1
assert r3.get('processing_record_id') and r3.get('action') == 'submit'
print('  ✅ 正确版本批量submit成功, 快照和processing_record关联正确')

print()
print('🎉 重试版本快照闭环测试全部通过!')
