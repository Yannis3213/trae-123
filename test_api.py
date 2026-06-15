import requests
import json

BASE_URL = "http://localhost:8007/api"

# 1. 登录 - 登记员
print("=== 1. 登记员登录 ===")
resp = requests.post(f"{BASE_URL}/auth/login", json={
    "username": "registrar",
    "password": "registrar123"
})
reg_data = resp.json()
reg_token = reg_data["token"]
reg_headers = {"Authorization": f"Bearer {reg_token}"}
print(f"✅ 登录成功: {reg_data['user']['name']}")

# 2. 登记员权限
print("\n=== 2. 登记员权限 ===")
resp = requests.get(f"{BASE_URL}/receivables/permissions", headers=reg_headers)
perms = resp.json()
print(f"可见状态: {perms['viewable_statuses']}")
print(f"可执行操作: {[a['action_name'] for a in perms['allowed_actions']]}")
print(f"可创建: {perms['can_create']}")
print(f"可批量导入: {perms['can_batch_import']}")

# 3. 登记员列表
print("\n=== 3. 登记员可见列表 ===")
resp = requests.get(f"{BASE_URL}/receivables/", headers=reg_headers, params={"page_size": 5})
data = resp.json()
print(f"总数: {data['total']} 条")
ids = []
for item in data["items"]:
    print(f"  {item['receivable_no']} - {item['customer_name']} - {item['status']}")
    ids.append(item["id"])

# 4. 审核主管权限
print("\n=== 4. 审核主管权限 ===")
resp = requests.post(f"{BASE_URL}/auth/login", json={
    "username": "auditor",
    "password": "auditor123"
})
aud_data = resp.json()
aud_token = aud_data["token"]
aud_headers = {"Authorization": f"Bearer {aud_token}"}

resp = requests.get(f"{BASE_URL}/receivables/permissions", headers=aud_headers)
perms = resp.json()
print(f"可见状态: {perms['viewable_statuses']}")
print(f"可执行操作: {[a['action_name'] for a in perms['allowed_actions']]}")

# 5. 复核负责人权限
print("\n=== 5. 复核负责人权限 ===")
resp = requests.post(f"{BASE_URL}/auth/login", json={
    "username": "reviewer",
    "password": "reviewer123"
})
rev_data = resp.json()
rev_token = rev_data["token"]
rev_headers = {"Authorization": f"Bearer {rev_token}"}

resp = requests.get(f"{BASE_URL}/receivables/permissions", headers=rev_headers)
perms = resp.json()
print(f"可见状态: {perms['viewable_statuses']}")
print(f"可执行操作: {[a['action_name'] for a in perms['allowed_actions']]}")

print("\n🎉 所有接口测试完成")
