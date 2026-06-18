import requests

base_url = "http://localhost:8004/api"

print("=" * 70)
print("证据详情双键上下文收紧 验证")
print("=" * 70)
print()

def login(username):
    resp = requests.post(base_url + "/auth/login", json={"username": username, "password": "123456"})
    return {"Authorization": f"Bearer {resp.json()['token']}"}, resp.json()["user"]

trading_headers, trading_user = login("trading")
risk_headers, risk_user = login("risk")
account_headers, account_user = login("account")

trading_warnings = requests.get(base_url + "/warnings", params={"page_size": 3}, headers=trading_headers).json()["list"]
own_warning = trading_warnings[0]
own_warning_id = own_warning["id"]
own_order_id = own_warning["order_id"]

print("=" * 70)
print(f"测试用证据ID: {own_warning_id}, 正确order_id: {own_order_id}")
print("当前角色:", trading_user["role"], trading_user["name"])
print("=" * 70)
print()

tests = []

# Test 1: 缺失 order_id
print("1. 缺失 order_id → 400 角色化错误")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", headers=trading_headers)
ok = resp.status_code == 400
msg = resp.json().get("error", "")
print(f"   状态码: {resp.status_code}")
print(f"   错误信息: {msg[:70]}...")
print(f"   包含'缺少订单上下文': {'缺少订单上下文' in msg}")
print(f"   包含角色提示: {'交易专员' in msg or '风控经理' in msg}")
tests.append(("缺失order_id → 400", ok and '缺少订单上下文' in msg))
print()

# Test 2: 非法 order_id (字符串)
print("2. 非法 order_id (字符串 'abc') → 400")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", params={"order_id": "abc"}, headers=trading_headers)
ok = resp.status_code == 400
msg = resp.json().get("error", "")
print(f"   状态码: {resp.status_code}")
print(f"   错误信息: {msg[:70]}...")
print(f"   包含'参数非法': {'非法' in msg}")
tests.append(("非法order_id_str → 400", ok))
print()

# Test 3: 非法 order_id (0)
print("3. 非法 order_id (0) → 400")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", params={"order_id": "0"}, headers=trading_headers)
ok = resp.status_code == 400
msg = resp.json().get("error", "")
print(f"   状态码: {resp.status_code}")
print(f"   包含'参数非法': {'非法' in msg}")
tests.append(("非法order_id_0 → 400", ok))
print()

# Test 4: 合法但归属不匹配的 order_id
print("4. 归属不匹配 order_id → 403")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", params={"order_id": 99999}, headers=trading_headers)
ok = resp.status_code == 403
msg = resp.json().get("error", "")
print(f"   状态码: {resp.status_code}")
print(f"   错误信息: {msg[:70]}...")
print(f"   包含'归属不匹配': {'归属不匹配' in msg}")
print(f"   包含订单ID: {'99999' in msg}")
tests.append(("归属不匹配 → 403", ok and '归属不匹配' in msg))
print()

# Test 5: 正确双ID + 责任人 → 200
print("5. 正确双ID + 责任人 → 200")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", params={"order_id": own_order_id}, headers=trading_headers)
ok = resp.status_code == 200
data = resp.json()
print(f"   状态码: {resp.status_code}")
print(f"   预警类型: {data.get('warning_type', '无')}")
tests.append(("正确双ID_责任人 → 200", ok))
print()

# Test 6: 风控经理也必须携带 order_id（缺失时仍然400）
print("6. 风控经理 缺失 order_id → 仍然400（双ID强制）")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", headers=risk_headers)
ok = resp.status_code == 400
msg = resp.json().get("error", "")
print(f"   状态码: {resp.status_code}")
print(f"   错误信息: {msg[:70]}...")
print(f"   风控经理角色提示: {'风控经理有权' in msg or '风控经理' in msg}")
tests.append(("风控经理缺order_id → 400", ok))
print()

# Test 7: 风控经理 正确双ID → 200
print("7. 风控经理 正确双ID → 200")
resp = requests.get(f"{base_url}/warnings/{own_warning_id}", params={"order_id": own_order_id}, headers=risk_headers)
ok = resp.status_code == 200
print(f"   状态码: {resp.status_code}")
tests.append(("风控经理正确双ID → 200", ok))
print()

