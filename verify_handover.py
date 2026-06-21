import urllib.request
import json

BASE = "http://localhost:8001"

def api(path, user=None, method="GET", body=None):
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if user:
        req.add_header("X-Username", user)
    try:
        resp = urllib.request.urlopen(req)
        return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

print("=" * 70)
print("1. 待复核岗位流转阻断验证")
print("=" * 70)

print("\n--- 审核主管办理中的申请单 (id=9, handler=auditor01) ---")
for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/orders/9", user)
    if code == 200:
        actions = [a["key"] for a in data.get("available_actions", [])]
        print(f"  {role}: can_edit={data.get('can_edit')}, actions={actions}, status={data['status']}, handler={data['current_handler']}")
    else:
        print(f"  {role}: {code} - {data.get('detail')}")

print("\n--- 复核负责人待归档申请单 (id=10, handler=reviewer01) ---")
for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/orders/10", user)
    if code == 200:
        actions = [a["key"] for a in data.get("available_actions", [])]
        print(f"  {role}: can_edit={data.get('can_edit')}, actions={actions}, status={data['status']}, handler={data['current_handler']}")
    else:
        print(f"  {role}: {code} - {data.get('detail')}")

print("\n" + "=" * 70)
print("2. 越权操作验证（流转阻断）")
print("=" * 70)

# 复核负责人尝试处理 id=9（审核主管办理中）
code, data = api("/api/orders/9/action/process", "reviewer01", "POST", {})
print(f"复核负责人处理 id=9 (auditor01办理中): code={code}, msg={data.get('detail')}")

# 审核主管尝试处理 id=10（已转复核负责人）
code, data = api("/api/orders/10/action/process", "auditor01", "POST", {})
print(f"审核主管处理 id=10 (reviewer01待归档): code={code}, msg={data.get('detail')}")

# 审核主管尝试归档 id=10
code, data = api("/api/orders/10/action/archive", "auditor01", "POST", {})
print(f"审核主管归档 id=10: code={code}, msg={data.get('detail')}")

# 复核负责人尝试退回 id=9
code, data = api("/api/orders/9/action/return", "reviewer01", "POST", {})
print(f"复核负责人退回 id=9: code={code}, msg={data.get('detail')}")

# 登记员尝试保存 id=9（待复核，handler=auditor01）
code, data = api("/api/orders/9", "register01", "PUT", {"title": "越权修改测试"})
print(f"登记员修改 id=9: code={code}, msg={data.get('detail')}")

print("\n" + "=" * 70)
print("3. 列表页三角色可见性 + 可执行动作")
print("=" * 70)
for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/orders", user)
    if code == 200:
        print(f"\n[{role}] 可见 {len(data['list'])} 条")
        for o in data['list']:
            actions = [a["key"] for a in o.get("available_actions", [])]
            handler = o.get("current_handler") or "-"
            print(f"  {o['order_no']:15} status={o['status']:6} handler={handler:10} can_edit={o['can_edit']} actions={actions}")

print("\n" + "=" * 70)
print("4. 完整流转：草稿→审核主管办理→转复核负责人→归档")
print("=" * 70)

# 先找一个草稿 id=1
code, before = api("/api/orders/1", "register01")
print(f"提交前: id=1 status={before['status']}, handler={before['current_handler']}, version={before['version']}")

# 登记员提交
code, step1 = api("/api/orders/1/action/submit", "register01", "POST", {"auditor_remark": "流转验证-提交"})
if code == 200:
    print(f"登记员提交后: status={step1['status']}, handler={step1['current_handler']}, version={step1['version']}")
    oid = step1["id"]
else:
    print(f"提交失败: {code} - {data.get('detail')}")
    oid = 1

# 审核主管办理完成
code, step2 = api(f"/api/orders/{oid}/action/process", "auditor01", "POST", {"auditor_remark": "流转验证-办理完成"})
if code == 200:
    print(f"审核主管办理完成后: status={step2['status']}, handler={step2['current_handler']}, version={step2['version']}")
else:
    print(f"办理失败: {code} - {step2.get('detail')}")

# 复核负责人归档
code, step3 = api(f"/api/orders/{oid}/action/archive", "reviewer01", "POST", {"auditor_remark": "流转验证-归档"})
if code == 200:
    print(f"复核负责人归档后: status={step3['status']}, handler={step3['current_handler']}, version={step3['version']}")
else:
    print(f"归档失败: {code} - {step3.get('detail')}")

# 归档后审核主管尝试操作
code, data = api(f"/api/orders/{oid}/action/save", "auditor01", "POST", {"auditor_remark": "越权测试"})
print(f"归档后审核主管操作: code={code}, msg={data.get('detail')}")

print("\n" + "=" * 70)
print("5. 导入重试记录与状态保留")
print("=" * 70)
code, batches = api("/api/import/batches", "register01")
if code == 200 and batches:
    b = batches[0]
    print(f"批次: {b['batch_no']}, 总数={b['total_count']}, 成功={b['success_count']}, 失败={b['failed_count']}, 冲突={b['conflict_count']}")
    code, records = api(f"/api/import/records?batch_id={b['id']}", "register01")
    for r in records:
        print(f"  {r['order_no']:20} status={r['status']:8} type={r['result_type']:8} retry={r['retry_count']} err={r.get('error_message','-')[:40]}")

print("\n" + "=" * 70)
print("6. 越权审计轨迹样例")
print("=" * 70)
code, trails = api("/api/audit-trails", "register01")
if code == 200:
    block_trails = [t for t in trails if "越权" in t["action"] or "拦截" in t["action"]]
    for t in block_trails:
        print(f"  {t['order_no']:15} {t['action']:20} {t['operator_role']:8} → {t['remark'][:50]}")

print("\n✅ 全部验证完成")
