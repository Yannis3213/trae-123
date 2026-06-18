#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
链路修复验证脚本：
1. 后端从Token解析用户，body/query伪造角色无效
2. 越权即使body里写审批科员也会被拦截
3. 批量导入、状态流转、异常、审计都用真实登录用户持久化
4. failed_count 正确持久化到批次表
"""
import requests
import json
import sys

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8005/api"

def login(u, p):
    r = requests.post(f"{BASE}/login", json={"username": u, "password": p})
    assert r.status_code == 200, f"登录失败: {r.text}"
    return r.json()["token"], r.json()["user"]

def h(t):
    return {"Authorization": f"Bearer {t}"}

print("=" * 70)
print("  政务投诉单链路修复 - 完整验证")
print("=" * 70)

# 1. 登录窗口受理员、审批科员、大厅负责人各一个
clerk_t, clerk_u = login("clerk01", "clerk01")
approval_t, approval_u = login("approval01", "approval01")
leader_t, leader_u = login("leader01", "leader01")
print(f"\n[1/6] 三角色登录成功:")
print(f"  窗口: {clerk_u['real_name']} ({clerk_u['role_name']})")
print(f"  审批: {approval_u['real_name']} ({approval_u['role_name']})")
print(f"  负责: {leader_u['real_name']} ({leader_u['role_name']})")

# 2. transitions 接口不依赖 query.role，自动用登录用户角色
print(f"\n[2/6] 验证 transitions 自动从Token解析角色（不传query.role）")
# 先找一个待确认状态的单子
r = requests.get(f"{BASE}/complaints", headers=h(clerk_t), params={"status": "待确认"})
cid_pending = r.json()["list"][0]["id"]
comp_no = r.json()["list"][0]["complaint_no"]
# 窗口受理员视角：不传 role 参数
r2 = requests.get(f"{BASE}/complaints/{cid_pending}/transitions", headers=h(clerk_t))
assert r2.status_code == 200, f"transitions失败: {r2.text}"
t_clerk = r2.json()
assert t_clerk["role"] == "window_clerk", f"角色应为 window_clerk 实际 {t_clerk['role']}"
assert t_clerk["role_name"] == clerk_u["role_name"], f"姓名应为 窗口受理员 实际 {t_clerk['role_name']}"
print(f"  ✅ 不传query.role，自动解析为登录用户：{t_clerk['role_name']}")
print(f"     可用动作: {len(t_clerk['transitions'])} 个 -> {[t['action'] for t in t_clerk['transitions']]}")

# 审批科员视角
r3 = requests.get(f"{BASE}/complaints/{cid_pending}/transitions", headers=h(approval_t))
t_appr = r3.json()
assert t_appr["role"] == "approval_clerk", f"角色应为 approval_clerk 实际 {t_appr['role']}"
print(f"  ✅ 审批科员视角：{len(t_appr['transitions'])} 个动作")

# 3. 越权验证：窗口受理员尝试做大厅负责人才能做的动作，即使body里写hall_leader也拦截
print(f"\n[3/6] 验证越权保护：伪造body角色无效")
# 窗口受理员尝试 已复查→已销项（只能负责人做），但先流转到已复查
# 先让这个单变成 已复查 状态：用审批科员先变成 异常，再负责人变成 已复查
# 直接找一个已存在的异常单
r = requests.get(f"{BASE}/complaints", headers=h(leader_t), params={"status": "异常"})
cid_exception = r.json()["list"][0]["id"]

# 先负责人推进：异常 → 已复查（合法）
trans = requests.get(f"{BASE}/complaints/{cid_exception}/transitions", headers=h(leader_t)).json()
legal = [t for t in trans["transitions"] if t["to_status"] == "已复查"][0]
r = requests.patch(f"{BASE}/complaints/{cid_exception}/status", headers=h(leader_t), json={
    "from_status": legal["from_status"],
    "target_status": legal["to_status"],
    "action": legal["action"],
    "operator": leader_u["real_name"],
    "operator_role": leader_u["role"],
})
assert r.status_code == 200, f"负责人推进失败: {r.text}"
print(f"  ✅ 负责人合法流转 异常→已复查 成功")

# 现在这个单是 已复查，窗口受理员伪造 operator_role=hall_leader 尝试 已复查→已销项
trans = requests.get(f"{BASE}/complaints/{cid_exception}/transitions", headers=h(leader_t)).json()
action = [t for t in trans["transitions"] if t["to_status"] == "已销项"][0]

r_forge = requests.patch(f"{BASE}/complaints/{cid_exception}/status", headers=h(clerk_t), json={
    "from_status": "已复查",
    "target_status": "已销项",
    "action": action["action"],
    "operator": "王建国",           # 伪造
    "operator_role": "hall_leader",  # 伪造
})
assert r_forge.status_code == 403, f"越权伪造应该被拦截，实际 {r_forge.status_code}: {r_forge.text}"
print(f"  ✅ 伪造body角色=hall_leader被拦截 (403)：{r_forge.json()['error']}")

# 4. 真实用户持久化：窗口推进 待确认→办理中，处理记录operator必须是 张敏
print(f"\n[4/6] 验证真实用户持久化：处理记录、审计备注用真实登录用户")
trans = requests.get(f"{BASE}/complaints/{cid_pending}/transitions", headers=h(clerk_t)).json()
act = [t for t in trans["transitions"] if t["to_status"] == "办理中"][0]
r = requests.patch(f"{BASE}/complaints/{cid_pending}/status", headers=h(clerk_t), json={
    "from_status": act["from_status"],
    "target_status": act["to_status"],
    "action": act["action"],
    # 故意不传 operator/operator_role，或者传假的
    "operator": "假名字",
    "operator_role": "假角色",
    "remark": "测试真实用户覆盖",
})
assert r.status_code == 200, f"流转失败: {r.text}"

# 查处理记录最新一条
detail = requests.get(f"{BASE}/complaints/{cid_pending}", headers=h(clerk_t)).json()
latest = detail["process_records"][-1]
assert latest["operator"] == clerk_u["real_name"], f"处理记录operator应为{clerk_u['real_name']} 实际 {latest['operator']}"
assert latest["operator_role"] == clerk_u["role"], f"处理记录role应为{clerk_u['role']} 实际 {latest['operator_role']}"
print(f"  ✅ 处理记录：body伪造的operator/role被覆盖为 {latest['operator']}({latest['operator_role']})")

# 审计备注最新一条
if detail["audit_remarks"]:
    audit = detail["audit_remarks"][-1]
    print(f"  ✅ 审计备注：auditor={audit.get('auditor')} auditor_role={audit.get('auditor_role')}")

# 5. 批量导入：import_user、process_records.operator 是真实登录用户 + failed_count持久化
print(f"\n[5/6] 验证批量导入真实用户 + failed_count持久化")
records = [
    {
        "complaint_no": f"TS-REAL-{__import__('time').time_ns()}",
        "title": "新单成功",
        "content": "这是一条正常的新单",
        "business_line": "群众投诉",
        "source": "12345热线",
    },
    {
        "complaint_no": "",
        "title": "缺失单号",
        "content": "这条应该失败",
        "business_line": "群众投诉",
        "source": "12345热线",
    },
    {
        "complaint_no": f"TS-REAL2-{__import__('time').time_ns()}",
        "title": "",
        "content": "缺标题",
        "business_line": "群众投诉",
        "source": "12345热线",
    }
]
result = requests.post(f"{BASE}/complaints/import", headers=h(approval_t), json=records).json()
print(f"  ✅ 批次号: {result['batch_no']}")
print(f"     成功={result['success_count']} 失败={result['failed_count']} 总数={result['total_count']}")
assert result["success_count"] == 1, f"成功数应为1"
assert result["failed_count"] == 2, f"失败数应为2"

# 查批次列表，验证 import_user 是 李刚（审批科员）
batches = requests.get(f"{BASE}/batches", headers=h(approval_t)).json()
this_batch = [b for b in batches if b["batch_no"] == result["batch_no"]][0]
assert this_batch["import_user"] == approval_u["real_name"], f"批次import_user应为{approval_u['real_name']} 实际 {this_batch['import_user']}"
assert "failed_count" in this_batch, f"批次表缺failed_count字段"
assert this_batch["failed_count"] == 2, f"批次failed_count应为2 实际 {this_batch.get('failed_count')}"
print(f"  ✅ 批次import_user={this_batch['import_user']}（真实登录用户）")
print(f"  ✅ 批次failed_count={this_batch['failed_count']}（持久化到DB）")

# 验证新成功单的 process_records.operator 是 李刚
new_comp_no = [r["complaint_no"] for r in result["details"] if r["status"] == "成功"][0]
new_list = requests.get(f"{BASE}/complaints", headers=h(approval_t), params={"keyword": new_comp_no}).json()
new_cid = new_list["list"][0]["id"]
new_detail = requests.get(f"{BASE}/complaints/{new_cid}", headers=h(approval_t)).json()
proc_op = new_detail["process_records"][-1]["operator"]
assert proc_op == approval_u["real_name"], f"批量导入处理记录operator应为{approval_u['real_name']} 实际 {proc_op}"
print(f"  ✅ 新单处理记录 operator={proc_op}（真实登录用户）")
if new_detail["audit_remarks"]:
    a = new_detail["audit_remarks"][-1]
    print(f"  ✅ 审计备注 auditor={a.get('auditor')}")

# 6. 无Token访问应该被拦截
print(f"\n[6/6] 验证无Token访问保护")
paths = [
    ("GET", "/complaints", None),
    ("GET", "/complaints/1", None),
    ("GET", "/complaints/1/transitions", None),
    ("PATCH", "/complaints/1/status", {}),
    ("POST", "/complaints/import", []),
    ("GET", "/batches", None),
    ("GET", "/stats", None),
]
for method, path, body in paths:
    if method == "GET":
        r = requests.get(f"{BASE}{path}")
    elif method == "POST":
        r = requests.post(f"{BASE}{path}", json=body)
    else:
        r = requests.patch(f"{BASE}{path}", json=body)
    assert r.status_code == 401, f"{method} {path} 应返回401 实际{r.status_code}"
    print(f"  ✅ {method} {path:35s} -> 401 (已拦截)")

print("\n" + "=" * 70)
print("  🎉 全部 6 项验证通过！链路修复完成")
print("=" * 70)
print("""
  核心修复：
  1. Token 携带 userID，中间件解析真实用户 → context
  2. transitions/status/batchImport 均从 context 取用户，body/query 伪造无效
  3. 处理记录、审计备注、异常原因 均用真实用户角色持久化
  4. import_batches 表新增 failed_count 字段，持久化失败数
  5. 越权操作即使伪造 body 中的 operator_role 也会被拦截
  6. 除登录外所有接口必须鉴权（stats 也需要登录）
""")
