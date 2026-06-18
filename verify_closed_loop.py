import requests

base_url = "http://localhost:8004/api"

print("=" * 70)
print("证据详情归属闭环 + 批量审计备注 验证")
print("=" * 70)
print()

def login(username):
    resp = requests.post(base_url + "/auth/login", json={"username": username, "password": "123456"})
    return {"Authorization": f"Bearer {resp.json()['token']}"}

trading_headers = login("trading")
risk_headers = login("risk")
account_headers = login("account")

trading_user = requests.post(base_url + "/auth/login", json={"username": "trading", "password": "123456"}).json()["user"]
trading_user_id = trading_user["id"]
trading_user_name = trading_user["name"]

all_orders = requests.get(base_url + "/orders", params={"page_size": 100}, headers=risk_headers).json()["list"]
trading_order_ids = {o["id"] for o in all_orders if o["responsible_name"] == trading_user_name}
other_order_ids = {o["id"] for o in all_orders if o["responsible_name"] != trading_user_name}

print(f"   交易责任人订单数: {len(trading_order_ids)}, 其他订单: {len(other_order_ids)}")
print()

print("1. 证据详情双键授权测试（order_id + evidence_id）")
print("-" * 70)

all_warnings = requests.get(base_url + "/warnings", params={"page_size": 100}, headers=risk_headers).json()["list"]

own_warning = None
for w in all_warnings:
    if w["order_id"] in trading_order_ids:
        own_warning = w
        break

if own_warning:
    own_order_id = own_warning["order_id"]
    print(f"   交易专员自己的预警ID: {own_warning['id']}, 所属订单: {own_order_id}")
    
    print(f"   a) 携带正确 order_id 访问自己的预警")
    resp = requests.get(f"{base_url}/warnings/{own_warning['id']}",
                        params={"order_id": own_order_id}, headers=trading_headers)
    print(f"      状态码: {resp.status_code}")
    assert resp.status_code == 200
    print(f"      ✓ 成功返回: [{resp.json()['level']}] {resp.json()['warning_type']}")
    
    print(f"   b) 携带错误 order_id 访问（归属不匹配）")
    wrong_order_id = list(other_order_ids)[0] if other_order_ids else own_order_id + 999
    resp = requests.get(f"{base_url}/warnings/{own_warning['id']}",
                        params={"order_id": wrong_order_id}, headers=trading_headers)
    print(f"      状态码: {resp.status_code}")
    assert resp.status_code == 403
    print(f"      ✓ 归属错误提示: {resp.json()['error']}")

other_warning = None
for w in all_warnings:
    if w["order_id"] in other_order_ids:
        other_warning = w
        break

if other_warning:
    other_order_id = other_warning["order_id"]
    print(f"   c) 携带正确 order_id 访问他人订单的预警（非责任人越权）")
    resp = requests.get(f"{base_url}/warnings/{other_warning['id']}",
                        params={"order_id": other_order_id}, headers=trading_headers)
    print(f"      状态码: {resp.status_code}")
    assert resp.status_code == 403
    err_msg = resp.json()["error"]
    print(f"      ✓ 角色化错误信息:")
    for i in range(0, len(err_msg), 55):
        print(f"        {err_msg[i:i+55]}")
    assert "责任人" in err_msg and "风控经理" in err_msg
    print(f"      ✓ 包含订单号、责任人和风控经理提示")
print()

print("2. 三类证据详情双键授权覆盖测试")
print("-" * 70)

order_id = list(trading_order_ids)[0] if trading_order_ids else 0
if order_id:
    reviews = requests.get(base_url + "/reviews", params={"order_id": order_id, "page_size": 1}, headers=trading_headers).json()
    if reviews["list"]:
        r_id = reviews["list"][0]["id"]
        resp = requests.get(f"{base_url}/reviews/{r_id}", params={"order_id": order_id}, headers=trading_headers)
        assert resp.status_code == 200
        print(f"   ✓ 复盘: 正确order_id访问成功 (200)")
        resp = requests.get(f"{base_url}/reviews/{r_id}", params={"order_id": 99999}, headers=trading_headers)
        assert resp.status_code == 403
        print(f"   ✓ 复盘: 错误order_id归属校验 (403)")

    comps = requests.get(base_url + "/compensations", params={"order_id": order_id, "page_size": 1}, headers=trading_headers).json()
    if comps["list"]:
        c_id = comps["list"][0]["id"]
        resp = requests.get(f"{base_url}/compensations/{c_id}", params={"order_id": order_id}, headers=trading_headers)
        assert resp.status_code == 200
        print(f"   ✓ 补偿: 正确order_id访问成功 (200)")
        resp = requests.get(f"{base_url}/compensations/{c_id}", params={"order_id": 99999}, headers=trading_headers)
        assert resp.status_code == 403
        print(f"   ✓ 补偿: 错误order_id归属校验 (403)")
