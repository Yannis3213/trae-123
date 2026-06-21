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
print("1. 演示数据验证：批次统计和明细对齐")
print("=" * 70)
code, batches = api("/api/import/batches", "register01")
b = batches[0]
print(f"批次: {b['batch_no']}")
print(f"  total={b['total_count']}, success={b['success_count']}, failed={b['failed_count']}, conflict={b['conflict_count']}")

code, records = api(f"/api/import/records?batch_id={b['id']}", "register01")
print(f"\n明细记录 ({len(records)} 条):")
for r in records:
    err_short = (r.get('error_message') or '-')[:55]
    print(f"  {r['order_no']:22} status={r['status']:8} type={r['result_type']:8} retry={r['retry_count']} err={err_short}")

print("\n" + "=" * 70)
print("2. 重试闭环：缺title记录重试（result_type→invalid）")
print("=" * 70)
invalid_ids = [r["id"] for r in records if r["result_type"] == "invalid"]
if invalid_ids:
    rid = invalid_ids[0]
    rec_before = next(r for r in records if r["id"] == rid)
    print(f"重试前: id={rid}, status={rec_before['status']}, result_type={rec_before['result_type']}, retry={rec_before['retry_count']}")
    
    code, res = api("/api/import/retry", "register01", "POST", {"record_ids": [rid], "mode": "skip_conflict"})
    print(f"重试结果: code={code}, success={res['success']}, failed={res['failed']}")
    for r in res['results']:
        print(f"  {r['order_no']}: type={r.get('type')}, msg={r['message'][:50]}")
    
    # 验证记录回写
    code, records2 = api(f"/api/import/records?batch_id={b['id']}", "register01")
    rec_after = next(r for r in records2 if r["id"] == rid)
    print(f"重试后: status={rec_after['status']}, result_type={rec_after['result_type']}, retry={rec_after['retry_count']}")
    
    # 验证批次汇总
    code, batches2 = api("/api/import/batches", "register01")
    b2 = batches2[0]
    print(f"批次统计更新: success={b2['success_count']}, failed={b2['failed_count']}, conflict={b2['conflict_count']}")

print("\n" + "=" * 70)
print("3. 重试闭环：覆盖模式重试冲突（result_type→overwrite）")
print("=" * 70)
conflict_failed = [r for r in records if r["result_type"] == "conflict" and r["status"] == "failed"]
if conflict_failed:
    rid = conflict_failed[0]["id"]
    rec_before = conflict_failed[0]
    print(f"重试前: id={rid}, status={rec_before['status']}, result_type={rec_before['result_type']}, retry={rec_before['retry_count']}")
    
    code, res = api("/api/import/retry", "register01", "POST", {"record_ids": [rid], "mode": "overwrite"})
    print(f"重试结果: code={code}, success={res['success']}, failed={res['failed']}, conflict={res.get('conflict')}")
    for r in res['results']:
        print(f"  {r['order_no']}: type={r.get('type')}, msg={r['message'][:50]}")
    
    code, records3 = api(f"/api/import/records?batch_id={b['id']}", "register01")
    rec_after = next(r for r in records3 if r["id"] == rid)
    print(f"重试后: status={rec_after['status']}, result_type={rec_after['result_type']}, retry={rec_after['retry_count']}")
    
    code, batches3 = api("/api/import/batches", "register01")
    b3 = batches3[0]
    print(f"批次统计更新: success={b3['success_count']}, failed={b3['failed_count']}, conflict={b3['conflict_count']}")

print("\n" + "=" * 70)
print("4. 审计轨迹：导入重试备注含记录ID/分支/前后结果")
print("=" * 70)
code, trails = api("/api/audit-trails", "register01")
if code == 200:
    retry_trails = [t for t in trails if "重试" in t["action"]]
    print(f"找到 {len(retry_trails)} 条重试审计轨迹:")
    for t in retry_trails:
        print(f"  {t['order_no']:20} {t['action']:12} {t['operator_role']:6} → {t['remark'][:70]}")

print("\n" + "=" * 70)
print("5. 重试后 result_type 回写验证")
print("=" * 70)
code, final_records = api(f"/api/import/records?batch_id={b['id']}", "register01")
type_summary = {}
for r in final_records:
    key = f"{r['status']}/{r['result_type']}"
    type_summary[key] = type_summary.get(key, 0) + 1
print("result_type 分布:")
for k, v in sorted(type_summary.items()):
    print(f"  {k}: {v} 条")

print("\n✅ 导入重试结果回写闭环验证完成")
