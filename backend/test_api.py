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

print("=" * 60)
print("测试 1: 仓管员登录")
print("=" * 60)
status, result = api_request(
    'http://localhost:8010/api/auth/login',
    method='POST',
    data={'username': 'warehouse_keeper', 'password': '123456'}
)
print(f"状态码: {status}")
keeper_token = result['access_token']
print(f"登录成功: {result['user']['full_name']} ({result['user']['role']})")

print("\n" + "=" * 60)
print("测试 2: 仓管员查看订单列表（验证队列可见性）")
print("=" * 60)
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders',
    token=keeper_token
)
print(f"状态码: {status}")
orders = result['items']
print(f"可见订单数: {len(orders)}")
for order in orders:
    print(f"  - {order['order_no']}: {order['status']} | {order['current_node']} | 处理人: {order.get('current_handler', '未指派')} | 异常: {order.get('exception_tag', '无')}")

print("\n" + "=" * 60)
print("测试 3: 尝试派发缺材料的单据（ID=2，验证补正检查）")
print("=" * 60)
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/transition',
    method='POST',
    data={
        'order_id': 2,
        'current_version': 1,
        'action': '派发',
        'to_status': '处理中',
        'next_handler': '李主管'
    },
    token=keeper_token
)
print(f"状态码: {status}")
if status == 400:
    print(f"✓ 拦截成功: {result.get('detail', '未知错误')}")
elif status == 200 or status == 201:
    print(f"✗ 未拦截: 状态={result.get('status', '未知状态')}")
else:
    print(f"? 未知结果: {result}")

print("\n" + "=" * 60)
print("测试 4: 温控主管登录")
print("=" * 60)
status, result = api_request(
    'http://localhost:8010/api/auth/login',
    method='POST',
    data={'username': 'temp_supervisor', 'password': '123456'}
)
print(f"状态码: {status}")
supervisor_token = result['access_token']
print(f"登录成功: {result['user']['full_name']} ({result['user']['role']})")

print("\n" + "=" * 60)
print("测试 5: 温控主管查看订单列表（验证队列可见性）")
print("=" * 60)
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders',
    token=supervisor_token
)
print(f"状态码: {status}")
orders = result['items']
print(f"可见订单数: {len(orders)}")
for order in orders:
    print(f"  - {order['order_no']}: {order['status']} | {order['current_node']} | 处理人: {order.get('current_handler', '未指派')}")

print("\n" + "=" * 60)
print("测试 6: 查看订单详情（验证审计备注和数据一致性）")
print("=" * 60)
status, detail = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1',
    token=supervisor_token
)
print(f"状态码: {status}")
print(f"单号: {detail['order_no']}")
print(f"状态: {detail['status']}")
print(f"版本: v{detail['version']}")
print(f"预警级别: {detail['warning_level']}")
print(f"当前处理人: {detail.get('current_handler', '未指派')}")
print(f"当前节点: {detail['current_node']}")
print(f"审计备注数: {len(detail['audit_remarks'])}")
for remark in detail['audit_remarks']:
    role = remark.get('created_by_role', '')
    print(f"  - [{remark['created_by']} {role}] {remark['remark']}")
print(f"处理记录数: {len(detail['processing_records'])}")
print(f"附件数: {len(detail['attachments'])}")

print("\n" + "=" * 60)
print("测试 7: 验证列表与详情数据一致性")
print("=" * 60)
# 从列表中找到同一个订单
status, list_result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders',
    token=supervisor_token
)
list_order = None
for o in list_result['items']:
    if o['id'] == 1:
        list_order = o
        break

if list_order:
    print(f"列表 - 状态: {list_order['status']}, 版本: v{list_order['version']}")
    print(f"详情 - 状态: {detail['status']}, 版本: v{detail['version']}")
    
    consistent = True
    if list_order['status'] != detail['status']:
        print("✗ 状态不一致")
        consistent = False
    if list_order['version'] != detail['version']:
        print("✗ 版本不一致")
        consistent = False
    if list_order['warning_level'] != detail['warning_level']:
        print("✗ 预警级别不一致")
        consistent = False
    if list_order.get('current_handler') != detail.get('current_handler'):
        print("✗ 当前处理人不一致")
        consistent = False
    
    if consistent:
        print("✓ 列表与详情数据一致（状态、版本、预警、处理人）")
