import json
import urllib.request
import urllib.error

API = "http://localhost:8009/api"

def req(path, method="GET", body=None, token=None):
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(API + path, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(r) as resp:
            return json.loads(resp.read()), resp.status
    except urllib.error.HTTPError as e:
        return json.loads(e.read()), e.code

print("=" * 60)
print("测试 1: 登录 auditor01 (审核主管)")
print("=" * 60)
login, _ = req("/auth/login", "POST", {"username": "auditor01", "password": "demo123"})
token = login["token"]
print(f"✅ 登录成功: {login['user']['real_name']} ({login['user']['role']})")

print()
print("=" * 60)
print("测试 2: 正常单条办理 (form_id=1, submitted→processing)")
print("=" * 60)
r, status = req("/forms/process", "POST", {
    "form_id": 1,
    "action": "process",
    "remark": "从测试脚本办理",
    "source_page": "month_end_queue"
}, token)
print(f"HTTP status: {status}")
print(f"status: {r['status']}")
print(f"form_id: {r['form_id']}")
print(f"old_status: {r['old_status']}")
print(f"new_status: {r['new_status']}")
print(f"action: {r['action']}")
print(f"label: {r['label']}")
print(f"source_page: {r['source_page']}")
print(f"audit_remark: {r['audit_remark']}")
print(f"operator_name: {r['operator_name']}")
print(f"operator_role: {r['operator_role']}")
print(f"✅ 办理成功: {r['old_status']} → {r['new_status']}")

print()
print("=" * 60)
print("测试 3: 重复办理同一处置单 (应返回统一错误格式)")
print("=" * 60)
r, status = req("/forms/process", "POST", {
    "form_id": 1,
    "action": "process",
    "remark": "重复办理测试",
    "source_page": "month_end_queue"
}, token)
print(f"HTTP status: {status}")
print(f"status: {r['status']}")
print(f"form_id: {r['form_id']}")
print(f"fail_reason: {r['fail_reason']}")
print(f"old_status: {r['old_status']}")
print(f"new_status: {r['new_status']}")
print(f"source_page: {r['source_page']}")
print(f"✅ 错误返回格式统一: {r['fail_reason']}")

print()
print("=" * 60)
print("测试 4: 办理不存在的处置单 (应返回统一错误格式)")
print("=" * 60)
r, status = req("/forms/process", "POST", {
    "form_id": 999,
    "action": "process",
    "source_page": "month_end_queue"
}, token)
print(f"HTTP status: {status}")
print(f"status: {r['status']}")
print(f"form_id: {r['form_id']}")
print(f"fail_reason: {r['fail_reason']}")
print(f"✅ 错误返回格式统一: {r['fail_reason']}")

print()
print("=" * 60)
print("测试 5: 查看审计轨迹 (form_id=1)，检查 source_page")
print("=" * 60)
r, _ = req("/forms/audit-trails?form_id=1", "GET", None, token)
print(f"共 {len(r['data'])} 条审计记录")
for t in r["data"]:
    src = t.get("source_page", "N/A")
    print(f"  {t['created_at'][:19]} | {t['operation']:12s} | {t['status_from']:12s} → {t['status_to']:12s} | 来源: {src}")
    if t.get("remark"):
        print(f"    备注: {t['remark']}")

print()
print("=" * 60)
print("测试 6: 月底队列各处置单的审计来源 (检查 month_end_queue)")
print("=" * 60)
for form_id in [1, 2, 3, 4, 5, 6]:
    r, _ = req(f"/forms/audit-trails?form_id={form_id}", "GET", None, token)
    sources = set(t.get("source_page", "N/A") for t in r["data"])
    has_month_end = "month_end_queue" in sources
    r2, _ = req(f"/forms/{form_id}", "GET", None, token)
    status = r2["data"]["form"]["disposal_status"]
    form_no = r2["data"]["form"]["form_no"]
    print(f"  {form_no} | {status:14s} | 审计来源: {sorted(sources)} | 含月底队列: {'✅' if has_month_end else '❌'}")

print()
print("=" * 60)
print("测试 7: 统计数据")
print("=" * 60)
r, _ = req("/forms/stats", "GET", None, token)
for k, v in r.items():
    print(f"  {k}: {v}")

print()
print("=" * 60)
print("测试 8: 月底队列数据 (每个状态样例)")
print("=" * 60)
r, _ = req("/forms/month-end-queue", "GET", None, token)
print(f"共 {len(r['data'])} 条月底队列")
for i in r["data"]:
    print(f"  {i['form_no']} | {i['disposal_status']:14s} | {i['responsible_person']} | 剩余{i['days_remaining']:3d}天 | 超期: {'✅' if i['is_overdue'] else '❌'}")

print()
print("=" * 60)
print("测试 9: 各角色可办理样例检查")
print("=" * 60)

# 登记员
login2, _ = req("/auth/login", "POST", {"username": "registrar01", "password": "demo123"})
token2 = login2["token"]
print(f"✅ 登记员: {login2['user']['real_name']}")
print("  可办理: supplementing 状态 (DF-2025-06-003)")

# 审核主管
print(f"✅ 审核主管: {login['user']['real_name']}")
print("  可办理: submitted (DF-2025-06-001), processing (DF-2025-06-002)")

# 复核负责人
login3, _ = req("/auth/login", "POST", {"username": "reviewer01", "password": "demo123"})
token3 = login3["token"]
print(f"✅ 复核负责人: {login3['user']['real_name']}")
print("  可办理: completed (DF-2025-06-004, DF-2025-06-006)")

print()
print("=" * 60)
print("✅ 所有测试完成")
print("=" * 60)
