import requests
import json

BASE = "http://localhost:8004"

def login(username, password):
    res = requests.post(f"{BASE}/api/auth/login", json={"username": username, "password": password})
    return res.json()["token"]

keeper_token = login("keeper01", "123456")
manager_token = login("manager01", "123456")
op_token = login("operation01", "123456")

headers_k = {"Authorization": f"Bearer {keeper_token}"}
headers_m = {"Authorization": f"Bearer {manager_token}"}
headers_o = {"Authorization": f"Bearer {op_token}"}

print("=" * 60)
print("测试 1: 库管员转办待分派单据")
print("=" * 60)
res = requests.get(f"{BASE}/api/orders/", headers=headers_k)
orders = res.json()["data"]
if orders:
    oid = orders[0]["id"]
    version = orders[0]["version"]
    print(f"处理订单 #{oid} (v{version}): {orders[0]['order_no']}")
    
    res = requests.post(
        f"{BASE}/api/orders/{oid}/transition",
        headers=headers_k,
        json={
            "target_status": "已转办",
            "current_version": version,
            "comment": "入库检查完成，转交主管质检",
            "evidence": {"warehouse_entry_evidence": "货物已验收入库，数量正确"}
        }
    )
    print(f"转办结果: {res.status_code}")
    print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

print()
print("=" * 60)
print("测试 2: 越权操作 - 库管员尝试处理已转办单据")
print("=" * 60)
res = requests.get(f"{BASE}/api/orders/", headers=headers_m)
m_orders = res.json()["data"]
if m_orders:
    oid = m_orders[0]["id"]
    version = m_orders[0]["version"]
    print(f"用库管员 token 尝试访问仓储主管的订单 #{oid}")
    
    res = requests.get(f"{BASE}/api/orders/{oid}", headers=headers_k)
    print(f"查看详情结果: {res.status_code}")
    print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

print()
print("=" * 60)
print("测试 3: 状态冲突 - 使用旧版本号提交")
print("=" * 60)
res = requests.get(f"{BASE}/api/orders/", headers=headers_m)
m_orders = res.json()["data"]
if m_orders:
    oid = m_orders[0]["id"]
    version = m_orders[0]["version"]
    print(f"订单 #{oid} 当前版本 v{version}")
    print(f"故意用 v{version - 1} 提交:")
    
    res = requests.post(
        f"{BASE}/api/orders/{oid}/transition",
        headers=headers_m,
        json={
            "target_status": "已回访",
            "current_version": version - 1,
            "comment": "测试状态冲突"
        }
    )
    print(f"提交结果: {res.status_code}")
    print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

print()
print("=" * 60)
print("测试 4: 无效 token")
print("=" * 60)
res = requests.get(f"{BASE}/api/orders/", headers={"Authorization": "Bearer invalid_token"})
print(f"访问结果: {res.status_code}")
print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

print()
print("=" * 60)
print("测试 5: 仓储主管正确流转已转办单据")
print("=" * 60)
res = requests.get(f"{BASE}/api/orders/", headers=headers_m)
m_orders = res.json()["data"]
if m_orders:
    oid = m_orders[0]["id"]
    version = m_orders[0]["version"]
    print(f"处理订单 #{oid} (v{version}): {m_orders[0]['order_no']}")
    
    res = requests.post(
        f"{BASE}/api/orders/{oid}/transition",
        headers=headers_m,
        json={
            "target_status": "已回访",
            "current_version": version,
            "comment": "质检完成，符合退货条件，转运营经理",
            "evidence": {
                "quality_evidence": "经检测产品确实存在质量问题",
                "quality_result": "符合退货条件，建议退款"
            }
        }
    )
    print(f"转办结果: {res.status_code}")
    print(f"  {json.dumps(res.json(), ensure_ascii=False)}")

print()
print("✅ 状态流转和异常处理测试完成!")
