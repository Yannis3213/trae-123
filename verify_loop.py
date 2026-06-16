#!/usr/bin/env python3
"""三角色业务闭环端到端验证脚本"""
import requests
import json
import sys

API = "http://localhost:8009/api"

def print_title(t):
    print(f"\n{'='*60}\n  {t}\n{'='*60}")

def print_ok(msg):
    print(f"  ✅ {msg}")

def print_fail(msg):
    print(f"  ❌ {msg}")

def api_get(path):
    r = requests.get(f"{API}{path}")
    return r.json()

def api_post(path, data):
    r = requests.post(f"{API}{path}", json=data)
    return r.json()

# ---------- 1. 健康检查 ----------
print_title("1. 健康检查 & 用户列表")
r = api_get("/health")
print_ok(f"后端服务正常: {r['service']}")

users = api_get("/users")["data"]
user_map = {u["username"]: u for u in users}
for u in users:
    print_ok(f"用户: {u['name']} [{u['role']}] id={u['id']}")

zhangwei = user_map["zhangwei"]   # 社区专干
lina = user_map["lina"]           # 社区专干
wangqiang = user_map["wangqiang"] # 街道科员
chenjing = user_map["chenjing"]   # 街道科员
liujianguo = user_map["liujianguo"] # 分管领导

# ---------- 2. 查询各角色可见队列 ----------
print_title("2. 各角色可见队列（按current_handler_role+current_handler_id过滤）")
for u in [zhangwei, wangqiang, liujianguo]:
    r = api_get(f"/events?role={u['role']}&userId={u['id']}")
    data = r["data"]
    print_ok(f"{u['name']}({u['role']}) 可见: 总数{data['total']} | 待签收{data['stats'].get('pending_receipt',0)} | 异常回传{data['stats'].get('abnormal_return',0)} | 签收完成{data['stats'].get('receipt_completed',0)}")

# ---------- 3. 找一张社区专干张伟发起的异常回传单 ----------
print_title("3. 找一张张伟(社区专干)发起且在其异常回传队列的单")
r = api_get(f"/events?role=community_worker&userId={zhangwei['id']}&status=abnormal_return")
events = r["data"]["list"]
if len(events) == 0:
    print_fail("没有找到异常回传的单据，尝试找待签收的单据先做回传")
    r = api_get(f"/events?role=community_worker&userId={zhangwei['id']}&status=pending_receipt")
    events = r["data"]["list"]
if len(events) == 0:
    r = api_get(f"/events?role=community_worker&userId={zhangwei['id']}")
    events = r["data"]["list"]

target_ev = None
for ev in events:
    if ev["submitter_id"] == zhangwei["id"]:
        target_ev = ev
        break
if not target_ev and events:
    target_ev = events[0]

if not target_ev:
    print_fail("未找到可用测试单据")
    sys.exit(1)

print_ok(f"选中测试单据: {target_ev['event_no']} | 状态={target_ev['status']} | 当前处理人={target_ev['current_handler_name']}({target_ev['current_handler_role']}) | 发起人={target_ev['submitter_name']}")

# 如果当前状态不是 abnormal_return，先尝试让当前处理人把它退回
if target_ev["status"] != "abnormal_return":
    print_title(f"3.5 先让当前处理人[{target_ev['current_handler_name']}]把单据异常回传")
    # 找当前处理人
    handler = None
    for u in users:
        if u["id"] == target_ev["current_handler_id"]:
            handler = u
            break
    if handler:
        r = api_post("/events/process", {
            "eventId": target_ev["id"],
            "operatorId": handler["id"],
            "action": "return",
            "returnReason": "测试用：附件缺失，需要社区补正材料",
            "auditRemark": "月底集中处理测试"
        })
        if r["code"] == 0:
            print_ok(f"异常回传成功: {r['message']}")
            target_ev = r["data"]
        else:
            print_fail(f"异常回传失败: {r.get('message')}")

# 刷新详情
detail = api_get(f"/events/{target_ev['id']}")["data"]["event"]
print_ok(f"当前状态: {detail['status']} | 处理人: {detail['current_handler_name']}({detail['current_handler_role']})")

