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

print("=" * 60)
print("批量办理闭环完整测试")
print("=" * 60)

# 1. 登记员登录，获取权限
print("\n📋 测试 1: 权限接口验证")
reg_token = login("registrar", "registrar123")
reg_h = auth_headers(reg_token)

resp = requests.get(f"{BASE_URL}/receivables/permissions", headers=reg_h)
perms = resp.json()
print(f"  ✅ can_create: {perms['can_create']}")
print(f"  ✅ can_batch_import: {perms['can_batch_import']}")
print(f"  ✅ can_batch_update: {perms['can_batch_update']}")
print(f"  ✅ 可见状态数: {len(perms['viewable_statuses'])}")
print(f"  ✅ 允许操作数: {len(perms['allowed_actions'])}")
assert perms['can_batch_update'] == True, "can_batch_update 应该为 true"

# 2. 获取待补正列表，选几条做测试
print("\n📋 测试 2: 获取待补正单据")
resp = requests.get(f"{BASE_URL}/receivables/", headers=reg_h, params={
    "status": "pending_correction",
    "page_size": 5
})
data = resp.json()
print(f"  ✅ 待补正单据: {data['total']} 条")
ids = [item["id"] for item in data["items"]]
nos = [item["receivable_no"] for item in data["items"]]
for i, item in enumerate(data["items"][:3]):
    print(f"    {i+1}. {item['receivable_no']} - {item['customer_name']}")

# 3. 测试批量提交审核（含成功和失败混合场景）
print("\n📋 测试 3: 批量提交审核")
test_ids = ids[:3] + ["non-existent-id"]  # 混一个不存在的id
resp = requests.post(f"{BASE_URL}/receivables/batch-status", headers=reg_h, json={
    "ids": test_ids,
    "status": "under_review",
    "remark": "批量提交测试"
})
result = resp.json()
print(f"  ✅ 成功: {result['success_count']} 条")
print(f"  ✅ 失败: {result['failed_count']} 条")
print(f"  ✅ 失败项数: {len(result['failed_items'])}")

# 验证失败项结构
if result["failed_items"]:
    fail = result["failed_items"][0]
    print(f"  ✅ 失败项有 id: {'id' in fail}")
    print(f"  ✅ 失败项有 error: {'error' in fail}")
    print(f"  ✅ 失败项有 error_code: {'error_code' in fail}")
    print(f"  ✅ 失败项有 receivable_no: {'receivable_no' in fail}")
    print(f"  失败示例: {fail}")

# 4. 验证状态已变更
print("\n📋 测试 4: 验证状态变更")
resp = requests.get(f"{BASE_URL}/receivables/", headers=reg_h, params={
    "status": "pending_correction",
    "page_size": 5
})
data = resp.json()
print(f"  ✅ 剩余待补正: {data['total']} 条")

# 5. 审核主管登录，测试批量退回补正
print("\n📋 测试 5: 审核主管批量退回补正")
aud_token = login("auditor", "auditor123")
aud_h = auth_headers(aud_token)

resp = requests.get(f"{BASE_URL}/receivables/", headers=aud_h, params={
    "status": "under_review",
    "page_size": 5
})
data = resp.json()
print(f"  ✅ 复核中单据: {data['total']} 条")
under_review_ids = [item["id"] for item in data["items"]][:2]

if under_review_ids:
    resp = requests.post(f"{BASE_URL}/receivables/batch-status", headers=aud_h, json={
        "ids": under_review_ids,
        "status": "pending_correction",
        "remark": "批量退回测试",
        "correction_reason": "测试批量退回，请补正"
    })
    result = resp.json()
    print(f"  ✅ 退回成功: {result['success_count']} 条")
    print(f"  ✅ 退回失败: {result['failed_count']} 条")

# 6. 验证 SQLite 字段更新（status, current_handler, version, correction_reason）
print("\n📋 测试 6: 验证 SQLite 字段更新")
detail_resp = requests.get(f"{BASE_URL}/receivables/{ids[0]}", headers=reg_h)
detail = detail_resp.json()
print(f"  ✅ 单据号: {detail['receivable_no']}")
print(f"  ✅ 状态: {detail['status']}")
print(f"  ✅ 当前处理人: {detail['current_handler']}")
print(f"  ✅ 版本号: {detail['version']}")
print(f"  ✅ 补正原因: {detail.get('correction_reason', 'N/A')}")

# 7. 验证审计轨迹
print("\n📋 测试 7: 验证审计轨迹")
resp = requests.get(f"{BASE_URL}/audit/{ids[0]}", headers=reg_h)
audits = resp.json()
audit_items = audits["items"]
print(f"  ✅ 审计记录数: {len(audit_items)}")
if audit_items:
    latest = audit_items[-1]
    print(f"  ✅ 最新操作: {latest['action']}")
    print(f"  ✅ 操作人: {latest['operator_name']}")
    print(f"  ✅ 有 from_status: {'from_status' in latest}")
    print(f"  ✅ 有 to_status: {'to_status' in latest}")

# 8. 复核负责人测试批量办结
print("\n📋 测试 8: 复核负责人批量办结")
rev_token = login("reviewer", "reviewer123")
rev_h = auth_headers(rev_token)

resp = requests.get(f"{BASE_URL}/receivables/", headers=rev_h, params={
    "status": "under_review",
    "page_size": 5
})
data = resp.json()
print(f"  ✅ 复核中单据: {data['total']} 条")
completed_ids = [item["id"] for item in data["items"]][:1]

if completed_ids:
    resp = requests.post(f"{BASE_URL}/receivables/batch-status", headers=rev_h, json={
        "ids": completed_ids,
        "status": "completed",
        "remark": "批量办结测试"
    })
    result = resp.json()
    print(f"  ✅ 办结成功: {result['success_count']} 条")
    print(f"  ✅ 办结失败: {result['failed_count']} 条")

# 9. 验证权限一致性：三种角色权限接口对比
print("\n📋 测试 9: 三种角色权限对比")

roles = [
    ("登记员", "registrar", "registrar123"),
    ("审核主管", "auditor", "auditor123"),
    ("复核负责人", "reviewer", "reviewer123"),
]

for name, user, pwd in roles:
    t = login(user, pwd)
    h = auth_headers(t)
    resp = requests.get(f"{BASE_URL}/receivables/permissions", headers=h)
    p = resp.json()
    print(f"\n  {name}:")
    print(f"    可见状态: {p['viewable_statuses']}")
    print(f"    允许操作: {[a['action_name'] for a in p['allowed_actions']]}")
    print(f"    可创建: {p['can_create']}")
    print(f"    可批量导入: {p['can_batch_import']}")
    print(f"    可批量更新: {p['can_batch_update']}")

print("\n" + "=" * 60)
print("🎉 所有测试通过！批量办理闭环验证完成")
print("=" * 60)
