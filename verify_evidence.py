import requests

base_url = "http://localhost:8004/api"

print("=" * 60)
print("偏差处理单详情证据链 - 功能验证")
print("=" * 60)
print()

print("1. 登录交易专员...")
resp = requests.post(base_url + "/auth/login", json={"username": "trading", "password": "123456"})
trading_token = resp.json()["token"]
trading_headers = {"Authorization": f"Bearer {trading_token}"}
print(f"   OK 登录成功: {resp.json()['user']['name']}")
print()

print("2. 获取订单列表，取第一个订单...")
resp = requests.get(base_url + "/orders", params={"page": 1, "page_size": 1}, headers=trading_headers)
order = resp.json()["list"][0]
order_id = order["id"]
order_no = order["order_no"]
print(f"   OK 订单ID: {order_id}, 订单号: {order_no}")
print(f"   OK 订单状态: {order['status']}")
print(f"   OK 记录类型: {order['record_type']}")
if order.get("failure_reason"):
    print(f"   OK 失败原因: {order['failure_reason'][:60]}...")
if order.get("audit_remark"):
    print(f"   OK 审计备注: {order['audit_remark'][:60]}...")
print()

print("3. 测试预警列表按 order_id 过滤...")
resp = requests.get(base_url + "/warnings", params={"order_id": order_id, "page_size": 10}, headers=trading_headers)
warnings = resp.json()
print(f"   OK 订单 {order_no} 关联预警数量: {warnings['total']}")
for w in warnings["list"][:2]:
    print(f"      - [{w['level']}] {w['warning_type']}")
print()

print("4. 测试复盘列表按 order_id 过滤...")
resp = requests.get(base_url + "/reviews", params={"order_id": order_id, "page_size": 10}, headers=trading_headers)
reviews = resp.json()
print(f"   OK 订单 {order_no} 关联复盘数量: {reviews['total']}")
for r in reviews["list"][:2]:
    print(f"      - {r['review_month']}: 偏差{r['deviation']}")
print()

print("5. 测试补偿确认按 order_id 过滤...")
resp = requests.get(base_url + "/compensations", params={"order_id": order_id, "page_size": 10}, headers=trading_headers)
compensations = resp.json()
print(f"   OK 订单 {order_no} 关联补偿确认数量: {compensations['total']}")
for c in compensations["list"]:
    print(f"      - ￥{c['compensation_amount']} [{c['confirmation_status']}]")
print()

print("6. 测试订单附件数量...")
resp = requests.get(f"{base_url}/orders/{order_id}/attachments", headers=trading_headers)
attachments = resp.json()
print(f"   OK 附件数量: {len(attachments)}")
for a in attachments:
    print(f"      - {a['file_name']}")
print()

print("7. 测试订单处理轨迹...")
resp = requests.get(f"{base_url}/orders/{order_id}/trajectories", headers=trading_headers)
trajectories = resp.json()
print(f"   OK 处理轨迹数量: {len(trajectories)}")
for t in trajectories:
    print(f"      - {t['operator_name']}: {t['action']}")
print()

print("8. 测试预警详情接口...")
if warnings["list"]:
    warning_id = warnings["list"][0]["id"]
    resp = requests.get(f"{base_url}/warnings/{warning_id}", headers=trading_headers)
    w_detail = resp.json()
    print(f"   OK 预警详情获取成功: {w_detail['warning_type']}")
print()

print("9. 测试权限校验（客户经理查看非本人订单）...")
resp2 = requests.post(base_url + "/auth/login", json={"username": "account", "password": "123456"})
account_headers = {"Authorization": f"Bearer {resp2.json()['token']}"}

resp3 = requests.get(base_url + "/orders", params={"page": 1, "page_size": 20}, headers=account_headers)
account_orders = resp3.json()
print(f"   OK 客户经理可见订单数: {resp3.json()['total']}")

resp4 = requests.post(base_url + "/auth/login", json={"username": "risk", "password": "123456"})
risk_headers = {"Authorization": f"Bearer {resp4.json()['token']}"}
resp5 = requests.get(base_url + "/orders", params={"page": 1, "page_size": 20}, headers=risk_headers)
all_orders = resp5.json()
print(f"   OK 风控经理可见订单数: {resp5.json()['total']}")

account_order_ids = {o["id"] for o in account_orders["list"]}
other_order = None
for o in all_orders["list"]:
    if o["id"] not in account_order_ids:
        other_order = o
        break

if other_order:
    print(f"   尝试查看订单 {other_order['order_no']} (责任人: {other_order['responsible_name']})...")
    resp6 = requests.get(f"{base_url}/orders/{other_order['id']}", headers=account_headers)
    print(f"   OK 状态码: {resp6.status_code}")
    print(f"   OK 返回信息: {resp6.json().get('error', '无错误')}")
print()

print("=" * 60)
print("所有验证完成！")
print("=" * 60)
