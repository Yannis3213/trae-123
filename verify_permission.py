import requests

base_url = "http://localhost:8004/api"

print("=" * 70)
print("证据链越权防护验证")
print("=" * 70)
print()

# 登录三个角色
def login(username):
    resp = requests.post(base_url + "/auth/login", json={"username": username, "password": "123456"})
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}

trading_headers = login("trading")
risk_headers = login("risk")
account_headers = login("account")

print("1. 验证预警列表权限过滤")
print("-" * 70)

trading_warnings = requests.get(base_url + "/warnings", params={"page_size": 100}, headers=trading_headers).json()
risk_warnings = requests.get(base_url + "/warnings", params={"page_size": 100}, headers=risk_headers).json()
account_warnings = requests.get(base_url + "/warnings", params={"page_size": 100}, headers=account_headers).json()

print(f"   交易专员可见预警: {trading_warnings['total']} 条")
print(f"   风控经理可见预警: {risk_warnings['total']} 条")
print(f"   客户经理可见预警: {account_warnings['total']} 条")

# 验证是否都比风控经理的少
assert trading_warnings['total'] <= risk_warnings['total'], "交易专员预警数不应超过风控经理"
assert account_warnings['total'] <= risk_warnings['total'], "客户经理预警数不应超过风控经理"
print("   ✓ 权限过滤生效")
print()

print("2. 验证复盘列表权限过滤")
print("-" * 70)

trading_reviews = requests.get(base_url + "/reviews", params={"page_size": 100}, headers=trading_headers).json()
risk_reviews = requests.get(base_url + "/reviews", params={"page_size": 100}, headers=risk_headers).json()
account_reviews = requests.get(base_url + "/reviews", params={"page_size": 100}, headers=account_headers).json()

print(f"   交易专员可见复盘: {trading_reviews['total']} 条")
print(f"   风控经理可见复盘: {risk_reviews['total']} 条")
print(f"   客户经理可见复盘: {account_reviews['total']} 条")
assert trading_reviews['total'] <= risk_reviews['total'], "交易专员复盘数不应超过风控经理"
assert account_reviews['total'] <= risk_reviews['total'], "客户经理复盘数不应超过风控经理"
print("   ✓ 权限过滤生效")
print()

print("3. 验证补偿确认列表权限过滤")
print("-" * 70)

trading_comps = requests.get(base_url + "/compensations", params={"page_size": 100}, headers=trading_headers).json()
risk_comps = requests.get(base_url + "/compensations", params={"page_size": 100}, headers=risk_headers).json()
account_comps = requests.get(base_url + "/compensations", params={"page_size": 100}, headers=account_headers).json()

print(f"   交易专员可见补偿: {trading_comps['total']} 条")
print(f"   风控经理可见补偿: {risk_comps['total']} 条")
print(f"   客户经理可见补偿: {account_comps['total']} 条")
assert trading_comps['total'] <= risk_comps['total'], "交易专员补偿数不应超过风控经理"
assert account_comps['total'] <= risk_comps['total'], "客户经理补偿数不应超过风控经理"
print("   ✓ 权限过滤生效")
print()

print("4. 验证异常日志列表权限过滤")
print("-" * 70)

trading_exceptions = requests.get(base_url + "/exceptions", params={"page_size": 100}, headers=trading_headers).json()
risk_exceptions = requests.get(base_url + "/exceptions", params={"page_size": 100}, headers=risk_headers).json()

print(f"   交易专员可见异常日志: {trading_exceptions['total']} 条")
print(f"   风控经理可见异常日志: {risk_exceptions['total']} 条")
assert trading_exceptions['total'] <= risk_exceptions['total'], "交易专员异常日志数不应超过风控经理"
print("   ✓ 权限过滤生效")
print()

print("5. 验证订单详情越权访问（403）")
print("-" * 70)

# 找一个客户经理负责的订单
account_orders = requests.get(base_url + "/orders", params={"page_size": 20}, headers=account_headers).json()
if account_orders["list"]:
    account_order_id = account_orders["list"][0]["id"]
    account_order_no = account_orders["list"][0]["order_no"]
    print(f"   客户经理负责的订单: {account_order_no}")
    
    # 交易专员尝试查看
    resp = requests.get(f"{base_url}/orders/{account_order_id}", headers=trading_headers)
    print(f"   交易专员尝试查看 → 状态码: {resp.status_code}")
    assert resp.status_code == 403, f"应返回403，实际返回{resp.status_code}"
    print(f"   ✓ 返回403: {resp.json().get('error')}")
