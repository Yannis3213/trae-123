import urllib.request, urllib.error, json
base = 'http://localhost:8104/api'
H = lambda uid: {'X-User-Id': str(uid), 'Content-Type': 'application/json'}

print('=== 0. 张信贷(id=1)先submit申请1(pending_correction v1→under_review v2) ===')
req = urllib.request.Request(base + '/applications/1/workflow',
    data=json.dumps({'action':'submit','version':1,'status':'pending_correction','remark':'张信贷提交审核'}).encode(),
    headers=H(1), method='POST')
r = json.loads(urllib.request.urlopen(req).read())
print('  status=', r['status'], 'v=', r['version'], 'current_handler=', r['current_handler_name'])
assert r['status'] == 'under_review' and r['version'] == 2
print('  ✅ submit正确')

print('=== 1. 李审核(id=2) review 申请1(under_review v2→under_review v3, handler转王复核) ===')
req = urllib.request.Request(base + '/applications/1/workflow',
    data=json.dumps({'action':'review','version':2,'status':'under_review','remark':'测试李审核通过'}).encode(),
    headers=H(2), method='POST')
r = json.loads(urllib.request.urlopen(req).read())
print('  status=', r['status'], 'v=', r['version'])
print('  current_handler=', r['current_handler_name'])
print('  deadline_approval=', r.get('deadline_approval'))
assert r['status'] == 'under_review' and r['version'] == 3 and r['current_handler_name'] == '王复核'
print('  ✅ review流转正确')

print('=== 2. 张信贷(id=1)尝试approve: 应失败(角色无权) ===')
try:
    req = urllib.request.Request(base + '/applications/1/workflow',
        data=json.dumps({'action':'approve','version':3,'status':'under_review'}).encode(),
        headers=H(1), method='POST')
    json.loads(urllib.request.urlopen(req).read())
    print('  ❌ 越权居然通过了')
    assert False
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  HTTP', e.code, 'detail=', body.get('detail'))
    assert e.code == 403
    print('  ✅ 越权被拦截')

print('=== 3. 李审核(id=2)尝试approve交叉: 应失败(角色无权或必须current_handler) ===')
try:
    req = urllib.request.Request(base + '/applications/1/workflow',
        data=json.dumps({'action':'approve','version':3,'status':'under_review'}).encode(),
        headers=H(2), method='POST')
    json.loads(urllib.request.urlopen(req).read())
    print('  ❌ 交叉approve居然通过了')
    assert False
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  HTTP', e.code, 'detail=', body.get('detail'))
    assert e.code == 403
    print('  ✅ approve强制current_handler/角色拦截生效')

print('=== 4. 王复核故意传错status: 应被拦截 ===')
try:
    req = urllib.request.Request(base + '/applications/1/workflow',
        data=json.dumps({'action':'approve','version':3,'status':'pending_correction'}).encode(),
        headers=H(3), method='POST')
    json.loads(urllib.request.urlopen(req).read())
    print('  ❌ 错误status居然通过了')
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  HTTP', e.code, 'actual_status=', body['check']['actual_status'], 'submitted=', body['check']['submitted_status'])
    assert body['check']['actual_status'] == 'under_review' and body['check']['submitted_status'] == 'pending_correction'
    print('  ✅ 页面状态不一致被拦截')

print('=== 5. 王复核故意传错版本v99: 应被拦截 ===')
try:
    req = urllib.request.Request(base + '/applications/1/workflow',
        data=json.dumps({'action':'approve','version':99,'status':'under_review'}).encode(),
        headers=H(3), method='POST')
    json.loads(urllib.request.urlopen(req).read())
    print('  ❌ 错误版本居然通过了')
except urllib.error.HTTPError as e:
    body = json.loads(e.read())
    print('  HTTP', e.code, 'actual_v=', body['check']['actual_version'], 'submitted_v=', body['check']['submitted_version'])
    assert body['check']['actual_version'] == 3 and body['check']['submitted_version'] == 99
    print('  ✅ 页面版本不一致被拦截')

print('=== 6. 王复核(id=3)正确approve办结 ===')
req = urllib.request.Request(base + '/applications/1/workflow',
    data=json.dumps({'action':'approve','version':3,'status':'under_review','remark':'王复核审批办结'}).encode(),
    headers=H(3), method='POST')
r = json.loads(urllib.request.urlopen(req).read())
print('  status=', r['status'], 'keys=', list(r.keys()))
assert r['status'] == 'completed' and r.get('completed_at')
print('  ✅ 办结正确')

print('=== 7. 李审核批量review 申请5, BatchResult.action持久化 ===')
req = urllib.request.Request(base + '/batch/process',
    data=json.dumps({
        'application_ids':[5],
        'action':'review',
        'remark':'批量测试review',
        'application_snapshots':[
            {'application_id':5,'version':1,'status':'under_review'},
        ]
    }).encode(),
    headers=H(2), method='POST')
body = json.loads(urllib.request.urlopen(req).read())
for it in body['items']:
    print(' ', it['application_no'], 'success=', it['success'], 'action=', it.get('action'), 'err=', it.get('error_detail'))
    assert it.get('action') == 'review', f"action应持久化为review, 实际为{it.get('action')}"
print('  ✅ BatchResult.action持久化正确')

print('=== 8. 批量预检故意传错申请5 v99 pending_correction ===')
req = urllib.request.Request(base + '/batch/precheck',
    data=json.dumps({
        'application_ids':[5],
        'action':'review',
        'application_snapshots':[{'application_id':5,'version':99,'status':'pending_correction'}]
    }).encode(),
    headers=H(2), method='POST')
body = json.loads(urllib.request.urlopen(req).read())
it = body['items'][0]
print('  actual=', it['actual_status'], it['actual_version'], ' submitted=', it['submitted_status'], it['submitted_version'])
print('  version=', it['version'], 'status=', it['status'])
assert it['actual_version'] != it['submitted_version'] and it['actual_status'] != it['submitted_status']
assert it['version'] == False and it['status'] == False
print('  ✅ 批量预检逐行比对版本/状态冲突正确')

print()
print('🎉 全部链路测试通过!')
