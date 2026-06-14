#!/usr/bin/env python3
import requests
import json
import sys
import time

BASE = "http://localhost:8108/api"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    if r.status_code != 200:
        print(f"❌ 登录失败 {username}: {r.status_code} {r.text}")
        sys.exit(1)
    return r.json()["token"]

def h(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

def test_create(station_t, payload, label=""):
    r = requests.post(f"{BASE}/billing-changes", headers=h(station_t), json=payload)
    if r.status_code not in (200, 201):
        print(f"❌ {label} 创建失败: {r.status_code} {r.text[:500]}")
        return None, None
    try:
        d = r.json()
        bc = d.get("billing_change")
        if not bc:
            print(f"❌ {label} 创建响应无 billing_change: status={r.status_code} keys={list(d.keys())} body={r.text[:500]}")
            return None, None
        return bc["id"], bc["version"]
    except Exception as e:
        print(f"❌ {label} 创建JSON解析失败: {e}, body={r.text[:500]}")
        return None, None

print("=" * 60)
print("📋 最终测试：计费变更单完整流转闭环")
print("=" * 60)

# 1. 登录
print("\n【1】登录四个账号")
station_t = login("station01")
maint_t = login("maintenance01")
manager_t = login("manager01")
auditor_t = login("auditor01")
print("   ✅ station01, maintenance01, manager01, auditor01")

# 2. 正常流转：创建→核验→复核
print("\n【2】正常流转闭环测试")
payload = {
    "station_name": "朝阳公园充电站", "charger_no": "C-FINAL-001",
    "change_type": "peak_rate_adjust", "old_rate": 1.2, "new_rate": 1.5,
    "effective_date": "2026-07-01", "reason": "最终测试-尖峰电价调整",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "申请单"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log", "description": "日志"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document", "description": "官方文件"}
    ]
}
bc_id, ver = test_create(station_t, payload, "[正常流转]")
assert bc_id, "创建失败"
print(f"   ✅ 创建: id={bc_id[:8]}... v={ver}")

r = requests.get(f"{BASE}/billing-changes/{bc_id}", headers={"Authorization": f"Bearer {maint_t}"})
detail = r.json()
assert len(detail.get("attachments", [])) == 3, f"附件数应为3，实际{len(detail.get('attachments', []))}"
print(f"   ✅ 详情附件: {len(detail['attachments'])} 个")

r = requests.put(f"{BASE}/billing-changes/{bc_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "核验通过-最终测试", "version": ver})
d = r.json()
assert d.get("billing_change", {}).get("status") == "to_review", f"核验后状态应为to_review，实际{d.get('billing_change', {}).get('status')}"
new_ver = d["billing_change"]["version"]
print(f"   ✅ 核验通过: to_verify→to_review v{ver}→v{new_ver}")

r = requests.put(f"{BASE}/billing-changes/{bc_id}/review", headers=h(manager_t),
    json={"pass": True, "comments": "复核通过-最终测试", "version": new_ver})
d = r.json()
assert d.get("billing_change", {}).get("status") == "completed", f"复核后状态应为completed，实际{d.get('billing_change', {}).get('status')}"
print(f"   ✅ 复核通过: to_review→completed")

r = requests.get(f"{BASE}/billing-changes/{bc_id}", headers={"Authorization": f"Bearer {auditor_t}"})
detail = r.json()
audits = detail.get("audit_trails", [])
print(f"   ✅ 审计轨迹: {len(audits)} 条")
for a in audits:
    print(f"      - [{a['status']}] {a['action']}: {a['remarks'][:30]}")
assert len(audits) >= 4, f"审计轨迹至少4条，实际{len(audits)}"

print("   🎯 正常流转：通过！")

# 3. 异常场景：缺材料拦截
print("\n【3】异常场景：缺三类证据拦截")
bad_id, bad_ver = test_create(station_t, {
    "station_name": "测试站", "charger_no": "C-FINAL-BAD-001",
    "change_type": "flat_rate_adjust", "old_rate": 0.8, "new_rate": 1.0,
    "effective_date": "2026-07-01", "reason": "缺材料测试",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "只有申请单"}
    ]
}, "[缺材料]")
assert bad_id, "缺材料单据创建失败"
print(f"   ✅ 创建（缺材料）: id={bad_id[:8]}... v={bad_ver}")

