from app import create_app
app = create_app()

with app.test_client() as client:
    resp = client.post('/api/auth/login', json={'username':'csm01','password':'123456'})
    csm_token = resp.get_json()['data']['token']
    csm_headers = {'Authorization': f'Bearer {csm_token}'}

    def make_ticket(i=0):
        resp = client.post('/api/demand-tickets', json={
            'title': f'测试需求{i}',
            'customer_name': f'测试客户{i}',
            'customer_contact': f'联系人{i}',
            'demand_desc': f'测试描述{i}',
            'priority': '中',
            'due_date': '2026-07-15'
        }, headers=csm_headers)
        return resp.get_json()['data']['id']

    tid_a = make_ticket('A')
    tid_b = make_ticket('B')
    tid_c = make_ticket('C')
    print(f'新建测试单据: {tid_a}, {tid_b}, {tid_c}')

    for tid in [tid_a, tid_b, tid_c]:
        client.put(f'/api/demand-tickets/{tid}/submit-delivery',
            json={'delivery_id': 2}, headers=csm_headers)
    print('全部提交办理成功')

    resp = client.post('/api/auth/login', json={'username':'delivery01','password':'123456'})
    delivery_token = resp.get_json()['data']['token']
    headers = {'Authorization': f'Bearer {delivery_token}'}

    print()
    print('=== 测试1: 批量完成办理(无证据) ===')
    resp = client.post('/api/demand-tickets/batch',
        json={'action':'complete_delivery','ticket_ids':[tid_a],'extra':{'remark':'test'}},
        headers=headers)
    r = resp.get_json()
    print(f'  code={r["code"]}, msg="{r["message"]}"')
    assert r['code'] == 400 and '证据' in r['message']
    print('  ✓ 证据必填校验')

    print()
    print('=== 测试2: clean_evidence_urls ===')
    from routes.tickets import clean_evidence_urls
    cleaned = clean_evidence_urls(['', None, '/uploads/v.pdf', '/uploads/v.pdf', '/hack/x.exe'])
    assert cleaned == ['/uploads/v.pdf']
    print(f'  清洗后: {cleaned}')
    print('  ✓ 去空/去重/校验前缀')

    print()
    print('=== 测试3: 批量完成办理(带证据) ===')
    test_evidence = ['/uploads/e1.pdf', '/uploads/e2.docx']
    resp = client.post('/api/demand-tickets/batch', json={
        'action':'complete_delivery','ticket_ids':[tid_a, tid_b],
        'extra':{'remark':'批量办理','evidence_urls': test_evidence}
    }, headers=headers)
    r = resp.get_json()
    batch_id = r['data']['batch_id']
    print(f'  batch_id={batch_id}')
    print(f'  成功={r["data"]["success_count"]}, 失败={r["data"]["fail_count"]}')
    for row in r['data']['results']:
        print(f'  {row["ticket_no"]}: {row["status_before"]}→{row["status_after"]}, evidence={row["evidence"]}, fail={row["fail_reason"]}')
        assert row['success']
        assert row['evidence'] == test_evidence
        assert row['fail_reason'] is None
    print('  ✓ batch_results 字段完整')

    print()
    print('=== 测试4: batch_results SQLite 持久化 ===')
    resp = client.get(f'/api/batch-results/{batch_id}', headers=headers)
    r = resp.get_json()
    for row in r['data']['results']:
        print(f'  {row["ticket_no"]}: saved evidence={row["evidence"]}')
        assert row['evidence'] == test_evidence
    print('  ✓ batch_results 持久化正确')

    print()
    print('=== 测试5: ticket + timeline 持久化 ===')
    resp = client.get(f'/api/demand-tickets/{tid_a}', headers=headers)
    t = resp.get_json()['data']
    print(f'  {t["ticket_no"]} [{t["status"]}]')
    print(f'  主表 evidence_urls={t["evidence_urls"]}')
    latest = t['timeline'][0]
    print(f'  timeline: {latest["action"]} evidence={latest["evidence"]}')
    assert test_evidence[0] in t['evidence_urls']
    assert latest['evidence'] == test_evidence
    print('  ✓ demand_tickets + ticket_timeline 双写正确')

    print()
    print('=== 测试6: 单条 complete_delivery 复用 ===')
    resp = client.put(f'/api/demand-tickets/{tid_c}/complete-delivery',
        json={'remark':'no-evidence'}, headers=headers)
    r = resp.get_json()
    assert r['code'] == 400
    print(f'  单条无证据: code={r["code"]} ✓')
    test_ev2 = ['/uploads/single.pdf']
    resp = client.put(f'/api/demand-tickets/{tid_c}/complete-delivery',
        json={'evidence_urls': test_ev2}, headers=headers)
    r = resp.get_json()
    assert r['code'] == 200
    assert r['data']['timeline'][0]['evidence'] == test_ev2
    print(f'  单条带证据: code={r["code"]}, timeline evidence={r["data"]["timeline"][0]["evidence"]} ✓')
    print('  ✓ 单条与批量共用 apply_complete_delivery')

    print()
    print('=== 测试7: 非指定交付顾问权限 ===')
    tid_d = make_ticket('D')
    client.put(f'/api/demand-tickets/{tid_d}/submit-delivery',
        json={'delivery_id': 2}, headers=csm_headers)
    resp = client.post('/api/auth/login', json={'username':'delivery02','password':'123456'})
    token2 = resp.get_json()['data']['token']
    headers2 = {'Authorization': f'Bearer {token2}'}
    resp = client.put(f'/api/demand-tickets/{tid_d}/complete-delivery',
        json={'evidence_urls':['/uploads/h.pdf']}, headers=headers2)
    r = resp.get_json()
    assert r['code'] == 403
    print(f'  delivery02 办理 delivery01 单据: code={r["code"]}, msg="{r["message"]}"')
    print('  ✓ 非指定交付顾问被拒绝')

print()
print('=' * 60)
print('  ✓ 全部 7 项测试通过！证据链路完整闭环')
print('    前端: evidence.js 统一工具 → 三处文件选择提取 evidence_urls')
print('    后端: clean_evidence_urls + apply_complete_delivery 复用')
print('    SQLite: demand_tickets.evidence_urls')
print('            ticket_timeline.evidence')
print('            batch_results.results[].evidence')
print('    展示: 统一 EvidenceList 组件（BatchResult + AuditTrail 共用）')
print('=' * 60)
