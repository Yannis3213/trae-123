#!/usr/bin/env python3
"""第五轮端到端验证：办理契约端到端一致"""
import json, requests, sys

BASE = "http://localhost:8005/api"
PASS = 0
FAIL = 0
def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"✅ {name}")
    else:
        FAIL += 1
        print(f"❌ {name}  {detail}")

# 1 登录三个角色
s = requests.Session()
tokens = {}
for u, p in [("clerk01","clerk01"),("approval01","approval01"),("leader01","leader01")]:
    r = s.post(f"{BASE}/login", json={"username":u,"password":p})
    tokens[u] = r.json()["token"]
    check(f"登录成功 {u}", r.status_code==200 and tokens[u])

def H(u): return {"Authorization": f"Bearer {tokens[u]}"}

# 2 transitions: 无 role 参数，返回当前登录角色、可用动作、状态冲突提示、服务端用户真实姓名
for u, expected_role, expected_realname, expected_rolename in [
    ("clerk01", "window_clerk", "张敏", "窗口受理员"),
    ("approval01", "approval_clerk", "李刚", "审批科员"),
    ("leader01", "hall_leader", "王建国", "大厅负责人"),
]:
    r = s.get(f"{BASE}/complaints/1/transitions", headers=H(u))
    # 故意不传 role 参数，服务端从 token 解析
    check(f"transitions 返回 200({u})", r.status_code==200, r.text[:200])
    d = r.json()
    check(f"transitions.role=={expected_role}({u})", d.get("role")==expected_role, str(d.get("role")))
    check(f"transitions.role_name=={expected_rolename}({u})", d.get("role_name")==expected_rolename, str(d.get("role_name")))
    check(f"transitions.user_real_name=={expected_realname}({u})", d.get("user_real_name")==expected_realname, str(d.get("user_real_name")))
    check(f"transitions.conflict_hint 存在({u})", bool(d.get("conflict_hint")) and "当前投诉单状态为" in d["conflict_hint"], str(d.get("conflict_hint")))
    check(f"transitions.current_status 存在({u})", bool(d.get("current_status")))
    check(f"transitions.transitions 是数组({u})", isinstance(d.get("transitions"), list))
    # 角色权限匹配：窗口受理员在待确认/办理中才有权限
    if d.get("current_status") in ("待确认", "办理中") and u == "clerk01":
        check(f"transitions: clerk01 在待确认/办理中确实有可用动作({u})", len(d.get("transitions")) > 0)

# 3 status 接口：不传 operator/operator_role，服务端统一用 token 用户
# 选一个待确认的投诉单推进
import sqlite3
conn = sqlite3.connect("/Users/echo/Desktop/zqzl/yannis3213/trae-123-5/data/gov_complaint.db")
cur = conn.cursor()
cur.execute("SELECT id, complaint_no, status FROM complaints WHERE status = '待确认' LIMIT 1")
row = cur.fetchone()
assert row, "需至少有1条待确认的投诉单"
cid, cno, cur_status = row
print(f"选用投诉单: id={cid} no={cno} status={cur_status}")

before = {}
for tbl in ("process_records", "audit_remarks", "exception_reasons"):
    cur.execute(f"SELECT COUNT(*) FROM {tbl} WHERE complaint_id=?", (cid,))
    before[tbl] = cur.fetchone()[0]

r = s.patch(f"{BASE}/complaints/{cid}/status", headers=H("clerk01"),
    json={"from_status": cur_status, "target_status": "办理中", "action": "受理确认",
          "remark": "第五轮端到端验证推进-窗口受理员确认"})
check(f"status 推进 返回200(clerk01, 无operator字段)", r.status_code==200, r.text[:300])

after = {}
for tbl in ("process_records", "audit_remarks", "exception_reasons"):
    cur.execute(f"SELECT COUNT(*) FROM {tbl} WHERE complaint_id=?", (cid,))
    after[tbl] = cur.fetchone()[0]
check("process_records +1", after["process_records"] == before["process_records"] + 1)

cur.execute("SELECT operator, operator_role, remark FROM process_records WHERE complaint_id=? ORDER BY id DESC LIMIT 1", (cid,))
op, op_role, remark = cur.fetchone()
check("处理记录 operator 是张敏(来自Token, 非body传)", op == "张敏", op)
check("处理记录 operator_role 是 window_clerk(来自Token)", op_role == "window_clerk", op_role)
check("处理记录 remark 正确", "第五轮端到端验证推进" in (remark or ""), remark)

# 4 状态推进后刷新：调用详情页看 process_records/audit_remarks/exception_reasons 数量与DB一致
r = s.get(f"{BASE}/complaints/{cid}", headers=H("clerk01"))
d = r.json()
check(f"详情页返回200", r.status_code == 200)
check("详情页 process_records 数量与DB一致", len(d.get("process_records",[])) == after["process_records"],
    f"前端{len(d.get('process_records',[]))} vs DB {after['process_records']}")
check("详情页 audit_remarks 数量与DB一致", len(d.get("audit_remarks",[])) == after["audit_remarks"])
check("详情页 exception_reasons 数量与DB一致", len(d.get("exception_reasons",[])) == after["exception_reasons"])
check("详情页 complaint.status == 办理中(最新)", d["complaint"]["status"] == "办理中", d["complaint"]["status"])

