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
print("1. 导入记录演示数据验证")
print("=" * 70)

code, batches = api("/api/import/batches", "register01")
if code == 200 and batches:
    b = batches[0]
    print(f"批次: {b['batch_no']}")
    print(f"  总数={b['total_count']}, 成功={b['success_count']}, 失败={b['failed_count']}, 冲突={b['conflict_count']}")
    
    code, records = api(f"/api/import/records?batch_id={b['id']}", "register01")
    if code == 200:
        print(f"\n  明细记录 ({len(records)} 条):")
        for r in records:
            updated = r.get('updated_at') or r.get('created_at', '-')
            err = r.get('error_message') or '-'
            err_short = err[:50] + ('...' if len(err) > 50 else '')
            print(f"    {r['order_no']:20} status={r['status']:8} type={r['result_type']:8} retry={r['retry_count']} updated={updated[:19]}")
            print(f"      错误链路: {err_short}")

print("\n" + "=" * 70)
print("2. 导入重试：新增模式覆盖")
print("=" * 70)

# 找一条 failed 且 result_type=conflict 的记录
code, records = api("/api/import/records?batch_id=1", "register01")
conflict_failed_ids = [r["id"] for r in records if r["status"] == "failed" and r["result_type"] == "conflict"]
print(f"找到 {len(conflict_failed_ids)} 条冲突失败记录")

if conflict_failed_ids:
    rid = conflict_failed_ids[0]
    rec_before = next(r for r in records if r["id"] == rid)
    print(f"\n试 id={rid}, before: status={rec_before['status']}, retry_count={rec_before['retry_count']}")
    
    # 用 overwrite 模式重试
    code, res = api("/api/import/retry", "register01", "POST", {"record_ids": [rid], "mode": "overwrite"})
    if code == 200:
        print(f"重试结果: total={res['total']}, success={res['success']}, failed={res['failed']}")
        for r in res['results']:
            print(f"  {r['order_no']}: {'成功' if r['success'] else '失败'} - {r['message'][:60]}")
        
        # 再查一次
        code, records2 = api("/api/import/records?batch_id=1", "register01")
        rec_after = next(r for r in records2 if r["id"] == rid)
        print(f"\n重试后: status={rec_after['status']}, retry_count={rec_after['retry_count']}")
        print(f"  错误链路: {rec_after.get('error_message', '-')[:80]}")

print("\n" + "=" * 70)
print("3. 导入重试：缺title的失败记录重试（仍然失败）")
print("=" * 70)

invalid_ids = [r["id"] for r in records if r["result_type"] == "invalid"]
print(f"找到 {len(invalid_ids)} 条 invalid 记录")

if invalid_ids:
    rid = invalid_ids[0]
    rec_before = next(r for r in records if r["id"] == rid)
    print(f"试 id={rid}, before: status={rec_before['status']}, retry_count={rec_before['retry_count']}")
    
    code, res = api("/api/import/retry", "register01", "POST", {"record_ids": [rid], "mode": "skip_conflict"})
    if code == 200:
        print(f"重试结果: total={res['total']}, success={res['success']}, failed={res['failed']}")
        for r in res['results']:
            print(f"  {r['order_no']}: {'成功' if r['success'] else '失败'} - {r['message'][:60]}")
        
        code, records2 = api("/api/import/records?batch_id=1", "register01")
        rec_after = next(r for r in records2 if r["id"] == rid)
        print(f"\n重试后: status={rec_after['status']}, retry_count={rec_after['retry_count']}")
        print(f"  错误链路: {rec_after.get('error_message', '-')[:100]}")

print("\n" + "=" * 70)
print("4. 审计轨迹：导入重试创建/覆盖记录")
print("=" * 70)

code, trails = api("/api/audit-trails", "register01")
if code == 200:
    import_trails = [t for t in trails if "导入" in t["action"] or "import" in t["action"].lower()]
    print(f"找到 {len(import_trails)} 条导入相关审计轨迹")
    for t in import_trails[:10]:
        print(f"  {t['order_no']:15} {t['action']:18} {t['operator_role']:8} → {t['remark'][:50]}")

print("\n" + "=" * 70)
print("5. import_records 表字段完整性验证")
print("=" * 70)

import sqlite3
conn = sqlite3.connect("/Users/echo/Desktop/zqzl/yannis3213/trae-123-1/backend/app/data/material_orders.db")
conn.row_factory = sqlite3.Row
cur = conn.execute("PRAGMA table_info(import_records)")
cols = cur.fetchall()
print("import_records 表字段:")
for c in cols:
    print(f"  {c['name']:20} {c['type']:15} notnull={c['notnull']} dflt={c['dflt_value']}")
conn.close()

print("\n✅ 导入重试闭环验证完成")