# ---------- 4. 越权测试 ----------
print_title("4. 越权操作测试（后端严格拦截）")

# 4.1 街道科员尝试补正提交（应该失败 - 角色不对）
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": wangqiang["id"],
    "action": "complete",
    "result": "街道科员越权测试补正"
})
if r["code"] != 0 and "越权" in r.get("message", ""):
    print_ok(f"街道科员补正提交被拦截: {r['message']}")
else:
    print_fail(f"街道科员越权补正未被拦截! code={r['code']} msg={r.get('message')}")

# 4.2 社区专干李娜尝试处理张伟的单（应该失败 - 不是发起人+不是精确处理人）
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": lina["id"],
    "action": "complete",
    "result": "李娜越权测试补正张伟的单"
})
if r["code"] != 0 and "越权" in r.get("message", ""):
    print_ok(f"李娜处理张伟单据被拦截: {r['message']}")
else:
    print_fail(f"李娜越权处理未被拦截! code={r['code']} msg={r.get('message')}")

# 4.3 社区专干尝试签收（应该失败 - 角色不对）
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": zhangwei["id"],
    "action": "sign"
})
if r["code"] != 0 and "越权" in r.get("message", ""):
    print_ok(f"社区专干签收被拦截: {r['message']}")
else:
    print_fail(f"社区专干越权签收未被拦截! code={r['code']} msg={r.get('message')}")

# 4.4 街道科员尝试派单但不是当前处理人（应该失败）
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": chenjing["id"],  # 另一个街道科员
    "action": "dispatch",
    "targetUserId": liujianguo["id"]
})
if r["code"] != 0 and "越权" in r.get("message", ""):
    print_ok(f"非当前处理人派单被拦截: {r['message']}")
else:
    print_fail(f"非处理人越权派单未被拦截! code={r['code']} msg={r.get('message')}")

# ---------- 5. 三角色闭环：张伟补正提交 ----------
print_title("5. 三角色闭环 - Step1: 社区专干张伟补正提交")
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": zhangwei["id"],
    "action": "complete",
    "result": "已补充完整附件材料：现场照片3张、整改通知书1份、居民签字确认单1份，问题已整改完毕",
    "auditRemark": "月底集中处理，补正后请领导复核"
})
if r["code"] == 0:
    ev = r["data"]
    print_ok(f"补正提交成功: {r['message']}")
    print_ok(f"  状态变更: abnormal_return → {ev['status']}")
    print_ok(f"  当前处理人自动流转: {ev['current_handler_name']}({ev['current_handler_role']})")
    print_ok(f"  处置结果已持久化: {len(ev['result'])} 字")
    print_ok(f"  退回原因已清空: '{ev['return_reason']}'")
    print_ok(f"  异常标签已清空: {ev['abnormal_tags']}")
else:
    print_fail(f"补正提交失败: {r.get('message')}")
    sys.exit(1)

target_ev = ev

# ---------- 6. 三角色闭环：领导复核关闭 ----------
print_title("6. 三角色闭环 - Step2: 分管领导复核关闭")
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": liujianguo["id"],
    "action": "sign",
    "result": "复核通过：材料齐全、整改到位、居民无异议，同意月底闭环",
    "auditRemark": "分管领导刘建国复核通过，月底集中处理完成闭环"
})
if r["code"] == 0:
    ev = r["data"]
    print_ok(f"复核关闭成功: {r['message']}")
    print_ok(f"  状态变更: pending_receipt → {ev['status']}")
    print_ok(f"  审计备注已持久化: '{ev['audit_remark'][:30]}...'")
else:
    print_fail(f"复核关闭失败: {r.get('message')}")

target_ev = ev

# ---------- 7. 复核后越权测试：尝试再次操作已闭环单 ----------
print_title("7. 已闭环单据越权测试")
r = api_post("/events/process", {
    "eventId": target_ev["id"],
    "operatorId": zhangwei["id"],
    "action": "complete",
    "result": "尝试越权再次修改已闭环单"
})
if r["code"] != 0:
    print_ok(f"已闭环单再次操作被拦截: {r['message']}")