else:
    print("未在列表中找到该订单")

print("\n" + "=" * 60)
print("测试 8: 查看统计数据")
print("=" * 60)
status, stats = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/statistics',
    token=keeper_token
)
print(f"状态码: {status}")
print(f"待派发: {stats.get('pending_count', 0)}")
print(f"处理中: {stats.get('processing_count', 0)}")
print(f"已关闭: {stats.get('closed_count', 0)}")
print(f"临期: {stats.get('warning_count', 0)}")
print(f"逾期: {stats.get('overdue_count', 0)}")
print(f"异常: {stats.get('exception_count', 0)}")

print("\n" + "=" * 60)
print("测试 9: 验证退回补正单据的异常原因")
print("=" * 60)
status, detail = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/4',
    token=keeper_token
)
print(f"状态码: {status}")
print(f"单号: {detail['order_no']}")
print(f"状态: {detail['status']}")
print(f"异常标签: {detail.get('exception_tag', '无')}")
print(f"异常原因: {detail.get('exception_reason', '无')}")
print(f"异常历史数: {len(detail.get('exception_reasons', []))}")

print("\n" + "=" * 60)
print("测试 10: 批量处理（验证批量结果数据一致性）")
print("=" * 60)
# 先获取批量处理前的详情数据
status, detail_before = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1',
    token=supervisor_token
)
print(f"处理前 - 状态: {detail_before['status']}, 版本: v{detail_before['version']}")

# 温控主管批量推进节点
status, batch_result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/batch-process',
    method='POST',
    data={
        'items': [
            {
                'order_id': 1,
                'current_version': detail_before['version'],
                'action': '推进节点',
                'to_status': '处理中',
                'next_handler': '王经理'
            }
        ]
    },
    token=supervisor_token
)
print(f"状态码: {status}")
if status == 200 or status == 201:
    print(f"总数: {batch_result.get('total', 0)}")
    print(f"成功: {batch_result.get('success_count', 0)}")
    print(f"失败: {batch_result.get('failed_count', 0)}")
    for item in batch_result.get('results', []):
        print(f"  - {item['order_no']}: {'成功' if item['success'] else '失败'} - {item['message']}")
        print(f"    状态: {item.get('status', 'N/A')}, 版本: v{item.get('version', 'N/A')}")
        print(f"    预警: {item.get('warning_level', 'N/A')}, 处理人: {item.get('current_handler', 'N/A')}")

print("\n" + "=" * 60)
print("测试 11: 验证批量处理后与详情数据一致性")
print("=" * 60)
# 用仓储经理身份获取详情（因为推进到签收回写后，只有仓储经理能看到）
status, manager_login = api_request(
    'http://localhost:8010/api/auth/login',
    method='POST',
    data={'username': 'warehouse_manager', 'password': '123456'}
)
manager_token = manager_login['access_token']
print(f"仓储经理登录成功")

# 从详情页获取最新数据
status, detail_after = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1',
    token=manager_token
)

# 从批量结果中获取数据
batch_item = batch_result['results'][0]

print(f"批量结果 - 状态: {batch_item.get('status')}, 版本: v{batch_item.get('version')}")
print(f"详情页   - 状态: {detail_after['status']}, 版本: v{detail_after['version']}")

consistent = True
if batch_item.get('status') != detail_after['status']:
    print("✗ 状态不一致")
    consistent = False
if batch_item.get('version') != detail_after['version']:
    print("✗ 版本不一致")
    consistent = False
if batch_item.get('warning_level') != detail_after['warning_level']:
    print("✗ 预警级别不一致")
    consistent = False
if batch_item.get('current_handler') != detail_after.get('current_handler'):
    print("✗ 当前处理人不一致")
    consistent = False

if consistent:
    print("✓ 批量结果与详情数据一致（状态、版本、预警、处理人）")

print("\n" + "=" * 60)
print("测试完成！")
print("=" * 60)
