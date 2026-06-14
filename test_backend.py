import urllib.request
import json

BASE = "http://localhost:8006/api"

def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    resp = urllib.request.urlopen(req)
    return json.loads(resp.read().decode())

def post(url, data, headers=None):
    req = urllib.request.Request(url, data=json.dumps(data).encode(), headers=headers or {})
    req.add_header('Content-Type', 'application/json')
    resp = urllib.request.urlopen(req)
    return json.loads(resp.read().decode())

print("=== 1. 种子数据 ===")
try:
    result = post(f"{BASE}/seed", {})
    print(result)
except Exception as e:
    print(f"已存在: {e}")

print("\n=== 2. 用户列表 ===")
users = get(f"{BASE}/users")
for u in users:
    print(f"  - {u['name']} ({u['username']}) - {u['role']}")

print("\n=== 3. 厂长视角统计 ===")
headers = {'X-Role': 'factory_reviewer', 'X-Username': 'reviewer1'}
stats = get(f"{BASE}/statistics", headers)
for k, v in stats.items():
    print(f"  {k}: {v}")

print("\n=== 4. 采购单列表（厂长视角） ===")
orders = get(f"{BASE}/orders?page=1&page_size=10", headers)
print(f"共 {orders['total']} 条")
for o in orders['items']:
    print(f"  {o['order_no']} {o['fabric_name']} | 状态: {o['status']} | 预警: {o['warning_level']} | 责任岗位: {o.get('responsible_post', 'N/A')}")

print("\n=== 5. 采购单详情（FP202606007，待厂长归档） ===")
order = get(f"{BASE}/orders/7", headers)
print(f"  单号: {order['order_no']}")
print(f"  状态: {order['status']}")
print(f"  归档状态: {order['archive_status']}")
print(f"  责任岗位: {order.get('responsible_post', 'N/A')}")
print(f"  当前处理人: {order.get('current_handler_name', 'N/A')}")
print(f"  上一处理人: {order.get('last_handler_name', 'N/A')}")
print(f"  裁剪领用记录数: {len(order.get('cutting_receipts', []))}")
print(f"  处理记录数: {len(order['processing_records'])}")

print("\n=== 6. 跟单员视角 ===")
follower_headers = {'X-Role': 'order_follower', 'X-Username': 'follower1'}
follower_orders = get(f"{BASE}/orders?page=1&page_size=10", follower_headers)
print(f"跟单员可见 {follower_orders['total']} 条")

print("\n=== 7. 版房主管视角 ===")
pattern_headers = {'X-Role': 'pattern_supervisor', 'X-Username': 'pattern1'}
pattern_orders = get(f"{BASE}/orders?page=1&page_size=10", pattern_headers)
print(f"版房主管可见 {pattern_orders['total']} 条")

print("\n=== 测试完成！ ===")