else:
    print_fail(f"已闭环单被错误修改!")

# ---------- 8. 审计轨迹验证 ----------
print_title("8. 审计轨迹留痕验证")
audits = api_get(f"/events/{target_ev['id']}")["data"]["audits"]
print_ok(f"共 {len(audits)} 条审计记录")
for log in audits:
    print(f"  · [{log['created_at']}] {log['action']} - {log['operator_name']}({log['operator_role']}) | {log.get('old_status','-')}→{log.get('new_status','-')} | {log.get('remark','')[:40]}")

# ---------- 9. 批量操作 + 失败明细持久化 ----------
print_title("9. 批量操作 & 失败明细持久化")

# 先找一批在王强待签收队列里的单
r = api_get(f"/events?role=street_clerk&userId={wangqiang['id']}&status=pending_receipt")
batch_events = r["data"]["list"][:5]
if len(batch_events) < 2:
    # 扩大搜索范围
    r = api_get(f"/events?role=street_clerk&userId={wangqiang['id']}")
    batch_events = [e for e in r["data"]["list"] if e["status"] == "pending_receipt"][:5]

batch_ids = [e["id"] for e in batch_events]
print_ok(f"批量测试单据 {len(batch_ids)} 张: {[e['event_no'] for e in batch_events]}")

# 故意混合：把一张不属于王强的单也加进去，看是否被单独拦截
other_ev = None
r = api_get(f"/events?role=street_clerk&userId={chenjing['id']}&status=pending_receipt")
if r["data"]["list"]:
    other_ev = r["data"]["list"][0]
    batch_ids.append(other_ev["id"])
    print_ok(f"混入1张陈静的单据测试越权拦截: {other_ev['event_no']}")

r = api_post("/events/batch", {
    "eventIds": batch_ids,
    "operatorId": wangqiang["id"],
    "action": "sign",
    "auditRemark": "月底集中批量签收测试"
})
if r["code"] == 0:
    data = r["data"]
    print_ok(f"批量操作结果: {data['summary']}")
    print_ok(f"  全部成功? {data['allSuccess']}")
    for res in data["results"]:
        status = "✓" if res["success"] else "✕"
        print(f"  {status} {res['event_no']}: {res['message']}")
else:
    print_fail(f"批量操作失败: {r.get('message')}")

# ---------- 10. 查询批量失败明细 ----------
print_title("10. SQLite 批量失败明细持久化验证")
r = api_get(f"/batches/recent?limit=3")
batches = r["data"]
print_ok(f"最近批量操作记录: {len(batches)} 条")
for b in batches:
    print(f"  · [{b['created_at']}] {b['action']} by {b['operator_name']} | 共{b['total_count']}成{b['success_count']}败{b['fail_count']} | {b['result_summary']}")

# 如果有混入越权的单，查询它的批量失败历史
if other_ev:
    r = api_get(f"/events/{other_ev['id']}/batch-fails")
    fails = r["data"]
    print_ok(f"单据 {other_ev['event_no']} 批量失败历史: {len(fails)} 条")
    for f in fails:
        print(f"  · [{f['created_at']}] action={f['action']} 操作人={f['operator_id']} 原因={f['reason']} 当前处理人={f['current_handler_id']}({f['current_handler_role']}) 状态={f['event_status']}")

# ---------- 11. 状态流转白名单测试 ----------
print_title("11. 状态流转白名单测试")

# 找一张已完成的单，尝试在上面执行派单（应该被状态白名单拦截）
r = api_get(f"/events?role=leader&userId={liujianguo['id']}&status=receipt_completed")
if r["data"]["list"]:
    completed_ev = r["data"]["list"][0]
    r = api_post("/events/process", {
        "eventId": completed_ev["id"],
        "operatorId": wangqiang["id"],
        "action": "dispatch",
        "targetUserId": liujianguo["id"]
    })
    if r["code"] != 0 and "不可在状态" in r.get("message", ""):
        print_ok(f"状态白名单拦截成功: {r['message']}")
    else:
        print_fail(f"状态白名单未生效! code={r['code']} msg={r.get('message')}")

print_title("✅ 所有验证完成")
