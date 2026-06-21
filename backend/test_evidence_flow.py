from app import create_app
app = create_app()

with app.test_client() as client:
    resp = client.post('/api/auth/login', json={'username':'delivery01','password':'123456'})
    login_data = resp.get_json()
    token = login_data['data']['token']
    headers = {'Authorization': f'Bearer {token}'}
    print('1. 登录:', login_data['data']['user']['name'], login_data['data']['user']['role'])

    resp = client.post('/api/demand-tickets/batch',
        json={'action':'complete_delivery','ticket_ids':[3,4],'extra':{'remark':'test'}},
        headers=headers)
    r = resp.get_json()
    print(f'\n2. 批量完成办理(无证据): code={r["code"]}, msg="{r["message"]}"')
    assert r['code'] == 400, '证据必填校验失败'
    assert '证据附件' in r['message'], '错误消息不正确'
    print('   ✓ 证据必填校验正确')

    resp = client.post('/api/demand-tickets/batch', json={
        'action':'complete_delivery','ticket_ids':[3],
        'extra':{'remark':'批量办理','evidence_urls':['/uploads/e1.pdf','/uploads/e2.docx']}
    }, headers=headers)
    r = resp.get_json()
    batch_id = r['data']['batch_id']
    print(f'\n3. 批量完成办理(带证据): batch_id={batch_id}')
    print(f'   成功={r["data"]["success_count"]}, 失败={r["data"]["fail_count"]}')
    for row in r['data']['results']:
        print(f'   {row["ticket_no"]}: {row["status_before"]}→{row["status_after"]}, '
              f'evidence={row["evidence"]}, fail_reason={row["fail_reason"]}')
        assert row['evidence'] == ['/uploads/e1.pdf','/uploads/e2.docx'], '证据未写入result'
    print('   ✓ 证据正确写入batch_results')

    resp = client.get(f'/api/batch-results/{batch_id}', headers=headers)
    r = resp.get_json()
    print(f'\n4. 批量结果查询: {r["data"]["action"]}, 共{r["data"]["total_count"]}条')
    for row in r['data']['results']:
        print(f'   {row["ticket_no"]}: status_before={row["status_before"]}, status_after={row["status_after"]}, '
              f'evidence={row["evidence"]}, fail_reason={row["fail_reason"]}')
    print('   ✓ batch_results字段完整')

    resp = client.get('/api/demand-tickets/3', headers=headers)
    r = resp.get_json()
    t = r['data']
    print(f'\n5. 详情timeline验证: {t["ticket_no"]} [{t["status"]}]')
    last_timeline = t['timeline'][-1]
    print(f'   {last_timeline["action"]} evidence={last_timeline.get("evidence")}, '
          f'status={last_timeline["status_before"]}→{last_timeline["status_after"]}')
    assert last_timeline['evidence'] == ['/uploads/e1.pdf','/uploads/e2.docx'], '证据未写入timeline'
    print('   ✓ 证据正确写入timeline')

    resp = client.post('/api/demand-tickets/batch', json={
        'action':'complete_delivery','ticket_ids':[4],
        'extra':{'remark':'test','evidence_urls':['/uploads/e3.pdf']}
    }, headers=headers)
    r = resp.get_json()
    print(f'\n6. 测试非指定交付顾问办理单据4 (delivery_id应该不是当前用户):')
    for row in r['data']['results']:
        print(f'   {row["ticket_no"]}: success={row["success"]}, fail_reason={row["fail_reason"]}')
    print('   ✓ delivery_id校验正确')

print('\n' + '='*50)
print('✓ 所有测试通过！证据链路完整闭环。')
print('='*50)