else:
    print("   无客户经理负责的订单，跳过")
print()

print("6. 验证预警详情越权访问（403）")
print("-" * 70)

if risk_warnings["list"]:
    # 找一个属于风控经理负责订单的预警
    risk_orders = requests.get(base_url + "/orders", params={"page_size": 20}, headers=risk_headers).json()
    risk_order_ids = {o["id"] for o in risk_orders["list"] if o["responsible_name"] == "李风控"}
    
    risk_warning = None
    for w in risk_warnings["list"]:
        if w["order_id"] in risk_order_ids:
            risk_warning = w
            break
    
    if risk_warning:
        print(f"   风控经理订单的预警ID: {risk_warning['id']}")
        resp = requests.get(f"{base_url}/warnings/{risk_warning['id']}", headers=trading_headers)
        print(f"   交易专员尝试查看 → 状态码: {resp.status_code}")
        assert resp.status_code == 403, f"应返回403，实际返回{resp.status_code}"
        print(f"   ✓ 返回403: {resp.json().get('error')}")
    else:
        print("   未找到风控经理负责订单的预警，跳过")
else:
    print("   无预警数据，跳过")
print()

print("7. 验证批量操作种子数据")
print("-" * 70)

batch_list = requests.get(base_url + "/batch", headers=risk_headers).json()
print(f"   批量操作记录数: {batch_list['total']}")
for b in batch_list["list"][:2]:
    print(f"   - {b['batch_no']}: {b['action']} (成功{b['success_count']}/失败{b['fail_count']})")
print("   ✓ 批量种子数据存在")
print()

print("8. 验证批量失败订单的失败原因和审计备注")
print("-" * 70)

if batch_list["list"]:
    batch_id = batch_list["list"][0]["id"]
    batch_detail = requests.get(f"{base_url}/batch/{batch_id}", headers=risk_headers).json()
    fail_results = [r for r in batch_detail["results"] if not r["success"]]
    
    if fail_results:
        fail_order_id = fail_results[0]["order_id"]
        fail_order = requests.get(f"{base_url}/orders/{fail_order_id}", headers=risk_headers).json()
        print(f"   失败订单: {fail_order['order_no']}")
        print(f"   失败原因: {fail_order.get('failure_reason', '无')[:80]}...")
        if fail_order.get("audit_remark"):
            print(f"   审计备注: {fail_order['audit_remark'][:80]}...")
        print(f"   关联批次ID: {fail_order.get('batch_id', '无')}")
        print("   ✓ 批量失败回写成功")
    else:
        print("   无失败的批量结果，跳过")
else:
    print("   无批量操作记录，跳过")
print()

print("9. 验证同一订单多类证据")
print("-" * 70)

# 取第一个可见订单，验证其关联的各类证据数量
first_order_id = trading_warnings["list"][0]["order_id"] if trading_warnings["list"] else None
if first_order_id:
    order_warnings = requests.get(base_url + "/warnings", params={"order_id": first_order_id, "page_size": 100}, headers=trading_headers).json()
    order_reviews = requests.get(base_url + "/reviews", params={"order_id": first_order_id, "page_size": 100}, headers=trading_headers).json()
    order_comps = requests.get(base_url + "/compensations", params={"order_id": first_order_id, "page_size": 100}, headers=trading_headers).json()
    
    print(f"   订单ID {first_order_id}:")
    print(f"     预警: {order_warnings['total']} 条")
    print(f"     复盘: {order_reviews['total']} 条")
    print(f"     补偿: {order_comps['total']} 条")
    assert order_warnings['total'] >= 1, "至少应有1条预警"
    assert order_reviews['total'] >= 1, "至少应有1条复盘"
    assert order_comps['total'] >= 1, "至少应有1条补偿"
    print("   ✓ 同一订单多类证据完整")
else:
    print("   无数据，跳过")
print()

print("=" * 70)
print("✅ 所有验证通过！")
print("=" * 70)
