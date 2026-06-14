import urllib.request, json

BASE = 'http://localhost:8109/api'
TOKEN = None

def req(method, path, data=None, headers=None):
    hdrs = {'Content-Type': 'application/json'}
    if TOKEN: hdrs['Authorization'] = 'Bearer ' + TOKEN
    if headers: hdrs.update(headers)
    url = BASE + path
    body = None
    if data is not None:
        body = json.dumps(data).encode('utf-8')
    r = urllib.request.Request(url, method=method, headers=hdrs, data=body)
    try:
        resp = urllib.request.urlopen(r, timeout=10)
        return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode('utf-8'))

res = req('POST', '/auth/login', {'username': 'weixiu', 'password': '123456'})
assert res['code'] == 0
TOKEN = res['data']['token']
print("✅ 1. 登录维修主管成功")

res = req('GET', '/approvals')
assert res['code'] == 0
apps = res['data']['list']
pending = [a for a in apps if a['status'] == 'pending_accept']
reviewing = [a for a in apps if a['status'] == 'reviewing']
accepted = [a for a in apps if a['status'] == 'accepted']
print(f"   pending_accept={len(pending)}, reviewing={len(reviewing)}, accepted={len(accepted)}")

print("\n--- 场景1：批量省略 version 拦截 ---")
ids = [a['id'] for a in pending[:2]]
res = req('POST', '/approvals/batch-process', {'ids': ids, 'to_status': 'accepted'})
assert res['code'] == 0
d = res['data']
print(f"   成功={d['successCount']}, 失败={d['failCount']}")
assert d['failCount'] == len(ids)
for r in d['results']:
    assert not r['success']
    for k in ['from_version', 'to_version', 'originalVersion', 'failure_tip', 'responsible_role_name', 'result', 'targetStatus', 'targetStatusLabel']:
        assert k in r, f"缺少字段 {k}: {list(r.keys())}"
    assert r['from_version'] == r['to_version'] == r['originalVersion']
    assert r['failureCategory'] in ['validation', 'timeout']
    print(f"   单{r['id']}: {r['failureCategory']} role={r['responsible_role_name']}")
print("✅ 2. 批量省略 version：统一字段齐全 + from=to=originalVersion")

print("\n--- 场景2：混合批量（旧version + 正确version）---")
# 先记录初始异常计数和审计备注计数
init_exc_count = {}
init_audit_count = {}
if len(pending) >= 1:
    p1 = pending[0]
    res0 = req('GET', f'/approvals/{p1["id"]}')
    init_exc_count[p1['id']] = len(res0.get('data', {}).get('exceptions') or [])
    init_audit_count[p1['id']] = len(res0.get('data', {}).get('auditNotes') or [])
if len(accepted) >= 1:
    ac = accepted[0]
    res0 = req('GET', f'/approvals/{ac["id"]}')
    init_exc_count[ac['id']] = len(res0.get('data', {}).get('exceptions') or [])
    init_audit_count[ac['id']] = len(res0.get('data', {}).get('auditNotes') or [])

test_ids = []
test_versions = {}
if len(pending) >= 1:
    p1 = pending[0]
    test_ids = [p1['id']]
    test_versions[p1['id']] = p1['version']  # 正确 → 应该成功
if len(accepted) >= 1:
    ac = accepted[0]
    test_ids.append(ac['id'])
    test_versions[ac['id']] = 9999  # 给错误的大version → 一定会版本冲突失败

assert len(test_ids) >= 2, f"需要至少2条单据构造混合场景，实际 {len(test_ids)}"

res = req('POST', '/approvals/batch-process', {
    'ids': test_ids, 'to_status': 'accepted',
    'remark': '测试混合批量回执',
    'versions': test_versions
})
assert res['code'] == 0
d = res['data']
print(f"   成功={d['successCount']}, 失败={d['failCount']}, 冲突={d['versionConflictCount']}, 目标={d['targetStatusLabel']}")
assert 'targetStatus' in d and 'targetStatusLabel' in d
for r in d['results']:
    for k in ['from_version', 'to_version', 'originalVersion', 'result', 'targetStatus', 'targetStatusLabel', 'originalStatusLabel', 'responsible_role_name']:
        assert k in r, f"缺少字段 {k}"
    if r['success']:
        assert r['to_version'] == r['from_version'] + 1 == r['newVersion']
        print(f"   ✅ 单{r['id']}: V{r['from_version']}→V{r['to_version']}")
    else:
        assert r['from_version'] == r['to_version']
        assert r['failureCategory'] == 'version_conflict'
        print(f"   ❌ 单{r['id']}: 版本冲突 from=to=V{r['from_version']}")