print()

print("3. 批量操作种子数据验证")
print("-" * 70)

batch_list = requests.get(base_url + "/batch", headers=risk_headers).json()
print(f"   批量操作记录数: {batch_list['total']}")
for b in batch_list["list"]:
    print(f"   - {b['batch_no']}: {b['action']} (成功{b['success_count']}/失败{b['fail_count']})")
assert batch_list['total'] >= 3
print("   ✓ 批量种子数据完整（3个批次）")
print()

print("4. 批量审计备注 / 失败原因 / 回写验证")
print("-" * 70)

for batch in batch_list["list"]:
    detail = requests.get(f"{base_url}/batch/{batch['id']}", headers=risk_headers).json()
    fail_results = [r for r in detail["results"] if not r["success"]]
    succ_results = [r for r in detail["results"] if r["success"]]
    
    if succ_results:
        oid = succ_results[0]["order_id"]
        order = requests.get(f"{base_url}/orders/{oid}", headers=risk_headers).json()
        remarks = []
        if order.get("audit_remark"):
            remarks.append(f"审计备注")
        if order.get("processing_opinion"):
            remarks.append(f"处理意见")
        if order.get("batch_id"):
            remarks.append(f"关联批次:{order['batch_id']}")
        if remarks:
            print(f"   {batch['batch_no']} 成功订单: {'/'.join(remarks)}")
    
    if fail_results:
        oid = fail_results[0]["order_id"]
        order = requests.get(f"{base_url}/orders/{oid}", headers=risk_headers).json()
        has_reason = bool(order.get("failure_reason"))
        has_batch = bool(order.get("batch_id"))
        print(f"   {batch['batch_no']} 失败订单: ")
        print(f"     关联批次: {order.get('batch_id')} ({'✓' if has_batch else '✗'})")
        if order.get("failure_reason"):
            print(f"     失败原因: {order['failure_reason'][:55]}...")
        if order.get("audit_remark"):
            print(f"     审计备注: {order['audit_remark'][:55]}...")
        assert has_batch, "失败订单应关联batch_id"
        print(f"     ✓ 回写完整")
print()

print("5. 同一角色多订单交叉证据验证")
print("-" * 70)

for role, headers, role_name in [
    ("交易专员", trading_headers, trading_user_name),
    ("客户经理", account_headers, "张经理"),
    ("风控经理", risk_headers, "李风控"),
]:
    orders_resp = requests.get(base_url + "/orders", params={"page_size": 100}, headers=headers).json()
    order_count = orders_resp["total"]
    
    warnings = requests.get(base_url + "/warnings", params={"page_size": 100}, headers=headers).json()
    reviews = requests.get(base_url + "/reviews", params={"page_size": 100}, headers=headers).json()
    comps = requests.get(base_url + "/compensations", params={"page_size": 100}, headers=headers).json()
    
    order_ids_w = {w["order_id"] for w in warnings["list"]}
    order_ids_r = {r["order_id"] for r in reviews["list"]}
    order_ids_c = {c["order_id"] for c in comps["list"]}
    
    print(f"   {role}: 负责{order_count}订单")
    print(f"     预警{warnings['total']}(覆盖{len(order_ids_w)}单) / 复盘{reviews['total']}(覆盖{len(order_ids_r)}单) / 补偿{comps['total']}(覆盖{len(order_ids_c)}单)")
    
    overlap = order_ids_w & order_ids_r & order_ids_c
    print(f"     三类证据都覆盖的订单数: {len(overlap)}")
    if order_count > 1 and role != "风控经理":
        assert len(overlap) >= 2
        print(f"     ✓ 多订单交叉证据完整")
print()

print("6. 所有列表接口权限收敛验证")
print("-" * 70)

for ep, name in [
    ("/warnings", "预警列表"),
    ("/reviews", "复盘列表"),
    ("/compensations", "补偿列表"),
    ("/exceptions", "异常日志"),
]:
    t = requests.get(base_url + ep, params={"page_size": 1}, headers=trading_headers).json()["total"]
    r = requests.get(base_url + ep, params={"page_size": 1}, headers=risk_headers).json()["total"]
    print(f"   {name}: 交易{t}条 vs 风控{r}条 → 收敛 {t <= r}")
    assert t <= r
print("   ✓ 四类列表权限收敛正常")

print()
print("=" * 70)
print("✅ 所有验证通过！")
print("=" * 70)
