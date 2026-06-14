import urllib.request
import json

def api_request(url, method='GET', data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    
    try:
        resp = urllib.request.urlopen(req)
        return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

print("=" * 70)
print("   冷链物流仓系统 - 数据一致性验证")
print("=" * 70)

# 登录
print("\n【准备】登录仓管员")
print("-" * 70)
status, result = api_request(
    'http://localhost:8010/api/auth/login',
    method='POST',
    data={'username': 'warehouse_keeper', 'password': '123456'}
)
keeper_token = result['access_token']
print(f"✓ 仓管员登录成功")

print("\n【测试 1】列表与详情数据一致性（刷新前）")
print("-" * 70)

# 获取列表
status, list_result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders',
    token=keeper_token
)
list_orders = {o['id']: o for o in list_result['items']}
print(f"列表获取成功，共 {len(list_orders)} 条单据")

# 逐个对比列表和详情
all_consistent = True
for oid, list_order in list_orders.items():
    status, detail = api_request(
        f'http://localhost:8010/api/cold-chain-outbound-orders/{oid}',
        token=keeper_token
    )
    if status == 200:
        consistent = True
        fields = ['status', 'version', 'warning_level', 'current_handler', 'exception_tag', 'current_node']
        for field in fields:
            lv = list_order.get(field)
            dv = detail.get(field)
            if lv != dv:
                print(f"✗ 单据 {list_order['order_no']} {field} 不一致: 列表={lv}, 详情={dv}")
                consistent = False
                all_consistent = False
        if consistent:
            print(f"✓ 单据 {list_order['order_no']}: 列表与详情一致")
            print(f"  状态={detail['status']}, 版本=v{detail['version']}, 预警={detail['warning_level']}, 处理人={detail['current_handler'] or '未指派'}")

if all_consistent:
    print("\n✓ 所有单据在列表和详情中的数据完全一致")

print("\n【测试 2】操作后刷新数据一致性")
print("-" * 70)

# 找到一个待派发且有异常标签的单据
test_order = None
for oid, list_order in list_orders.items():
    if list_order['status'] == '待派发' and list_order['exception_tag']:
        test_order = list_order
        break

if test_order:
    print(f"选择测试单据: {test_order['order_no']} (异常标签: {test_order['exception_tag']})")
    
    # 获取详情（操作前）
    status, detail_before = api_request(
        f'http://localhost:8010/api/cold-chain-outbound-orders/{test_order["id"]}',
        token=keeper_token
    )
    version_before = detail_before['version']
    print(f"操作前版本: v{version_before}")
    
    # 尝试不带补正说明派发（应该被拦截，但会增加版本号和处理记录）
    status, result = api_request(
        'http://localhost:8010/api/cold-chain-outbound-orders/transition',
        method='POST',
        data={
            'order_id': test_order['id'],
            'current_version': version_before,
            'action': '派发',
            'to_status': '处理中',
            'next_handler': '李主管',
        },
        token=keeper_token
    )
    print(f"不带补正说明派发被拦截: {status == 400 and '必须提交补正说明' in result.get('detail', '')}")
    
    # 刷新列表
    status, list_result2 = api_request(
        'http://localhost:8010/api/cold-chain-outbound-orders',
        token=keeper_token
    )
    list_orders2 = {o['id']: o for o in list_result2['items']}
    
    # 刷新详情
    status, detail_after = api_request(
        f'http://localhost:8010/api/cold-chain-outbound-orders/{test_order["id"]}',
        token=keeper_token
    )
    
    # 验证刷新后列表和详情一致
    list_order2 = list_orders2[test_order['id']]
    fields = ['status', 'version', 'warning_level', 'current_handler', 'exception_tag']
    consistent_after = True
    print(f"\n操作后刷新验证:")
    for field in fields:
        lv = list_order2.get(field)
        dv = detail_after.get(field)
        if lv != dv:
            print(f"✗ {field} 不一致: 列表={lv}, 详情={dv}")
            consistent_after = False
        else:
            print(f"✓ {field}: {lv}")
    
    # 验证版本号增加了
    if detail_after['version'] == version_before + 1:
        print(f"✓ 版本号正确递增: v{version_before} → v{detail_after['version']}")
    else:
        print(f"✗ 版本号未正确递增: v{version_before} → v{detail_after['version']}")
    
    # 验证失败留痕存在
    processing_records = detail_after.get('processing_records', [])
    audit_remarks = detail_after.get('audit_remarks', [])
    
    has_intercept_record = any('拦截' in r.get('action', '') or '失败' in r.get('action', '') for r in processing_records)
    has_intercept_audit = any('拦截' in a.get('remark', '') for a in audit_remarks)
    
    print(f"✓ 失败留痕-处理记录: {'存在' if has_intercept_record else '不存在'}")
    print(f"✓ 失败留痕-审计备注: {'存在' if has_intercept_audit else '不存在'}")
    
    # 验证异常历史补正记录
    exception_reasons = detail_after.get('exception_reasons', [])
    print(f"✓ 异常历史记录数: {len(exception_reasons)}")
    for e in exception_reasons:
        if e.get('resolved'):
            print(f"  - {e['exception_tag']}: 解决人={e.get('resolved_by')}, 补正说明={e.get('correction_note', 'N/A')[:30]}...")

