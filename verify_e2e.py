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

print("=" * 60)
print("1. 三角色列表可见性验证")
print("=" * 60)
for role_user, role_name in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/orders", role_user)
    order_nos = [o["order_no"] for o in data["list"]]
    statuses = set(o["status"] for o in data["list"])
    print(f"\n[{role_name}] 可见数量: {len(data['list'])} 条")
    print(f"  可见状态集合: {sorted(statuses)}")
    print(f"  接口返回 visible_statuses: {data.get('visible_statuses')}")
    print(f"  可见申请单号: {order_nos}")
    sample = data["list"][0]
    print(f"  首条 can_edit: {sample.get('can_edit')}, available_actions: {[a['key'] for a in sample.get('available_actions', [])]}")

print("\n" + "=" * 60)
print("2. 越权访问详情验证（已归档申请单 id=7）")
print("=" * 60)
for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/orders/7", user)
    if code == 200:
        print(f"{role}: code={code}, status={data.get('status')}, can_edit={data.get('can_edit')}")
    else:
        print(f"{role}: code={code}, detail={data.get('detail')}")

print("\n" + "=" * 60)
print("3. 各角色对「草稿」和「待复核」的可执行动作")
print("=" * 60)
for status_name, oid in [("草稿", 4), ("待复核(审核主管办理中)", 9), ("待复核(复核负责人)", 10)]:
    print(f"\n--- {status_name} (id={oid}) ---")
    for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
        code, data = api(f"/api/orders/{oid}", user)
        if code == 200:
            actions = [a["key"] for a in data.get("available_actions", [])]
            print(f"  {role}: can_edit={data.get('can_edit')}, actions={actions}")
        else:
            print(f"  {role}: {code} - {data.get('detail')}")

print("\n" + "=" * 60)
print("4. 越权操作验证")
print("=" * 60)
# 审核主管尝试归档（应该失败）
code, data = api("/api/orders/6/action/archive", "auditor01", "POST", {})
print(f"审核主管执行 archive (id=6) -> code={code}, msg={data.get('detail', data.get('status'))}")

# 登记员尝试归档（应该失败）
code, data = api("/api/orders/6/action/archive", "register01", "POST", {})
print(f"登记员执行 archive (id=6) -> code={code}, msg={data.get('detail', data.get('status'))}")

# 登记员尝试对草稿执行 process（应该失败）
code, data = api("/api/orders/1/action/process", "register01", "POST", {})
print(f"登记员执行 process (id=1 草稿) -> code={code}, msg={data.get('detail', data.get('status'))}")

print("\n" + "=" * 60)
print("5. 状态流转验证：草稿→提交复核→退回补正")
print("=" * 60)
# 先确认 id=8 是草稿
code, before = api("/api/orders/8", "register01")
print(f"提交前: status={before['status']}, handler={before['current_handler']}, version={before['version']}")

# 登记员提交复核
code, after = api("/api/orders/8/action/submit", "register01", "POST", {"auditor_remark": "测试提交"})
if code == 200:
    print(f"提交后: status={after['status']}, handler={after['current_handler']}, version={after['version']}")
else:
    print(f"提交失败: {code} - {data.get('detail')}")

# 审核主管退回
code, after2 = api("/api/orders/8/action/return", "auditor01", "POST", {"auditor_remark": "测试退回补正"})
if code == 200:
    print(f"退回后: status={after2['status']}, handler={after2['current_handler']}, version={after2['version']}")
else:
    print(f"退回失败: {code} - {after2.get('detail')}")

print("\n" + "=" * 60)
print("6. 导入批次与重试记录演示数据")
print("=" * 60)
code, batches = api("/api/import/batches", "register01")
print(f"导入批次数量: {len(batches)}")
if batches:
    b = batches[0]
    print(f"  批次号: {b['batch_no']}, 总数: {b['total_count']}, 成功: {b['success_count']}, 失败: {b['failed_count']}, 冲突: {b['conflict_count']}")
    code, records = api(f"/api/import/records?batch_id={b['id']}", "register01")
    print(f"  明细记录数: {len(records)}")
    for r in records:
        print(f"    {r['order_no']}: status={r['status']}, type={r['result_type']}, retry={r['retry_count']}, err={r.get('error_message','-')}")

print("\n" + "=" * 60)
print("7. role-config 接口")
print("=" * 60)
for user, role in [("register01", "登记员"), ("auditor01", "审核主管"), ("reviewer01", "复核负责人")]:
    code, data = api("/api/role-config", user)
    print(f"\n{role}:")
    print(f"  visible_statuses: {data.get('visible_statuses')}")
    print(f"  actions_by_status keys: {list(data.get('actions_by_status', {}).keys())}")

print("\n✅ 全部验证完成")
