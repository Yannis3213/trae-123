import requests
import json

BASE_URL = "http://localhost:8007/api"

def login(username, password):
    resp = requests.post(f"{BASE_URL}/auth/login", json={
        "username": username, "password": password
    })
    return resp.json()["token"]

def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}

print("=== 测试批量状态变更 ===")

# 1. 登记员登录，获取待补正的单据
reg_token = login("registrar", "registrar123")
reg_h = auth_headers(reg_token)

resp = requests.get(f"{BASE_URL}/receivables/", headers=reg_h, params={"status": "pending_correction", "page_size": 3})
data = resp.json()
print(f"\n登记员可见的待补正单据: {data['total']} 条")
ids = [item["id"] for item in data["items"]]
for item in data["items"]:
    print(f"  {item['receivable_no']} - {item['status']}")

# 2. 测试批量提交审核
print(f"\n测试批量提交审核 ({len(ids[:2])} 条)...")
resp = requests.post(f"{BASE_URL}/receivables/batch-status", headers=reg_h, json={
    "ids": ids[:2],
    "status": "under_review",
    "remark": "批量提交审核测试"
})
result = resp.json()
print(f"  成功: {result['success_count']} 条")
print(f"  失败: {result['failed_count']} 条")
if result["failed_items"]:
    for f in result["failed_items"]:
        print(f"    失败: {f['error']}")

# 3. 验证列表中状态是否已变更
resp = requests.get(f"{BASE_URL}/receivables/", headers=reg_h, params={"page_size": 5})
data = resp.json()
print(f"\n批量操作后登记员可见列表: {data['total']} 条")
for item in data["items"]:
    print(f"  {item['receivable_no']} - {item['status']}")

# 4. 审核主管登录，查看复核中的单据
print("\n=== 审核主管视角 ===")
aud_token = login("auditor", "auditor123")
aud_h = auth_headers(aud_token)

resp = requests.get(f"{BASE_URL}/receivables/", headers=aud_h, params={"status": "under_review", "page_size": 5})
data = resp.json()
print(f"审核主管可见的复核中单据: {data['total']} 条")
for item in data["items"][:3]:
    print(f"  {item['receivable_no']} - {item['current_handler']}")

# 5. 测试批量退回补正
under_review_ids = [item["id"] for item in data["items"]][:2]
if under_review_ids:
    print(f"\n测试批量退回补正 ({len(under_review_ids)} 条)...")
    resp = requests.post(f"{BASE_URL}/receivables/batch-status", headers=aud_h, json={
        "ids": under_review_ids,
        "status": "pending_correction",
        "remark": "批量退回补正测试",
        "correction_reason": "信息不完整，请补充"
    })
    result = resp.json()
    print(f"  成功: {result['success_count']} 条")
    print(f"  失败: {result['failed_count']} 条")

# 6. 验证审计记录
print("\n=== 验证审计记录 ===")
detail_resp = requests.get(f"{BASE_URL}/receivables/{ids[0]}", headers=reg_h)
detail = detail_resp.json()
print(f"单据 {detail['receivable_no']} 当前状态: {detail['status']}")
print(f"当前处理人: {detail['current_handler']}")
print(f"版本: {detail['version']}")

resp = requests.get(f"{BASE_URL}/audit/{ids[0]}", headers=reg_h)
audits = resp.json()
print(f"审计轨迹条数: {len(audits)}")
for a in audits[-3:]:
    print(f"  {a['action_time']} - {a['action_type']} - {a['operator_name']}")

print("\n🎉 批量状态变更测试完成")
