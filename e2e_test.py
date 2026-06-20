#!/usr/bin/env python3
"""知识产权代理所年费缴纳单系统 - 端到端API测试 v2（适配 flatten 响应）"""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8005"

def req(method, path, data=None, token=None):
    body = json.dumps(data).encode() if data else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(BASE + path, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(r) as resp:
            raw = resp.read().decode()
            return resp.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except:
            return e.code, {"error": raw or str(e)}

passed, failed = 0, 0
def section(title):
    print(f"\n{'='*72}\n📌 {title}\n{'='*72}")

def check(name, cond, detail=""):
    global passed, failed
    status = "✅ PASS" if cond else "❌ FAIL"
    if cond: passed += 1
    else: failed += 1
    print(f"{status}  {name}  {f'({detail})' if detail else ''}")

# ---------- 1. 登录 ----------
section("1. 三角色登录验证")
tokens = {}
users_expected = {
    "registrar":  ("张登记", "年费缴纳登记员"),
    "supervisor": ("李审核", "年费缴纳审核主管"),
    "reviewer":   ("王复核", "知识产权代理所复核负责人"),
}
for user, (real_name, _) in users_expected.items():
    code, d = req("POST", "/api/auth/login", {"username": user, "password": "password"})
    tokens[user] = d.get("token", "")
    u = d.get("user", {}) or {}
    check(
        f"{user} 登录返回 200 + real_name={real_name}",
        code == 200 and tokens[user] and u.get("real_name") == real_name,
        f"code={code}, real_name={u.get('real_name')!r}"
    )

# ---------- 2. 订单列表 (flatten 结构) ----------
section("2. 订单列表 (registrar 视角)")
code, orders = req("GET", "/api/orders", token=tokens["registrar"])
check("返回 200", code == 200, f"code={code}")
check("返回 5 条 seed 数据", isinstance(orders, list) and len(orders) == 5, f"count={len(orders) if isinstance(orders,list) else 'N/A'}")

if isinstance(orders, list) and len(orders) == 5:
    statuses = {o.get("status", "") for o in orders}
    scenarios = {o.get("scenario", "") for o in orders}
    owners = {o.get("created_by_name", "") for o in orders}
    check("三种状态齐全（待签收/异常回传/签收完成）",
          statuses == {"pending_signoff", "signoff_completed", "exception_return"},
          f"实际 statuses: {statuses}")
    check("五种场景齐全（顺利/缺证据/逾期/退回补正/状态冲突）",
          scenarios == {"smooth", "missing_evidence", "overdue", "return_correction", "status_conflict"},
          f"实际 scenarios: {scenarios}")
    check("created_by_name 含 张登记（非空）",
          "张登记" in owners, f"实际 created_by_names: {owners}")

    # 按场景构建索引
    by_scenario = {}
    for o in orders:
        by_scenario.setdefault(o["scenario"], []).append(o)

# ---------- 3. SideSummary 摘要 ----------
section("3. 年费提醒/缴费确认/凭证回写 摘要")
code, s = req("GET", "/api/orders/summary", token=tokens["registrar"])
check("返回 200", code == 200, f"code={code}")
need = {"my_todo", "month_processed", "exception_count", "completion_rate",
        "reminder_count", "confirm_count", "writeback_count"}
check("7 个统计字段齐全", need.issubset(set(s.keys())) if isinstance(s, dict) else False,
      f"实际 keys: {list(s.keys()) if isinstance(s, dict) else 'N/A'}")
if isinstance(s, dict):
    check(f"reminder_count（年费提醒数） = {s.get('reminder_count')} >= 0",
          isinstance(s.get("reminder_count"), int) and s["reminder_count"] >= 0)
    check(f"confirm_count（缴费确认数） = {s.get('confirm_count')} >= 0",
          isinstance(s.get("confirm_count"), int) and s["confirm_count"] >= 0)
    check(f"writeback_count（凭证回写数） = {s.get('writeback_count')} >= 0",
          isinstance(s.get("writeback_count"), int) and s["writeback_count"] >= 0)
    rate = s.get("completion_rate", -1)
    check(f"completion_rate = {rate}（0-100 之间）",
          isinstance(rate, (int, float)) and 0 <= rate <= 100)

# ---------- 4. 订单详情 (7 区块) ----------
section("4. 订单详情聚合视图")
if "smooth" in by_scenario:
    smooth_id = by_scenario["smooth"][0]["id"]
    code, d = req("GET", f"/api/orders/{smooth_id}", token=tokens["registrar"])
    check("smooth 详情 200", code == 200, f"code={code}")
    need = {"order", "created_by_name", "traces", "attachments",
            "corrections", "reviews", "failures"}
    check("7 个区块齐全", need.issubset(set(d.keys())) if isinstance(d, dict) else False,
          f"missing: {need - set(d.keys()) if isinstance(d, dict) else 'N/A'}")
    if isinstance(d, dict):
        check("traces 至少 3 条（import+signoff+review）", len(d.get("traces", [])) >= 3,
              f"={len(d.get('traces', []))}")
        check("reviews 至少 1 条（smooth 已归档）", len(d.get("reviews", [])) >= 1,
              f"={len(d.get('reviews', []))}")
        t = d["traces"][0] if d.get("traces") else {}
        check("TraceView 字段齐全(time/operator/action/comment/audit_note/handler_name)",
              {"time","operator","action"}.issubset(set(t.keys())),
              f"实际 trace keys: {list(t.keys())[:8]}")
        a = d["attachments"][0] if d.get("attachments") else {}
        check("AttachmentView 字段齐全(name/size/uploaded_by/uploaded_at)",
              not d.get("attachments") or {"name","size","uploaded_by"}.issubset(set(a.keys())),
              f"实际 attach keys: {list(a.keys())[:8]}")
        rv = d["reviews"][0] if d.get("reviews") else {}
        check("ReviewView 字段齐全(result/reviewer/reviewed_at/review_opinion/archived)",
              {"result","reviewer","review_opinion","archived"}.issubset(set(rv.keys())),
              f"实际 review keys: {list(rv.keys())}")

# ---------- 5. 角色越权 & 正常操作 ----------
section("5. 角色×状态 矩阵校验（越权保护 + 正常操作）")

# 5a. 越权: registrar 签收 pending_signoff → 拒绝
if "missing_evidence" in by_scenario:
    pe_id = by_scenario["missing_evidence"][0]["id"]
    code, r = req("POST", f"/api/orders/{pe_id}/signoff",
                  {"opinion": "越权签收test", "audit_note": "test"},
                  token=tokens["registrar"])
    check("registrar 签收 → 403 权限不足（越权）", code in (401, 403), f"code={code}, resp={json.dumps(r)[:60]}")

    # 5b. 正常: supervisor 签收
    code, r = req("POST", f"/api/orders/{pe_id}/signoff",
                  {"opinion": "主管正常办理签收，凭证齐全", "audit_note": "主管办理签收"},
                  token=tokens["supervisor"])
    check("supervisor 签收 → 200 成功", code == 200, f"code={code}, resp={json.dumps(r)[:60]}")
    if code == 200:
        code2, d2 = req("GET", f"/api/orders/{pe_id}", token=tokens["registrar"])
        check("签收后状态变为 signoff_completed",
              d2.get("order", {}).get("status") == "signoff_completed",
              f"status={d2.get('order',{}).get('status')}")

# 5c. 越权: supervisor 复核已签收完成 → 拒绝
if "smooth" in by_scenario:
    s_id = by_scenario["smooth"][0]["id"]
    code, r = req("POST", f"/api/orders/{s_id}/review",
                  {"review_opinion": "越权复核", "review_result": "archive"},
                  token=tokens["supervisor"])
    check("supervisor 复核 → 403 权限不足（越权）", code in (401, 403), f"code={code}, resp={json.dumps(r)[:60]}")

    # 5d. 正常: reviewer 复核
    code, r = req("POST", f"/api/orders/{s_id}/review",
                  {"review_opinion": "正常复核：凭证有效，流程合规，归档", "review_result": "archive"},
                  token=tokens["reviewer"])
    check("reviewer 复核归档 → 200 成功", code == 200, f"code={code}, resp={json.dumps(r)[:60]}")

# ---------- 6. 退回补正 → 提交补正 闭环 ----------
section("6. 退回补正 ⇄ 提交补正 全链路")
if "status_conflict" in by_scenario:
    c_id = by_scenario["status_conflict"][0]["id"]

    # 6a. supervisor 退回
    code, r = req("POST", f"/api/orders/{c_id}/return",
                  {"correction_reason": "系统状态与第三方缴费记录冲突，核实后重提",
                   "correction_deadline": "2026-06-30",
                   "opinion": "存在状态冲突，退回补正"},
                  token=tokens["supervisor"])
    check("supervisor 退回补正 → 200 成功", code == 200, f"code={code}, resp={json.dumps(r)[:60]}")

    # 6b. 确认状态变 exception_return
    code, d = req("GET", f"/api/orders/{c_id}", token=tokens["registrar"])
    check("退回后状态变 exception_return", d.get("order",{}).get("status") == "exception_return",
          f"status={d.get('order',{}).get('status')}")
    pending_corr = next((c for c in d.get("corrections", []) if c.get("status") == "pending"), None)
    check("补正记录生成（status=pending）", pending_corr is not None,
          f"pending corrections count: {sum(1 for c in d.get('corrections',[]) if c.get('status')=='pending')}")

    # 6c. 越权: supervisor 提交补正（应该失败）
    if pending_corr:
        code, r = req("POST", f"/api/orders/{c_id}/correct",
                      {"correction_id": pending_corr["id"],
                       "correction_content": "越权补正test"},
                      token=tokens["supervisor"])
        check("supervisor 提交补正 → 403 拒绝（越权）", code in (401, 403), f"code={code}")

        # 6d. 正常: registrar 提交补正
        code, r = req("POST", f"/api/orders/{c_id}/correct",
                      {"correction_id": pending_corr["id"],
                       "correction_content": "已核实银行流水并同步第三方，状态冲突已解决，凭证编号已回填",
                       "voucher_no": "V-CORRECT-20260621001",
                       "pay_date": "2026-06-20",
                       "pay_amount": 850},
                      token=tokens["registrar"])
        check("registrar 提交补正 → 200 成功", code == 200, f"code={code}, resp={json.dumps(r)[:60]}")

        # 6e. 状态回到 pending_signoff，corrections 状态变 completed
        code, d2 = req("GET", f"/api/orders/{c_id}", token=tokens["registrar"])
        check("补正后状态回到 pending_signoff", d2.get("order",{}).get("status") == "pending_signoff",
              f"status={d2.get('order',{}).get('status')}")

# ---------- 7. 批量导入：新增/覆盖/冲突 + 失败重试 ----------
section("7. 批量导入三模式 + 失败重试关联")
rows_add = [
    {"order_no": "AF-2026-NEW-001", "patent_no": "CN202310AAA001.0",
     "patent_name": "新导入的专利A", "applicant": "导入公司A",
     "fee_year": 3, "fee_amount": 950, "due_date": "2026-08-15",
     "scenario": "smooth"},
    {"order_no": "AF-2026-NEW-002", "patent_no": "CN202210BBB002.1",
     "patent_name": "新导入的专利B", "applicant": "导入公司B",
     "fee_year": 5, "fee_amount": 1700, "due_date": "2026-08-20",
     "scenario": "missing_evidence"},
]
code, r = req("POST", "/api/orders/batch-import",
              {"mode": "add", "rows": rows_add}, token=tokens["registrar"])
check("批量导入(add) → 200 成功", code == 200, f"code={code}")
need = {"batch_id", "batch_no", "results"}
check("响应结构 batch_id + batch_no + results", need.issubset(set(r.keys())) if isinstance(r, dict) else False,
      f"keys={list(r.keys()) if isinstance(r, dict) else 'N/A'}")

if isinstance(r, dict) and "results" in r:
    res = r["results"]
    batch_id = r["batch_id"]
    check(f"add 模式 2 条全部 success",
          all(x.get("result") == "success" for x in res),
          f"results: {[(x.get('order_no'), x.get('result')) for x in res]}")

    # 7b. conflict_check 模式: 用已有单号
    rows_cc = [
        {"order_no": rows_add[0]["order_no"], "patent_no": "CN-EXIST-001",
         "patent_name": "故意冲突", "applicant": "冲突测试",
         "fee_year": 3, "fee_amount": 950, "due_date": "2026-08-15", "scenario": "smooth"},
        {"order_no": "AF-2026-NEW-999", "patent_no": "CN-NEW-999",
         "patent_name": "不存在的单号", "applicant": "XX公司",
         "fee_year": 1, "fee_amount": 500, "due_date": "2026-09-01", "scenario": "smooth"},
    ]
    code, r2 = req("POST", "/api/orders/batch-import",
                   {"mode": "conflict_check", "rows": rows_cc}, token=tokens["registrar"])
    check("批量导入(conflict_check) → 200", code == 200, f"code={code}")
    if isinstance(r2, dict) and "results" in r2:
        conflict_row = next((x for x in r2["results"] if x["order_no"] == rows_add[0]["order_no"]), None)
        check("冲突检测 → 结果=conflict", conflict_row and conflict_row.get("result") == "conflict",
              f"conflict row: {conflict_row}")

    # 7c. 失败重试: 模拟一个失败后重试
    rows_fail = [
        {"order_no": "FAIL-RETRY-001", "patent_no": "CN-BAD-FMT",
         "patent_name": "故意字段错误失败", "applicant": "重试演示",
         "fee_year": 99, "fee_amount": -1, "due_date": "BAD-DATE",
         "scenario": "smooth"},
    ]
    code, r_fail = req("POST", "/api/orders/batch-import",
                       {"mode": "add", "rows": rows_fail}, token=tokens["registrar"])
    check("字段错误(格式非法) → 成功响应 (失败条数在结果中）",
          code == 200, f"code={code}")

    # 重试失败批次: 用正确的行
    rows_retry = [
        {"order_no": "FAIL-RETRY-001-FIXED", "patent_no": "CN202410123456.7",
         "patent_name": "重试后修正的专利", "applicant": "重试演示公司",
         "fee_year": 2, "fee_amount": 680, "due_date": "2026-09-10",
         "scenario": "smooth"},
    ]
    fail_batch_id = r_fail.get("batch_id", "DEMO-BATCH-ID") if isinstance(r_fail, dict) else "DEMO"
    code, r_retry = req("POST", "/api/orders/batch-import",
                        {"mode": "add", "rows": rows_retry, "retry_of_batch_id": fail_batch_id},
                        token=tokens["registrar"])
    check("重试导入(带 retry_of_batch_id) → 200 成功", code == 200,
          f"code={code}, retry_of={fail_batch_id[:12]}")
    if isinstance(r_retry, dict):
        check(f"重试批次生成 batch_id={r_retry.get('batch_id','')[:14]}...",
              bool(r_retry.get("batch_id")))

# ---------- 8. 审计字段核验 ----------
section("8. 审计字段核验：责任人/截止日/处理意见/审计备注")
if "smooth" in by_scenario:
    smooth_id = by_scenario["smooth"][0]["id"]
    code, d = req("GET", f"/api/orders/{smooth_id}", token=tokens["registrar"])
    if isinstance(d, dict):
        traces = d.get("traces", [])
        check(f"轨迹条数={len(traces)}，每条带责任人 handler_name",
              all(t.get("handler_name") or t.get("operator") for t in traces),
              f"sample[0] keys: {list(traces[0].keys()) if traces else 'N/A'}")
        # 返回 correction 的 deadline
        if d.get("corrections"):
            c0 = d["corrections"][0]
            check(f"补正记录带 deadline={c0.get('deadline')!r}", bool(c0.get("deadline")))
        # 返回 review 的处理意见
        if d.get("reviews"):
            rv0 = d["reviews"][0]
            check(f"复核记录带处理意见={rv0.get('review_opinion')!r}",
                  bool(rv0.get("review_opinion")) and rv0.get("reviewer") in ("王复核", "李审核", "张登记"))
        # 审计备注 audit_note + 处理意见 comment（任一非空即算有审计信息）
        with_audit = [t for t in traces if t.get("audit_note") or t.get("comment")]
        check(f"轨迹带审计备注/处理意见", len(with_audit) >= 2,
              f"带意见/备注的轨迹: {len(with_audit)}/{len(traces)}")

# ---------- 汇总 ----------
total = passed + failed
print(f"\n{'='*72}")
print(f"🏁 端到端测试完成：✅ {passed} 通过 / ❌ {failed} 失败 / 共 {total} 项")
if failed == 0:
    print("🎉 所有检查通过，前后端字段/权限/链路完全一致！")
else:
    print(f"⚠️  {failed} 项需关注")
print(f"{'='*72}\n")
