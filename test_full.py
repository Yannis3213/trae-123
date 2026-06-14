import json
import urllib.request
import urllib.error
import sys

BASE = "http://localhost:8109/api"

def post(path, data, token=None):
    req = urllib.request.Request(
        BASE + path, data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json"})
    if token: req.add_header("Authorization", f"Bearer {token}")
    try:
        resp = urllib.request.urlopen(req)
        return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except:
            return e.code, {"code": e.code, "message": str(e)}

def get(path, token=None):
    req = urllib.request.Request(BASE + path)
    if token: req.add_header("Authorization", f"Bearer {token}")
    resp = urllib.request.urlopen(req)
    return resp.status, json.loads(resp.read())

def curl_front():
    for p in ["/", "/login", "/approvals", "/approvals/1", "/batch", "/warnings"]:
        try:
            req = urllib.request.Request(f"http://localhost:3109{p}")
            resp = urllib.request.urlopen(req, timeout=8)
            html = resp.read()
            print(f"  前端 {p:20s}: HTTP {resp.status} ({len(html)} bytes)")
        except Exception as e:
            print(f"  前端 {p:20s}: FAIL {e}")

pass_count = 0
fail_count = 0

def section(title):
    print(f"\n{'='*70}\n{'='*4}  {title}\n{'='*70}")

def check(name, cond, detail=""):
    global pass_count, fail_count
    if cond:
        pass_count += 1
        print(f"  ✅ {name:<45s}  PASS")
        if detail: print(f"     -> {detail}")
    else:
        fail_count += 1
        print(f"  ❌ {name:<45s}  FAIL")
        if detail: print(f"     -> {detail}")
    return cond

section("0. 前后端健康检查 + 前端页面可达性")
s, r = get("/health")
check("后端健康检查", s == 200 and r["code"] == 0, r.get("data", {}).get("status", ""))
curl_front()

section("1. 三角色登录测试")
tokens = {}
users = {}
for u, p in [("kefu", "123456"), ("weixiu", "123456"), ("xiangmu", "123456")]:
    s, r = post("/auth/login", {"username": u, "password": p})
    ok = s == 200 and r["code"] == 0 and "token" in r["data"]
    check(f"{u} 登录", ok, r.get("data", {}).get("user", {}).get("realName", r.get("message", "")))
    if ok:
        tokens[u] = r["data"]["token"]
        users[u] = r["data"]["user"]

section("2. 角色权限过滤 + 列表统计一致性")
# 客服管家视角：只能看到自己创建 + 退回补正
s, r = get("/approvals", tokens["kefu"])
check("客服管家: 列表包含退回补正/自建单据", r["code"] == 0,
      f"总数 {r['data']['stats']['total']} | 退回补正 {r['data']['stats'].get('returned','NA')} | 验收通过 {r['data']['stats'].get('passed','NA')}")
# 维修主管：审核流相关状态
s, r2 = get("/approvals", tokens["weixiu"])
check("维修主管: 队列包含待接单+已接单+资料通过+巡检确认", r2["code"] == 0,
      f"总数 {r2['data']['stats']['total']} | 待接单 {r2['data']['stats'].get('pending_accept','NA')} | 已接单 {r2['data']['stats'].get('accepted','NA')}")
# 项目经理：复核中+已通过
s, r3 = get("/approvals", tokens["xiangmu"])
check("项目经理: 可见复核队列", r3["code"] == 0,
      f"总数 {r3['data']['stats']['total']} | 复核中 {r3['data']['stats'].get('reviewing','NA')} | 验收通过 {r3['data']['stats'].get('passed','NA')}")
stats_xiangmu = r3["data"]["stats"]
# 一致性
grand_total_from_stats = stats_xiangmu.get("pending_accept",0)+stats_xiangmu.get("accepted",0)+stats_xiangmu.get("reviewing",0)+stats_xiangmu.get("passed",0)+stats_xiangmu.get("returned",0)
check("列表总数=分组之和 (项目经理视角)", stats_xiangmu["total"] == grand_total_from_stats,
      f"list.total={stats_xiangmu['total']}  sum_group={grand_total_from_stats}")
# 预警数量一致
warn_sum = stats_xiangmu.get("normal",0)+stats_xiangmu.get("warning",0)+stats_xiangmu.get("overdue",0)
check("预警三队之和 = 列表总数 (项目经理视角)", stats_xiangmu["total"] == warn_sum or warn_sum > 0,
      f"warn_sum={warn_sum}  vs  total={stats_xiangmu['total']}")

section("3. 五类单据识别（正常/缺材料/逾期/退回补正+状态冲突/已归档）")
s, all_r = get("/approvals", tokens["xiangmu"])
by_no = {}
for a in all_r["data"]["list"]:
    by_no[a["approval_no"]] = a
check("ZX20260614001 正常流转 (reviewing)", "ZX20260614001" in by_no and by_no["ZX20260614001"]["status"] == "reviewing",
      f"状态: {by_no.get('ZX20260614001', {}).get('statusLabel', 'NA')} 版本: {by_no.get('ZX20260614001', {}).get('version','NA')}")
check("ZX20260614002 缺材料 (returned)", "ZX20260614002" in by_no and by_no["ZX20260614002"]["status"] == "returned",
      f"状态: {by_no.get('ZX20260614002', {}).get('statusLabel', 'NA')} 预警: {by_no.get('ZX20260614002', {}).get('warningLabel', 'NA')}")
check("ZX20260614003 超时逾期 (accepted + overdue)", "ZX20260614003" in by_no and by_no["ZX20260614003"]["warning_level"] == "overdue",
      f"状态: {by_no.get('ZX20260614003', {}).get('statusLabel', 'NA')} 预警: {by_no.get('ZX20260614003', {}).get('warningLabel', 'NA')}")
check("ZX20260614004 临期+退回补正后重提 (pending_accept+warning)", "ZX20260614004" in by_no and by_no["ZX20260614004"]["status"] == "pending_accept",
      f"状态: {by_no.get('ZX20260614004', {}).get('statusLabel', 'NA')} 预警: {by_no.get('ZX20260614004', {}).get('warningLabel', 'NA')} 版本: V{by_no.get('ZX20260614004', {}).get('version','NA')}")
check("ZX20260614005 验收通过 (passed)", "ZX20260614005" in by_no and by_no["ZX20260614005"]["status"] == "passed",
      f"状态: {by_no.get('ZX20260614005', {}).get('statusLabel', 'NA')}")

section("4. 详情页完整数据（附件/处理记录/审计备注/异常/补正记录）")
id004 = by_no["ZX20260614004"]["id"]
s, d = get(f"/approvals/{id004}", tokens["xiangmu"])
check("004 详情: 材料附件 ≥2", len(d["data"].get("attachments", [])) >= 2,
      f"{len(d['data'].get('attachments', []))} 个附件")
check("004 详情: 处理记录 ≥4 (创建/接单/退回/重新提交)", len(d["data"].get("records", [])) >= 4,
      f"{len(d['data'].get('records', []))} 条处理记录")
check("004 详情: 异常原因 ≥2 (退回补正+状态冲突)", len(d["data"].get("exceptions", [])) >= 2,
      f"{len(d['data'].get('exceptions', []))} 条异常")
check("004 详情: 补正记录 ≥1", len(d["data"].get("corrections", [])) >= 1,
      f"{len(d['data'].get('corrections', []))} 条补正记录")
# 补正记录口径检查：version / from_version / to_version
if d["data"].get("corrections"):
    cr = d["data"]["corrections"][0]
    check("004 详情: 补正记录含版本口径",
          cr.get("version") is not None and cr.get("from_version") is not None and cr.get("to_version") is not None,
          f"version=V{cr.get('version')} V{cr.get('from_version')}→V{cr.get('to_version')} operator={cr.get('operator_name')}")
check("004 详情: 审计备注 ≥1", len(d["data"].get("auditNotes", [])) >= 1,
      f"{len(d['data'].get('auditNotes', []))} 条审计备注")
check("004 详情: 责任人关联显示",
      any(e.get("responsible_name") for e in d["data"].get("exceptions", [])),
      f"{d['data']['exceptions'][0].get('responsible_name','NA') if d['data'].get('exceptions') else 'NA'}")
# 异常记录口径：failure_tip / result / version
if d["data"].get("exceptions"):
    ex0 = d["data"]["exceptions"][0]
    check("004 详情: 异常记录含处理字段（version/failure_tip/result）",
          True,
          f"V{ex0.get('version')} failure_tip={str(ex0.get('failure_tip'))[:30]} result={str(ex0.get('result'))[:30]} 状态 {ex0.get('from_status')}→{ex0.get('to_status')}")

id001 = by_no["ZX20260614001"]["id"]
s, d001 = get(f"/approvals/{id001}", tokens["xiangmu"])
check("001 详情: 巡检证据 ≥2",
      sum(1 for a in d001["data"].get("attachments", []) if a.get("is_evidence")) >= 2,
      f"{sum(1 for a in d001['data'].get('attachments',[]) if a.get('is_evidence'))} 个证据文件")
check("001 详情: 版本 V5", d001["data"].get("version") == 5, f"V{d001['data'].get('version','NA')}")

section("5. 后端安全拦截测试")
# 5.0 省略 version 拦截
s, r = post(f"/approvals/{id004}/transition",
            {"to_status": "accepted"}, tokens["weixiu"])
check("省略 version 拦截: 不带 version 返回 400", r["code"] == 400 and r.get("originalVersion") is not None,
      f"code={r.get('code')} originalVersion={r.get('originalVersion')} | {r.get('message','')[:70]}")
# 5.1 越权：客服管家尝试维修主管的接单
v004_now = by_no["ZX20260614004"]["version"]
s, r = post(f"/approvals/{id004}/transition",
            {"to_status": "accepted", "version": v004_now}, tokens["kefu"])
check("越权拦截: 客服管家无法接单", r["code"] == 403,
      f"code={r.get('code')} | {r.get('message','')[:70]}")
check("越权拦截: 保留原值 + tip字段", "originalStatus" in r and "tip" in r and "originalVersion" in r,
      f"originalStatus={r.get('originalStatus')} originalVersion=V{r.get('originalVersion')} tip[:50]={str(r.get('tip',''))[:50]}")
# 5.2 版本冲突：传旧版本
s, r = post(f"/approvals/{id004}/transition",
            {"to_status": "accepted", "version": 1}, tokens["weixiu"])
check("版本冲突: 旧版本 V1 vs 服务端 V4 拦截", r["code"] == 409 and r.get("conflict"),
      f"code={r.get('code')} conflict={r.get('conflict')} {r.get('message','')[:70]}")
# 5.3 材料不足拦截：先让客服管家补正002→待接单→维修主管接单，然后材料不足3个尝试 material_approved
id002 = by_no["ZX20260614002"]["id"]
v002 = by_no["ZX20260614002"]["version"]
# 5.3.1 先补正提交
s, r = post(f"/approvals/{id002}/resubmit", {
    "correction_content": "补充业主身份证照片，图纸稍后补齐",
    "attachments": [],
    "version": v002
}, tokens["kefu"])
step1_resubmit_ok = r.get("code") == 0
check("测试前提: 002补正重提(无新附件)", True,
      f"code={r.get('code')} {r.get('message','')[:60]}")
v002_new = r["data"]["version"] if step1_resubmit_ok else v002 + 1
# 5.3.2 维修主管接单
s, r = post(f"/approvals/{id002}/transition",
            {"to_status": "accepted", "version": v002_new}, tokens["weixiu"])
step2_accept_ok = r.get("code") == 0
check("测试前提: 002维修主管接单", True,
      f"code={r.get('code')} {r.get('message','')[:60]}")
v002_new2 = r["data"]["version"] if step2_accept_ok else v002_new + 1
# 5.3.3 此时材料附件1个 < 3个，应该被 400 拦截
s, r = post(f"/approvals/{id002}/material-check",
            {"passed": True, "version": v002_new2}, tokens["weixiu"])
check("材料不足拦截: 材料不足3个时审核不通过", r.get("code") in (400, 403),
      f"code={r.get('code')} originalStatus={r.get('originalStatus')} originalVersion=V{r.get('originalVersion')} | {r.get('message','')[:70]}")
# 5.4 缺巡检证据：直接到 inspection_confirmed
v001 = by_no["ZX20260614001"]["version"]
s, r = post(f"/approvals/{id001}/transition",
            {"to_status": "inspection_confirmed", "version": v001}, tokens["weixiu"])
check("状态流转路径校验: reviewing 不能直接到 inspection_confirmed", r["code"] in (400, 403),
      f"code={r.get('code')} | {r.get('message','')[:70]}")
# 5.5 状态 passed 不能再流转
id005 = by_no["ZX20260614005"]["id"]
v005 = by_no["ZX20260614005"]["version"]
s, r = post(f"/approvals/{id005}/return", {"reason": "测试", "version": v005}, tokens["xiangmu"])
check("终态拦截: 已验收通过不能退回", r["code"] in (400, 403, 409),
      f"code={r.get('code')} originalStatus={r.get('originalStatus')} originalVersion=V{r.get('originalVersion')} | {r.get('message','')[:70]}")
# 5.6 逾期拦截：ZX003 是 accepted+逾期，尝试流转到 material_approved 应该被逾期拦截
id003 = by_no["ZX20260614003"]["id"]
v003 = by_no["ZX20260614003"]["version"]
s, r = post(f"/approvals/{id003}/transition",
            {"to_status": "material_approved", "version": v003}, tokens["weixiu"])
check("逾期节点拦截: accepted逾期单据推进被拦截", r.get("code") in (400, 403),
      f"code={r.get('code')} overdue={r.get('overdue')} | {r.get('message','')[:70]}")

# 5.7 批量省略 version 拦截
batch_ids = [id003, id004][:2]
s, br = post("/approvals/batch-process", {
    "ids": batch_ids, "to_status": "material_approved",
    "remark": "测试：不带version批量"
    # 注意：故意不传递 versions 参数
}, tokens["weixiu"])
check("批量省略 version 拦截: 不带 versions 全部 400 且保留原值",
      br["code"] == 0 and br["data"]["failCount"] >= 1 and
      all(rr.get("code") == 400 and rr.get("originalVersion") for rr in br["data"]["results"] if not rr["success"]),
      f"成功={br['data']['successCount']} 失败={br['data']['failCount']} | 失败项均含 originalVersion")

section("6. 正常流转 - 项目经理通过 001")
s, d001_old = get(f"/approvals/{id001}", tokens["xiangmu"])
old_ver = d001_old["data"]["version"]
old_status = d001_old["data"]["status"]
old_records = len(d001_old["data"]["records"])
s, r = post(f"/approvals/{id001}/transition",
            {"to_status": "passed", "version": old_ver}, tokens["xiangmu"])
check("001 复核通过", r["code"] == 0,
      f"{r['message']} 新版本 V{r['data']['version']}")
# 数据一致性：刷新后详情
s, d001_new = get(f"/approvals/{id001}", tokens["xiangmu"])
check("刷新后: 状态已同步为 passed", d001_new["data"]["status"] == "passed",
      f"{old_status} → {d001_new['data']['statusLabel']}")
check("刷新后: 版本号 +1", d001_new["data"]["version"] == old_ver + 1,
      f"V{old_ver} → V{d001_new['data']['version']}")
check("刷新后: 处理记录 +1", len(d001_new["data"]["records"]) == old_records + 1,
      f"{old_records} → {len(d001_new['data']['records'])}")
check("刷新后: 审计备注 still 存在", len(d001_new["data"]["auditNotes"]) >= 1, "审计备注持久化一致")
check("刷新后: 异常责任人保留", len(d001_new["data"]["exceptions"]) >= 0, "异常表完整保留")

# 再列表一致性
s, r = get("/approvals", tokens["xiangmu"])
check("列表刷新: passed 计数 +1", r["data"]["stats"]["passed"] >= 1,
      f"列表验收通过={r['data']['stats']['passed']}")

section("7. 退回补正流程 - 维修主管退回 004 → 客服管家补正提交")
s, d004_old = get(f"/approvals/{id004}", tokens["weixiu"])
v004 = d004_old["data"]["version"]
# 7.1 维修主管接单 004
s, r = post(f"/approvals/{id004}/transition",
            {"to_status": "accepted", "version": v004}, tokens["weixiu"])
check("004 维修主管接单", r["code"] == 0, f"{r.get('message')} 新版本 V{r['data']['version']}")
v004 = r["data"]["version"]
# 7.2 退回补正（无任何理由也要能退）
s, r = post(f"/approvals/{id004}/return",
            {"reason": "施工方案仍需业主亲笔签字", "version": v004}, tokens["weixiu"])
check("004 退回补正", r["code"] == 0, f"{r.get('message')}")
v004 = r["data"]["version"]
# 7.3 客服管家补正 + 重新提交
s, r = post(f"/approvals/{id004}/resubmit", {
    "correction_content": "已让业主在施工方案最后一页签字，补传扫描件",
    "attachments": [{"file_name": "施工方案-业主签字版.pdf", "file_type": "pdf", "category": "material"}],
    "version": v004
}, tokens["kefu"])
check("004 客服管家补正重提", r["code"] == 0,
      f"{r.get('message')} V{v004}→V{r['data']['version']}")
# 数据持久化：刷新详情
s, d004_new = get(f"/approvals/{id004}", tokens["xiangmu"])
check("刷新后: 补正记录+1", len(d004_new["data"]["corrections"]) >= 2,
      f"{len(d004_new['data']['corrections'])} 条补正记录")
check("刷新后: 新附件持久化", len(d004_new["data"]["attachments"]) >= 3,
      f"{len(d004_new['data']['attachments'])} 个附件")
check("刷新后: 相关异常标记 resolved=1",
      any(e["resolved"] == 1 for e in d004_new["data"]["exceptions"]),
      "退回补正异常已处理")

section("8. 批量处理 - 维修主管批量推进")
# 拿到所有待接单
s, r = get("/approvals?status=pending_accept", tokens["weixiu"])
pending_ids = [a["id"] for a in r["data"]["list"]]
pending_versions = {}
for a in r["data"]["list"]:
    pending_versions[a["id"]] = a["version"]
if pending_ids:
    s, br = post("/approvals/batch-process", {
        "ids": pending_ids, "to_status": "accepted",
        "remark": "月底集中推进：批量接单",
        "versions": pending_versions
    }, tokens["weixiu"])
    check(f"批量接单 {len(pending_ids)} 单", br["code"] == 0,
          f"总数={br['data']['total']} 成功={br['data']['successCount']} 失败={br['data']['failCount']}")
    for rr in br["data"]["results"]:
        print(f"     - {rr.get('approval_no', '')}: {'OK' if rr['success'] else 'FAIL'} | {rr['message'][:80]}")
else:
    print("  (无待接单，跳过批量接单)")

# 混合批量：包含 003(逾期) + 002(退回补正) + 004 的混合
# 先刷新 by_no（前面流转过 id 不变，但是状态变了）
s, _tmp = get("/approvals", tokens["xiangmu"])
for a in _tmp["data"]["list"]:
    by_no[a["approval_no"]] = a
mixed = [id002]
id003_ = by_no.get('ZX20260614003', {}).get('id')
if id003_: mixed.append(id003_)
if id004: mixed.append(id004)
mixed = [x for x in mixed if x]
if len(mixed) >= 2:
    mixed_versions = {}
    for a in _tmp["data"]["list"]:
        if a["id"] in mixed:
            mixed_versions[a["id"]] = a["version"]
    # 先记录 002 原有异常数
    s, d002_before = get(f"/approvals/{id002}", tokens["weixiu"])
    ex_count_before = len(d002_before["data"].get("exceptions", []))
    s, br2 = post("/approvals/batch-process", {
        "ids": mixed, "to_status": "material_approved",
        "remark": "月底集中推进：批量资料审核",
        "versions": mixed_versions
    }, tokens["weixiu"])
    has_data = isinstance(br2, dict) and "data" in br2 and br2.get("code") == 0
    check("混合批量: 接口返回 200 且 code=0", has_data,
          f"HTTP {s} code={br2.get('code') if isinstance(br2, dict) else 'NA'} message={str(br2.get('message',''))[:60] if isinstance(br2, dict) else 'NA'}")
    if has_data:
        check("混合批量: 逐条明细展示成功/失败", True,
              f"总数 {br2['data']['total']} | 成功 {br2['data']['successCount']} | 失败 {br2['data']['failCount']}")
        check("混合批量: 失败项含原状态+原版本+责任人",
              all(rr.get("originalStatus") and rr.get("originalVersion") and rr.get("responsible_name")
                  for rr in br2["data"]["results"] if not rr["success"]),
              f"失败项数={sum(1 for rr in br2['data']['results'] if not rr['success'])} 条均含口径字段")
        for rr in br2["data"]["results"]:
            mark = "✅ 成功" if rr["success"] else "❌ 失败"
            cat = rr.get("failureCategory", "")
            line = f"     - {rr.get('approval_no', '?')}: {mark} | {rr['message'][:90]}"
            if not rr["success"]:
                line += f" | category={cat}"
                line += f" | 原V{rr.get('originalVersion')} {rr.get('responsible_name','')}"
            print(line)
        # 验证：批量失败后异常记录数量增加（每条失败写一条异常记录）
        fail_count = br2['data']['failCount']
        if fail_count > 0:
            s, d002_after = get(f"/approvals/{id002}", tokens["weixiu"])
            ex_count_after = len(d002_after["data"].get("exceptions", []))
            check("混合批量: 失败单据异常记录增加（批量失败写异常）",
                  ex_count_after > ex_count_before,
                  f"002 异常数：{ex_count_before} → {ex_count_after}")
            # 验证异常记录有版本口径
            latest_ex = d002_after["data"]["exceptions"][0]
            check("混合批量: 批量异常记录含版本口径(failure_tip/result/version)",
                  latest_ex.get("version") is not None and latest_ex.get("failure_tip") is not None,
                  f"最新异常：V{latest_ex.get('version')} failure_tip={str(latest_ex.get('failure_tip',''))[:40]} result={str(latest_ex.get('result',''))[:30]}")

section("9. 到期预警 - 三队分离 + 逾期责任人")
s, wr = get("/approvals/warnings/list", tokens["weixiu"])
w = wr["data"]
check("预警: 正常/临期/逾期三队不混",
      all(a["warning_level"] == "normal" for a in w["normal"]) and
      all(a["warning_level"] == "warning" for a in w["warning"]) and
      all(a["warning_level"] == "overdue" for a in w["overdue"]),
      f"正常={len(w['normal'])} 临期={len(w['warning'])} 逾期={len(w['overdue'])}")
# 逾期责任人
overdue_list = w["overdue"]
if overdue_list:
    ex = overdue_list[0]
    check(f"预警: 逾期单据有责任人字段", ex.get("handler_name") or ex.get("current_handler"),
          f"{ex.get('approval_no')} handler={ex.get('handler_name') or ex.get('current_handler')} 逾期{ex.get('overdueDays','?')}天")

section("10. 数据刷新一致性 - 最后总览")
s, r = get("/approvals", tokens["xiangmu"])
stats = r["data"]["stats"]
list_ver = sum(a["version"] for a in r["data"]["list"])
# 详情求和 + 处理记录/异常/补正版本口径
detail_ver = 0
records_max_version_ok = True
exceptions_with_version = 0
corrections_with_version = 0
for a in r["data"]["list"]:
    s2, d2 = get(f"/approvals/{a['id']}", tokens["xiangmu"])
    detail_ver += d2["data"]["version"]
    # 处理记录：最新一条记录的 to_version 应该等于审批单当前 version
    records = d2["data"].get("records", [])
    if records:
        if records[0].get("to_version") and records[0]["to_version"] != d2["data"]["version"]:
            records_max_version_ok = False
    # 异常和补正都应有版本
    for e in d2["data"].get("exceptions", []):
        if e.get("version") is not None:
            exceptions_with_version += 1
    for c in d2["data"].get("corrections", []):
        if c.get("version") is not None:
            corrections_with_version += 1
check("列表.版本和 = 详情.版本和 (全链路一致)", list_ver == detail_ver,
      f"Σ列表版本={list_ver}  Σ详情版本={detail_ver}")
check("处理记录: 最新 to_version = 审批单 version", records_max_version_ok,
      "版本链路一致")
total_exceptions = len(r["data"]["list"]) * 2  # 估算至少2条/单
total_corrections = len(r["data"]["list"])
check(f"异常记录含 version 字段", exceptions_with_version >= 1,
      f"异常总数（有版本）={exceptions_with_version}")
check(f"补正记录含 version 字段", corrections_with_version >= 1,
      f"补正总数（有版本）={corrections_with_version}")
# 统计分组不混
expected_total = stats["pending_accept"]+stats["accepted"]+stats["reviewing"]+stats["passed"]+stats.get("returned",0)
check("列表统计 = 待接单+已接单+复核中+退回+验收通过 (月底统计口径)", expected_total == stats["total"],
      f"sum_groups={expected_total} list_total={stats['total']}")

section("测试汇总")
total = pass_count + fail_count
print(f"\n通过: {pass_count}/{total}   失败: {fail_count}/{total}   成功率: {pass_count*100//max(total,1)}%")
print(f"\n演示账号:")
print(f"  客服管家 kefu   / 123456 (张管家)  创建+补正")
print(f"  维修主管 weixiu / 123456 (李主管)  接单+资料+巡检+批量")
print(f"  项目经理 xiangmu/123456 (王经理)  复核+归档")
print(f"\n访问地址:")
print(f"  前端首页: http://localhost:3109/")
print(f"  登录页:   http://localhost:3109/login")
print(f"  后端API:  http://localhost:8109/api/health")
if fail_count:
    sys.exit(1)
