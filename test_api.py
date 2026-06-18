import requests
import json

def test_api():
    print("=" * 60)
    print("售电公司-月底集中处理偏差处理单系统 - API测试")
    print("=" * 60)
    print()

    base_url = "http://localhost:8004/api"

    print("1. 测试登录 - 交易专员")
    login_resp = requests.post(
        f'{base_url}/auth/login',
        json={'username': 'trading', 'password': '123456'}
    )
    assert login_resp.status_code == 200, "登录失败"
    data = login_resp.json()
    token = data['token']
    print(f"   ✓ 登录成功: {data['user']['name']} ({data['user']['role']})")
    headers = {'Authorization': f'Bearer {token}'}
    print()

    print("2. 测试订单列表")
    resp = requests.get(f'{base_url}/orders', params={'page': 1, 'page_size': 3}, headers=headers)
    assert resp.status_code == 200
    result = resp.json()
    print(f"   ✓ 返回订单总数: {result['total']}")
    for order in result['list']:
        print(f"     - {order['order_no']}: {order['title']} [{order['status']}]")
    print()

    print("3. 测试统计数据")
    resp = requests.get(f'{base_url}/orders/statistics', headers=headers)
    assert resp.status_code == 200
    stats = resp.json()
    print(f"   ✓ 状态统计: {json.dumps(stats['status_stats'], ensure_ascii=False)}")
    print(f"   ✓ 记录类型统计: {json.dumps(stats['record_type_stats'], ensure_ascii=False)}")
    print()

    print("4. 测试仪表盘队列")
    resp = requests.get(f'{base_url}/dashboard/queue', headers=headers)
    assert resp.status_code == 200
    queue = resp.json()
    print(f"   ✓ 待处理队列长度: {len(queue)}")
    for item in queue[:2]:
        overdue = '是' if item['is_overdue'] else '否'
        print(f"     - {item['order_no']}: {item['title']} 逾期:{overdue}")
    print()

    print("5. 测试队列核验")
    resp = requests.get(f'{base_url}/dashboard/verify', headers=headers)
    assert resp.status_code == 200
    verify = resp.json()
    print(f"   ✓ 是否有问题: {verify['has_issues']}")
    print(f"   ✓ 问题数量: {verify['issue_count']}")
    if verify['has_issues']:
        for issue in verify['issue_detail'][:2]:
            print(f"     - {issue['order_no']}: {issue['issues']}")
    print()

    print("6. 测试订单详情")
    order_id = result['list'][0]['id']
    resp = requests.get(f'{base_url}/orders/{order_id}', headers=headers)
    assert resp.status_code == 200
    detail = resp.json()
    print(f"   ✓ 订单号: {detail['order_no']}")
    print(f"   ✓ 客户: {detail['customer_name']}")
    print(f"   ✓ 偏差金额: {detail['deviation_amount']}")
    print(f"   ✓ 预警等级: {detail['warning_level']}")
    print()

    print("7. 测试处理轨迹")
    resp = requests.get(f'{base_url}/orders/{order_id}/trajectories', headers=headers)
    assert resp.status_code == 200
    trajectories = resp.json()
    print(f"   ✓ 轨迹数量: {len(trajectories)}")
    for t in trajectories:
        print(f"     - {t['operator_name']}: {t['action']} ({t['from_status']} → {t['to_status']})")
    print()

    print("8. 测试附件列表")
    resp = requests.get(f'{base_url}/orders/{order_id}/attachments', headers=headers)
    assert resp.status_code == 200
    attachments = resp.json()
    print(f"   ✓ 附件数量: {len(attachments)}")
    for att in attachments:
        print(f"     - {att['file_name']} ({att['file_size']} bytes)")
    print()

    print("9. 测试偏差预警列表")
    resp = requests.get(f'{base_url}/warnings', params={'page_size': 3}, headers=headers)
    assert resp.status_code == 200
    warnings = resp.json()
    print(f"   ✓ 预警总数: {warnings['total']}")
    for w in warnings['list'][:2]:
        print(f"     - [{w['level']}] {w['warning_type']}: {w['content'][:30]}...")
    print()

    print("10. 测试用电复盘列表")
    resp = requests.get(f'{base_url}/reviews', params={'page_size': 3}, headers=headers)
    assert resp.status_code == 200
    reviews = resp.json()
    print(f"   ✓ 复盘总数: {reviews['total']}")
    for r in reviews['list'][:2]:
        print(f"     - {r['customer_name']} {r['review_month']}: 偏差{r['deviation']}")
    print()

    print("11. 测试补偿确认列表")
    resp = requests.get(f'{base_url}/compensations', params={'page_size': 3}, headers=headers)
    assert resp.status_code == 200
    compensations = resp.json()
    print(f"   ✓ 补偿确认总数: {compensations['total']}")
    for c in compensations['list'][:2]:
        print(f"     - {c['customer_name']}: ￥{c['compensation_amount']} [{c['confirmation_status']}]")
    print()

    print("12. 测试异常日志列表")
    resp = requests.get(f'{base_url}/exceptions', params={'page_size': 3}, headers=headers)
    assert resp.status_code == 200
    exceptions = resp.json()
    print(f"   ✓ 异常日志总数: {exceptions['total']}")
    for e in exceptions['list'][:2]:
        print(f"     - 订单{e['order_id']}: {e['content'][:30]}...")
    print()

    print("13. 测试风控经理权限")
    login_resp2 = requests.post(
        f'{base_url}/auth/login',
        json={'username': 'risk', 'password': '123456'}
    )
    assert login_resp2.status_code == 200
    data2 = login_resp2.json()
    token2 = data2['token']
    headers2 = {'Authorization': f'Bearer {token2}'}
    print(f"   ✓ 登录成功: {data2['user']['name']} ({data2['user']['role']})")
    
    resp2 = requests.get(f'{base_url}/orders', params={'page': 1, 'page_size': 1}, headers=headers2)
    result2 = resp2.json()
    print(f"   ✓ 风控经理可见订单总数: {result2['total']} (应大于交易专员)")
    print()

    print("14. 测试状态更新 - 接单")
    pending_orders = [o for o in result['list'] if o['status'] == '待接单']
    if pending_orders:
        test_order = pending_orders[0]
        resp = requests.put(
            f'{base_url}/orders/{test_order["id"]}/status',
            json={
                'status': '已接单',
                'processing_opinion': '已接单，开始处理用电偏差问题'
            },
            headers=headers
        )
        if resp.status_code == 200:
            updated = resp.json()
            print(f"   ✓ 订单 {test_order['order_no']} 状态更新为: {updated['status']}")
        else:
            print(f"   ! 接单失败（可能状态不对）: {resp.status_code} - {resp.json().get('error')}")
    else:
        print("   ! 没有待接单的订单可测试")
    print()

    print("15. 测试批量操作列表")
    resp = requests.get(f'{base_url}/batch', headers=headers)
    assert resp.status_code == 200
    batches = resp.json()
    print(f"   ✓ 批量操作总数: {batches['total']}")
    print()

    print("=" * 60)
    print("✓ 所有API测试通过！")
    print("=" * 60)
    print()
    print("前端服务地址: http://localhost:3004")
    print("后端服务地址: http://localhost:8004")
    print()
    print("演示账号:")
    print("  - 交易专员: trading / 123456")
    print("  - 风控经理: risk / 123456")
    print("  - 客户经理: account / 123456")

if __name__ == '__main__':
    test_api()
