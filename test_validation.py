import requests
import json

BASE = 'http://localhost:8006/api'

def login(username, password):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    return r.json()['token']

print("="*60)
print("测试：餐食禁忌匹配、缺证据、越权、旧版本、状态冲突校验")
print("="*60)

# 登录审核主管
auditor_token = login('auditor', '123456')
auditor_headers = {'Authorization': f'Bearer {auditor_token}'}

# 登录登记员
registrar_token = login('registrar', '123456')
registrar_headers = {'Authorization': f'Bearer {registrar_token}'}

# 获取待审核订单
r = requests.get(f'{BASE}/orders', headers=auditor_headers)
orders = r.json()['items']
pending_audit = [o for o in orders if o['status'] == 'pending_audit']
print(f"\n待审核订单数: {len(pending_audit)}")

if pending_audit:
    # 取第一个待审核订单（吴奶奶 - 缺少禁忌校验证据的）
    order = pending_audit[0]
    order_id = order['id']
    order_no = order['order_no']
    print(f"测试订单: {order_no} ({order['elder_name']})")
    print(f"当前版本: v{order['version']}")
    
    # 获取详情
    r = requests.get(f'{BASE}/orders/{order_id}', headers=auditor_headers)
    detail = r.json()
    print(f"证据数: {len(detail['evidences'])}")
    
    print()
    print("测试1: 缺证据审核（应该失败 - 缺少禁忌校验证据）")
    r = requests.post(
        f'{BASE}/orders/{order_id}/audit-pass',
        headers={'Content-Type': 'application/json', **auditor_headers},
        json={'version': order['version'], 'remark': '测试缺证据'}
    )
    result = r.json()
    print(f"  状态码: {r.status_code}")
    print(f"  结果: {result.get('detail', result)}")
    
    print()
    print("测试2: 旧版本冲突（应该失败 - 用 v1 提交）")
    r = requests.post(
        f'{BASE}/orders/{order_id}/audit-pass',
        headers={'Content-Type': 'application/json', **auditor_headers},
        json={'version': 1, 'remark': '测试旧版本'}
    )
    result = r.json()
    print(f"  状态码: {r.status_code}")
    print(f"  结果: {result.get('detail', result)}")
    
    print()
    print("测试3: 越权 - 登记员审核（应该失败）")
    r = requests.post(
        f'{BASE}/orders/{order_id}/audit-pass',
        headers={'Content-Type': 'application/json', **registrar_headers},
        json={'version': order['version'], 'remark': '测试越权'}
    )
    result = r.json()
    print(f"  状态码: {r.status_code}")
    print(f"  结果: {result.get('detail', result)}")

print()
print("测试4: 批量操作 - 逐单返回失败原因")
print()

# 获取多个订单ID
r = requests.get(f'{BASE}/orders', headers=registrar_headers)
all_orders = r.json()['items']
order_ids = [o['id'] for o in all_orders[:4]]
print(f"测试订单IDs: {order_ids}")

r = requests.post(
    f'{BASE}/orders/batch?operation=audit_pass',
    headers={'Content-Type': 'application/json', **registrar_headers},
    json=order_ids
)
result = r.json()
print(f"总数: {result['total_count']}")
print(f"成功: {result['success_count']}")
print(f"失败: {result['failed_count']}")
print("\n逐条结果:")
for item in result['results']:
    print(f"  {item['order_no']} ({item['elder_name']}): "
          f"{'成功' if item['success'] else '失败'} "
          f"[{item.get('error_type', 'N/A')}] "
          f"{item.get('error', '')}")

print()
print("="*60)
print("校验测试完成")
print("="*60)