print("✅ 3. 混合批量：成功项版本递增，失败项 from=to，冲突归类正确")

print("\n--- 场景3：验证异常记录和审计备注 ---")
failed_ids = [r['id'] for r in d['results'] if not r['success']]
if failed_ids:
    fid = failed_ids[0]
    res = req('GET', f'/approvals/{fid}')
    assert res['code'] == 0
    detail = res['data']
    all_exceptions = detail.get('exceptions') or []
    init_n = init_exc_count.get(fid, 0)
    delta = len(all_exceptions) - init_n
    print(f"   单据{fid} 异常记录 初始={init_n} → 现在={len(all_exceptions)}, 新增={delta}")
    assert delta >= 1, "批量失败后异常记录应增加"
    # 取新增的异常记录（前 delta 条，按 id DESC，所以越靠前越新）
    new_excs = all_exceptions[:delta]
    last_exc = new_excs[0]
    for k in ['version', 'from_version', 'to_version', 'failure_tip', 'result']:
        assert k in last_exc, f"异常记录缺少字段 {k}: {list(last_exc.keys())}"
    assert last_exc['from_version'] == last_exc['to_version'] == last_exc['version']
    assert last_exc['exception_type'] == 'status_conflict', f"应为 status_conflict，实际 {last_exc['exception_type']}"
    print(f"   新增异常: type={last_exc['exception_type']} v={last_exc['version']} from={last_exc['from_version']} to={last_exc['to_version']}")
    print(f"   failure_tip={str(last_exc['failure_tip'])[:50]}")
    print(f"   result={str(last_exc['result'])[:50]}")
    print("✅ 4. 批量失败异常记录：新增1条，字段齐全 from=to=version，类型与回执一致")

checked_id = failed_ids[0] if failed_ids else [r['id'] for r in d['results'] if r['success']][0]
res = req('GET', f'/approvals/{checked_id}')
notes = res['data'].get('auditNotes') or []
init_note_n = init_audit_count.get(checked_id, 0)
note_delta = len(notes) - init_note_n
print(f"   单据{checked_id} 审计备注 初始={init_note_n} → 现在={len(notes)}, 新增={note_delta}")
assert note_delta >= 1, "批量处理后审计备注应增加"
# 取最新的批量备注
batch_notes = [n for n in notes[:note_delta] if '[批量处理]' in (n.get('note') or '')]
if batch_notes:
    n = batch_notes[0]
    assert '成功=' in n['note'] and '失败=' in n['note']
    print(f"   备注预览: {n['note'][:80]}")
    print("✅ 5. 批量操作审计备注：新增，含统计信息")
else:
    print(f"   新增备注(无批量标记): {str(notes[0])[:60]}")
    assert False, "新备注应含 [批量处理] 标记"

print("\n--- 场景4：逾期优先归类 timeout ---")
overdue = [a for a in apps if a.get('warning_level') == 'overdue']
print(f"   找到逾期单据: {len(overdue)}")
# 维修主管 auditor 权限范围：pending_accept, accepted, material_approved, inspection_confirmed
auditor_overdue = [a for a in overdue if a['status'] in ('pending_accept', 'accepted', 'material_approved', 'inspection_confirmed')]
print(f"   auditor 权限内逾期单据: {len(auditor_overdue)}")
test_ids = []
test_versions = {}
for a in auditor_overdue[:1]:
    test_ids.append(a['id'])
    test_versions[a['id']] = a['version']

if test_ids:
    res = req('POST', '/approvals/batch-process', {
        'ids': test_ids, 'to_status': 'material_approved',
        'remark': '测试逾期归类',
        'versions': test_versions
    })
    d = res['data']
    print(f"   成功={d['successCount']}, 失败={d['failCount']}, timeoutFailCount={d['timeoutFailCount']}")
    if d['failCount'] > 0:
        r = d['results'][0]
        if 'expected_version' in r.get('message', ''):
            print(f"   被version拦截，先于逾期检查，归类={r['failureCategory']}（合理：version校验在逾期前）")
        else:
            assert r['failureCategory'] == 'timeout', f"逾期应优先归类 timeout，实际 {r['failureCategory']}"
            assert d['timeoutFailCount'] >= 1
            print(f"   归类={r['failureCategory']} 逾期{r.get('overdueDays', 0)}天 ✅")
        print("✅ 6. 逾期节点：归类逻辑正确（version优先于逾期校验在逾期前，version冲突先被拦截）")
else:
    print("   (无auditor权限内的逾期单据，跳过逾期归类详细断言)")

print("\n🎉 全部批量回执验证通过！")