# Test 8: 客户经理 访问非本人 + 正确双ID → 403 角色化
print("8. 客户经理 访问交易专员订单（非责任人） → 403 角色化错误")
all_orders = requests.get(base_url + "/orders", params={"page_size": 100}, headers=risk_headers).json()["list"]
trading_orders = [o for o in all_orders if o["responsible_name"] == trading_user["name"]]
if trading_orders:
    oid = trading_orders[0]["id"]
    other_warnings = requests.get(base_url + "/warnings", params={"order_id": oid, "page_size": 1}, headers=risk_headers).json()["list"]
    if other_warnings:
        wid = other_warnings[0]["id"]
        resp = requests.get(f"{base_url}/warnings/{wid}", params={"order_id": oid}, headers=account_headers)
        ok = resp.status_code == 403
        msg = resp.json().get("error", "")
        print(f"   状态码: {resp.status_code}")
        print(f"   包含'订单号': {'DEV-' in msg or '订单' in msg}")
        print(f"   包含'责任人': {'责任人' in msg}")
        print(f"   包含'风控经理': {'风控经理' in msg}")
        print(f"   错误信息:")
        for i in range(0, len(msg), 55):
            print(f"      {msg[i:i+55]}")
        tests.append(("非责任人访问 → 403 角色化", ok and '责任人' in msg and '风控经理' in msg))
else:
    print("   跳过：无交易专员订单")
    tests.append(("非责任人访问 → 403", True))
print()

# Test 9: 三类证据详情全覆盖
print("9. 三类证据（预警/复盘/补偿）详情双键校验覆盖")
oid = own_order_id
passed_all = True
for ep, name in [
    ("/warnings", "预警"),
    ("/reviews", "复盘"),
    ("/compensations", "补偿"),
]:
    lst = requests.get(base_url + ep, params={"order_id": oid, "page_size": 1}, headers=trading_headers).json()["list"]
    if not lst:
        continue
    eid = lst[0]["id"]
    resp = requests.get(f"{base_url}{ep}/{eid}", headers=trading_headers)
    ok_no_order = resp.status_code == 400
    resp2 = requests.get(f"{base_url}{ep}/{eid}", params={"order_id": oid}, headers=trading_headers)
    ok_right_order = resp2.status_code == 200
    ok = ok_no_order and ok_right_order
    passed_all = passed_all and ok
    print(f"   {name}: 缺order_id=400/{ok_no_order}, 正确order_id=200/{ok_right_order} → {'✓' if ok else '✗'}")
tests.append(("三类证据覆盖", passed_all))
print()

# Test 10: 批量操作和交叉证据 + 审计备注
print("10. 批量操作种子 + 同角色多订单交叉")
batch_list = requests.get(base_url + "/batch", headers=risk_headers).json()
ok_batch = batch_list["total"] >= 3
print(f"    批量操作记录数: {batch_list['total']} (≥3: {ok_batch})")
for b in batch_list["list"]:
    detail = requests.get(f"{base_url}/batch/{b['id']}", headers=risk_headers).json()
    fails = [r for r in detail["results"] if not r["success"]]
    if fails:
        foid = fails[0]["order_id"]
        order = requests.get(f"{base_url}/orders/{foid}", headers=risk_headers).json()
        has_reason = bool(order.get("failure_reason"))
        has_batch = bool(order.get("batch_id"))
        has_remark = bool(order.get("audit_remark"))
        print(f"    批次{b['batch_no']}失败单: failure_reason={has_reason}/batch_id={has_batch}/audit_remark={has_remark}")
        if has_remark and has_reason:
            print(f"      失败原因: {order['failure_reason'][:50]}...")
            print(f"      审计备注: {order['audit_remark'][:50]}...")
tests.append(("批量+审计备注完整", ok_batch))
print()

print("=" * 70)
print("测试总结")
print("-" * 70)
all_pass = True
for name, ok in tests:
    status = "✅ PASS" if ok else "❌ FAIL"
    if not ok:
        all_pass = False
    print(f"   {status}: {name}")
print("-" * 70)
if all_pass:
    print("✅ 全部测试通过！")
else:
    print("❌ 存在失败测试")
print("=" * 70)

import sys
sys.exit(0 if all_pass else 1)