# 4 409 状态冲突验证：再次推 from_status=待确认，已经变成办理中了，应报冲突
r2 = s.patch(f"{BASE}/complaints/{cid}/status", headers=H("clerk01"),
    json={"from_status": "待确认", "target_status": "办理中", "action": "受理确认", "remark": "验证冲突"})
check(f"重复推进 返回409冲突", r2.status_code == 409, r2.text[:200])

# 越权验证：approval01（李刚）在办理中 想做 受理确认（window_clerk动作）
r3 = s.patch(f"{BASE}/complaints/{cid}/status", headers=H("approval01"),
    json={"from_status": "办理中", "target_status": "待确认", "action": "受理确认", "remark": "越权尝试"})
check(f"approval01 越权执行受理确认 返回403", r3.status_code == 403, r3.text[:200])

# 6 批次台账：五项数量口径一致 + 失败/差异/重复拦截均有演示记录
cur.execute("SELECT batch_no, total_count, success_count, duplicate_count, diff_count, failed_count FROM import_batches ORDER BY batch_no")
batches = cur.fetchall()
expected_counts = {
    "BATCH-2026-0615-001": (4, 0, 0, 0),
    "BATCH-2026-0615-002": (3, 0, 0, 0),
    "BATCH-2026-0617-001": (3, 0, 0, 0),
    "BATCH-2026-0618-001": (1, 1, 0),
    "BATCH-2026-0619-001": (1, 0, 1),
}
for b in batches:
    bno, tot, scc, dup, df, fd = b
    calc = scc + dup + df + fd
    check(f"批次 {bno}: total={tot}=success+duplicate+diff+failed={calc}", tot == calc,
        f"{tot}!={calc}  ({scc}+{dup}+{df}+{fd})")
    if bno in expected_counts:
        exp = expected_counts[bno]
        actual = (dup, df, fd) if len(exp)==3 else (scc, dup, df, fd)
        exp_display = f"success={exp[0]}" if len(exp)==4 else f"dup={exp[0]} diff={exp[1]} failed={exp[2]}"
        check(f"批次 {bno}: {exp_display}", actual == exp,
            f"实际 {actual}")

# 6.1 有演示失败 (failed_count >= 1)
any_failed = any(b[5] > 0 for b in batches)
check("演示批次中存在 failed_count>0（失败拦截）", any_failed, str(batches))
any_dup = any(b[3] > 0 for b in batches)
check("演示批次中存在 duplicate_count>0（重复拦截）", any_dup)
any_diff = any(b[4] > 0 for b in batches)
check("演示批次中存在 diff_count>0（差异拦截）", any_diff)

# 6.2 审计备注中存在失败/差异/重复拦截 关联记录
cur.execute("SELECT COUNT(*) FROM audit_remarks WHERE audit_content LIKE '%【批次重复拦截%'")
dup_audit = cur.fetchone()[0]
check("审计备注 含 【批次重复拦截】 条目 >= 2", dup_audit >= 2, f"{dup_audit}")
cur.execute("SELECT COUNT(*) FROM audit_remarks WHERE audit_content LIKE '%【批次差异告警%'")
diff_audit = cur.fetchone()[0]
check("审计备注 含 【批次差异告警】 条目 >= 1", diff_audit >= 1, f"{diff_audit}")
cur.execute("SELECT COUNT(*) FROM audit_remarks WHERE audit_content LIKE '%【批次失败记录%'")
fail_audit = cur.fetchone()[0]
check("审计备注 含 【批次失败记录】 条目 >= 1", fail_audit >= 1, f"{fail_audit}")

# 6.3 审计备注 关联到具体投诉单（批次明细中真实存在的 cid）
cur.execute("SELECT complaint_id FROM audit_remarks WHERE audit_content LIKE '%【批次差异告警%' LIMIT 1")
diff_cid_row = cur.fetchone()
if diff_cid_row:
    diff_cid = diff_cid_row[0]
    cur.execute("SELECT complaint_no, batch_no FROM complaints WHERE id=?", (diff_cid,))
    c = cur.fetchone()
    check(f"差异告警审计备注 关联到存在的投诉单(id={diff_cid} no={c[0]} batch={c[1]})", c is not None)

cur.execute("SELECT complaint_id FROM audit_remarks WHERE audit_content LIKE '%【批次失败记录%' LIMIT 1")
fail_cid_row = cur.fetchone()
if fail_cid_row:
    fail_cid = fail_cid_row[0]
    cur.execute("SELECT complaint_no, batch_no FROM complaints WHERE id=?", (fail_cid,))
    c = cur.fetchone()
    check(f"失败记录审计备注 关联到存在的投诉单(id={fail_cid} no={c[0]} batch={c[1]})", c is not None)

conn.close()

# 汇总
print(f"\n===== 结果: {PASS} 通过 / {PASS+FAIL} 项 =====")
if FAIL:
    print(f"{FAIL} 项未通过，请查看日志！")
    sys.exit(1)
else:
    print("🎉 第五轮「办理契约端到端一致」全部验证通过！")