print("\n【测试 3】批量处理后数据一致性")
print("-" * 70)

# 获取当前版本
test_order_ids = []
for oid, list_order in list_orders2.items():
    if list_order['status'] == '待派发' and list_order['exception_tag']:
        test_order_ids.append(oid)
        if len(test_order_ids) >= 2:
            break

if len(test_order_ids) >= 1:
    print(f"选择 {len(test_order_ids)} 条单据进行批量处理测试")
    
    # 准备批量处理数据（不带补正说明，应该被拦截）
    batch_items = []
    for oid in test_order_ids:
        status, d = api_request(
            f'http://localhost:8010/api/cold-chain-outbound-orders/{oid}',
            token=keeper_token
        )
        batch_items.append({
            'order_id': oid,
            'current_version': d['version'],
            'action': '派发',
            'to_status': '处理中',
            'next_handler': '李主管',
        })
    
    # 执行批量处理
    status, batch_result = api_request(
        'http://localhost:8010/api/cold-chain-outbound-orders/batch-process',
        method='POST',
        data={'items': batch_items},
        token=keeper_token
    )
    
    print(f"批量处理完成: 成功={batch_result.get('success_count')}, 失败={batch_result.get('failed_count')}")
    
    # 验证批量结果与详情一致
    all_batch_consistent = True
    for batch_item in batch_result.get('results', []):
        oid = batch_item['order_id']
        
        # 刷新详情
        status, d = api_request(
            f'http://localhost:8010/api/cold-chain-outbound-orders/{oid}',
            token=keeper_token
        )
        
        # 验证批量结果返回的数据与详情一致
        consistent = True
        fields = ['status', 'version', 'warning_level', 'current_handler']
        for field in fields:
            bv = batch_item.get(field)
            dv = d.get(field)
            if bv != dv:
                print(f"✗ 单据 {batch_item['order_no']} {field} 不一致: 批量结果={bv}, 详情={dv}")
                consistent = False
                all_batch_consistent = False
        
        if consistent:
            print(f"✓ 单据 {batch_item['order_no']}: 批量结果与详情一致")
            print(f"  成功={batch_item['success']}, 状态={batch_item.get('status')}, 版本=v{batch_item.get('version')}")
    
    if all_batch_consistent:
        print("\n✓ 批量处理结果与详情数据完全一致")
    
    # 再次刷新列表，验证列表也一致
    status, list_result3 = api_request(
        'http://localhost:8010/api/cold-chain-outbound-orders',
        token=keeper_token
    )
    list_orders3 = {o['id']: o for o in list_result3['items']}
    
    all_list_consistent = True
    for oid in test_order_ids:
        status, d = api_request(
            f'http://localhost:8010/api/cold-chain-outbound-orders/{oid}',
            token=keeper_token
        )
        list_order3 = list_orders3[oid]
        
        fields = ['status', 'version', 'warning_level', 'current_handler', 'exception_tag']
        for field in fields:
            lv = list_order3.get(field)
            dv = d.get(field)
            if lv != dv:
                print(f"✗ 单据 {list_order3['order_no']} {field} 不一致: 列表={lv}, 详情={dv}")
                all_list_consistent = False
    
    if all_list_consistent:
        print("✓ 再次刷新后，列表与详情数据完全一致")

print("\n" + "=" * 70)
print("数据一致性验证完成！")
print("=" * 70)
