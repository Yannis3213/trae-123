import json
import urllib.request
import urllib.error

BASE = "http://localhost:8104/api"
H_U1 = {"Content-Type": "application/json", "X-User-Id": "1"}
H_U2 = {"Content-Type": "application/json", "X-User-Id": "2"}
H_U3 = {"Content-Type": "application/json", "X-User-Id": "3"}


def req(method, path, data=None, headers=None):
    url = BASE + path
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}")
        except Exception:
            return e.code, {"raw": str(e)}


def show(title, code, data, keys=None, limit=3000):
    print(f"\n{'='*60}\n{title}  [HTTP {code}]\n{'='*60}")
    if isinstance(data, dict):
        if keys:
            for k in keys:
                print(f"  {k}: {json.dumps(data.get(k), ensure_ascii=False)[:500]}")
        else:
            s = json.dumps(data, ensure_ascii=False, indent=2)
            print(s[:limit])
            if len(s) > limit:
                print(f"...(truncated {len(s)-limit} chars)")
    elif isinstance(data, list):
        for item in data[:5]:
            print(" ", json.dumps(item, ensure_ascii=False)[:400])
    else:
        print(" ", data)


# ====== 1. 队列 ======
show("1. credit_officer 队列摘要", *req("GET", "/applications/queues/summary", headers=H_U1))

c, d = req("GET", "/applications?queue=my_todo", headers=H_U1)
print(f"\n2. 信贷员my_todo列表 [HTTP {c}] total={d.get('total')}")
for a in d.get("items", []):
    print(f"   {a['application_no']} {a['status_display']:6} | OVR={a.get('is_overdue')}({a.get('overdue_days')}) CONF={a.get('has_conflict')} EXC={a.get('unresolved_exceptions')}")
    print(f"      actions={[x['action'] for x in (a.get('available_actions') or [])]} deadline_c={a.get('deadline_correction')}")

c, d = req("GET", "/applications?queue=overdue", headers=H_U1)
print(f"\n3. 超时列表 total={d.get('total')}: " + ", ".join(a['application_no']+f"({a.get('overdue_days')}天)" for a in d.get("items", [])))

# ====== 2. 预检 ======
show("4. 申请1 submit 预检(应全部通过 - 现在offline_online只是差异不阻断)",
     *req("POST", "/applications/1/check?action=submit&version=1", headers=H_U1))

show("5. 申请4 submit 预检(缺材料+逾期)",
     *req("POST", "/applications/4/check?action=submit&version=1", headers=H_U1))

show("6. 申请1 submit 版本=99",
     *req("POST", "/applications/1/check?action=submit&version=99", headers=H_U1))

# ====== 3. 单笔校验失败 ======
show("7. 申请4 submit 实际提交(缺材料+逾期拦截) - 返回含4类错误分类",
     *req("POST", "/applications/4/workflow",
          {"action": "submit", "version": 1, "remark": "try"},
          headers=H_U1),
     keys=['detail', 'error_type', 'material_errors', 'permission_errors',
           'time_limit_errors', 'status_errors'])

# ====== 4. 成功流转: 申请1 submit ======
show("8. 申请1 submit (应该成功流转到复核中)",
     *req("POST", "/applications/1/workflow",
          {"action": "submit", "version": 1, "remark": "ok"},
          headers=H_U1),
     keys=['application_no', 'status_display', 'version',
           'deadline_correction', 'deadline_review'])

# ====== 5. 处理记录(路径/{id}/records) ======
c, d = req("GET", "/applications/1/records", headers=H_U1)
print(f"\n9. 申请1 处理记录 [HTTP {c}] 共{len(d)}条:")
for r in d:
    print(f"   [{r['created_at'][:19]}] action={r['action']:15s} "
          f"{r.get('from_status','')}→{r.get('to_status','')} "
          f"v{r.get('version_before',0)}→v{r.get('version_after',0)} "
          f"by {r.get('operator_name','')}")
    passed = list((r.get('check_items_passed') or {}).keys())
    failed = list((r.get('check_items_failed') or {}).keys())
    print(f"      passed={passed} failed={failed}")
    if r.get('previous_handler_name') or r.get('next_handler_name'):
        print(f"      handler: {r.get('previous_handler_name')} → {r.get('next_handler_name')}")

# ====== 6. 批量预检 ======
show("10. 批量预检: 申请1(刚提交→复核中, review) + 申请4(缺材料逾期,submit拒绝) + 申请5(逾期, review)",
     *req("POST", "/batch/precheck",
          {"application_ids": [1, 4, 5], "action": "submit"},
          headers=H_U2))

# ====== 7. 角色切换-队列视角 ======
c, d = req("GET", "/applications?queue=my_todo", headers=H_U2)
print(f"\n11. 李审核(my_todo) total={d.get('total')}:")
for a in d.get("items", []):
    print(f"   {a['application_no']} {a['status_display']:6} actions={[x['action'] for x in (a.get('available_actions') or [])]} "
          f"OVR={a.get('is_overdue')}({a.get('overdue_days')}) unresolved={a.get('unresolved_exceptions')}")

c, d = req("GET", "/applications?queue=my_done", headers=H_U3)
print(f"\n12. 王复核(my_done) total={d.get('total')}:")
for a in d.get("items", []):
    print(f"   {a['application_no']} {a['status_display']:6} by {a.get('last_approved_by_name','')} @ {a.get('completed_at','')}")

# ====== 8. 冲突&差异 ======
show("13. 申请1 冲突列表", *req("GET", "/applications/1/conflicts", headers=H_U1))
show("14. 申请1 台账差异列表", *req("GET", "/applications/1/ledger-diffs", headers=H_U1))

print("\n✅ 验证完毕")
