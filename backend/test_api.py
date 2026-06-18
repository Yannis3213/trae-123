import requests
import json

BASE = "http://localhost:8004"

def login(username, password):
    res = requests.post(f"{BASE}/api/auth/login", json={"username": username, "password": password})
    print(f"登录 {username}: {res.status_code}")
    data = res.json()
    return data.get("token")

def test_orders(token, role):
    headers = {"Authorization": f"Bearer {token}"}
    res = requests.get(f"{BASE}/api/orders/", headers=headers)
    print(f"\n[{role}] 获取订单列表: {res.status_code}")
    if res.status_code == 200:
        data = res.json()
        orders = data.get("data", [])
        print(f"  订单数量: {len(orders)}")
        for o in orders[:2]:
            print(f"  - {o['order_no']} | {o['status']} | {o['order_type']}")

    res = requests.get(f"{BASE}/api/orders/statistics", headers=headers)
    print(f"[{role}] 获取统计: {res.status_code}")
    if res.status_code == 200:
        print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

    if orders:
        oid = orders[0]["id"]
        res = requests.get(f"{BASE}/api/orders/{oid}", headers=headers)
        print(f"[{role}] 获取订单详情 #{oid}: {res.status_code}")
        if res.status_code != 200:
            print(f"  错误: {res.json()}")

keeper_token = login("keeper01", "123456")
manager_token = login("manager01", "123456")
op_token = login("operation01", "123456")

test_orders(keeper_token, "库管员")
test_orders(manager_token, "仓储主管")
test_orders(op_token, "运营经理")

headers_keeper = {"Authorization": f"Bearer {keeper_token}"}
res = requests.get(f"{BASE}/api/imports/template", headers=headers_keeper)
print(f"\n获取导入模板: {res.status_code}")
if res.status_code == 200:
    print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

res = requests.get(f"{BASE}/api/imports/", headers=headers_keeper)
print(f"\n获取批量导入记录: {res.status_code}")
if res.status_code == 200:
    data = res.json()
    print(f"  记录数量: {len(data.get('data', []))}")

print("\n✅ 后端 API 基础测试完成!")