r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "想通过但缺材料", "version": bad_ver})
res = r.json()
assert not res.get("success", True), "缺材料应该被拦截！"
code = res.get("error", {}).get("code", "")
print(f"   ✅ 缺材料拦截成功: code={code} msg={res.get('error',{}).get('message','')[:40]}")

# 4. 异常场景：跨角色拦截
print("\n【4】异常场景：跨角色操作拦截")
r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(manager_t),
    json={"pass": True, "comments": "经理越权核验", "version": bad_ver})
assert r.status_code == 403 or not r.json().get("success", True), "跨角色应该被拦截！"
print(f"   ✅ 跨角色拦截成功: HTTP {r.status_code}")

# 5. 异常场景：重复提交拦截（5秒内）
print("\n【5】异常场景：5秒内重复提交拦截")
r1 = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": False, "comments": "退回补正", "version": bad_ver})
r2 = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": False, "comments": "再次提交", "version": bad_ver})
assert not r2.json().get("success", True), "重复提交应该被拦截！"
print(f"   ✅ 重复提交拦截: code={r2.json().get('error',{}).get('code','')}")

time.sleep(1)

# 6. 异常场景：版本冲突
print("\n【6】异常场景：版本冲突拦截")
v_id, v_ver = test_create(station_t, {
    "station_name": "测试站", "charger_no": "C-FINAL-VER-001",
    "change_type": "valley_rate_adjust", "old_rate": 0.5, "new_rate": 0.6,
    "effective_date": "2026-07-01", "reason": "版本冲突测试",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document"}
    ]
}, "[版本测试]")
r = requests.put(f"{BASE}/billing-changes/{v_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "v1→v2 第一次", "version": v_ver})
assert r.json().get("success"), "第一次提交应该成功"
print(f"   ✅ 第一次提交 v{v_ver}→v{v_ver+1}")

time.sleep(1)
r = requests.put(f"{BASE}/billing-changes/{v_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "v1重复", "version": v_ver})
assert not r.json().get("success", True), "旧版本应该被拦截！"
print(f"   ✅ 旧版本拦截: code={r.json().get('error',{}).get('code','')}")

# 7. 批量核验测试
print("\n【7】批量核验测试（混合：完整材料+缺材料）")
b1_id, b1_ver = test_create(station_t, {
    "station_name": "批量测试站", "charger_no": "C-BATCH-001",
    "change_type": "peak_rate_adjust", "old_rate": 1.0, "new_rate": 1.2,
    "effective_date": "2026-07-01", "reason": "批量测试1-完整",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form"},
        {"file_name": "日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log"},
        {"file_name": "官方文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document"}
    ]
}, "[批量1]")
b2_id, b2_ver = test_create(station_t, {
    "station_name": "批量测试站", "charger_no": "C-BATCH-002",
    "change_type": "peak_rate_adjust", "old_rate": 1.0, "new_rate": 1.2,
    "effective_date": "2026-07-01", "reason": "批量测试2-缺材料",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form"}
    ]
}, "[批量2]")

r = requests.post(f"{BASE}/billing-changes/batch-verify", headers=h(maint_t),
    json={"ids": [b1_id, b2_id], "pass": True, "comments": "批量核验"})
batch_res = r.json()
print(f"   ✅ 批量核验结果:")
success_count = 0
for item in batch_res.get("results", []):
    status = "✅" if item.get("success") else "❌"
    reason = item.get("message", "")[:50] if not item.get("success") else ""
    if item.get("success"):
        success_count += 1
    print(f"      {status} {item.get('order_no','?')}: {reason}")
print(f"   → 成功 {success_count}/{len(batch_res.get('results',[]))} 条（批量混合场景：1成功1失败）")
assert success_count == 1, f"批量核验应该1条成功，实际{success_count}"

print("\n" + "=" * 60)
print("🎉 所有测试通过！计费变更单系统流转闭环完整！")
print("=" * 60)
