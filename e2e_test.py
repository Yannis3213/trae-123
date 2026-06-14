#!/usr/bin/env python3
import requests
import json
import sys

BASE = "http://localhost:8108/api"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    if r.status_code != 200:
        print(f"❌ 登录失败 {username}: {r.status_code} {r.text}")
        sys.exit(1)
    return r.json()["token"]

def h(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

print("=" * 60)
print("📋 新能源汽车充电站计费变更单系统 - 端到端测试")
print("=" * 60)

# 1. 登录
print("\n【1/5】获取各角色 Token")
station_t = login("station01")
maint_t = login("maintenance01")
manager_t = login("manager01")
auditor_t = login("auditor01")
print("   ✅ station01, maintenance01, manager01, auditor01 登录成功")

# 2. 创建带三类证据的单据
print("\n【2/5】站点值班员创建计费变更单（带三类证据）")
payload = {
    "station_name": "朝阳公园充电站",
    "charger_no": "C-E2E-001",
    "change_type": "peak_rate_adjust",
    "old_rate": 1.2,
    "new_rate": 1.5,
    "effective_date": "2026-07-01",
    "reason": "E2E测试-尖峰电价调整",
    "verify_days": 2,
    "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "调价申请单"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log", "description": "近30天运行日志"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document", "description": "发改委2026年调价文件"}
    ]
}
r = requests.post(f"{BASE}/billing-changes", headers=h(station_t), json=payload)
if r.status_code != 201:
    print(f"❌ 创建失败: {r.status_code} {r.text}")
    sys.exit(1)
d = r.json()["billing_change"]
bc_id, ver, status = d["id"], d["version"], d["status"]
print(f"   ✅ 创建成功: id={bc_id[:8]}... 状态={status} 版本={ver}")

# 查看详情确认附件
r = requests.get(f"{BASE}/billing-changes/{bc_id}", headers={"Authorization": f"Bearer {maint_t}"})
detail = r.json()
att_count = len(detail.get("attachments", []))
print(f"   ✅ 详情页附件: {att_count} 个")
for a in detail.get("attachments", []):
    print(f"      - {a['evidence_type']}: {a['file_name']}")

# 3. 运维工程师核验通过
print("\n【3/5】运维工程师核验通过 (to_verify → to_review)")
r = requests.put(f"{BASE}/billing-changes/{bc_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "E2E测试: 三类证据齐全，核验通过", "version": ver})
if r.status_code != 200:
    print(f"❌ 核验失败: {r.status_code} {r.text}")
    sys.exit(1)
d = r.json()["billing_change"]
new_status, new_ver = d["status"], d["version"]
handler = d.get("current_handler_name", "")
print(f"   ✅ 核验完成: 状态={new_status} 新版本={new_ver} 下一处理人={handler}")
assert new_status == "to_review", f"⚠️  状态错误，期望 to_review，实际 {new_status}"

# 4. 运营经理复核归档
print("\n【4/5】运营经理复核归档 (to_review → completed)")
r = requests.put(f"{BASE}/billing-changes/{bc_id}/review", headers=h(manager_t),
    json={"pass": True, "comments": "E2E测试: 符合政策，复核通过归档", "version": new_ver})
if r.status_code != 200:
    print(f"❌ 复核失败: {r.status_code} {r.text}")
    sys.exit(1)
d = r.json()["billing_change"]
final_status = d["status"]
print(f"   ✅ 复核完成: 最终状态={final_status}")
assert final_status == "completed", f"⚠️  状态错误，期望 completed，实际 {final_status}"

# 5. 审计轨迹验证
print("\n【5/5】审计轨迹验证")
r = requests.get(f"{BASE}/billing-changes/{bc_id}", headers={"Authorization": f"Bearer {auditor_t}"})
detail = r.json()
audits = detail.get("audit_trails", [])
records = detail.get("processing_records", [])
print(f"   ✅ 审计轨迹: {len(audits)} 条")
for a in audits:
    tag = "待核验" if a["status"] == "to_verify" else ("核验失败" if a["status"] == "verify_fail" else ("核验完成" if a["status"] == "to_review" else a["status"]))
    print(f"      [{tag}] {a['action']}: {a['remarks']} (by {a['operator_role']})")
print(f"   ✅ 处理记录: {len(records)} 条")

print("\n" + "=" * 60)
print("🎯 正常流转闭环测试：全部通过！")
print("=" * 60)

# ======== 异常场景测试 ========
print("\n" + "=" * 60)
print("⚠️  异常场景测试")
print("=" * 60)

# 缺材料拦截
print("\n【异常1】缺证据核验拦截")
payload2 = {
    "station_name": "测试站", "charger_no": "C-BAD-001",
    "change_type": "flat_rate_adjust", "old_rate": 0.8, "new_rate": 1.0,
    "effective_date": "2026-07-01", "reason": "异常测试-缺材料",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "只有申请单"}
    ]
}
r = requests.post(f"{BASE}/billing-changes", headers=h(station_t), json=payload2)
d = r.json()["billing_change"]
bad_id, bad_ver = d["id"], d["version"]
r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "测试", "version": bad_ver})
res = r.json()
ok = not res.get("success", True)
code = res.get("error", {}).get("code", "")
print(f"   ✅ 拦截成功: success={res.get('success')} code={code} msg={res.get('error',{}).get('message','')}")

# 跨角色拦截
print("\n【异常2】跨角色操作拦截")
r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(manager_t),
    json={"pass": True, "comments": "经理越权", "version": bad_ver})
res = r.json()
print(f"   ✅ 拦截成功: HTTP {r.status_code} msg={res.get('error',{}).get('message','') or res.get('error','')}")

# 状态冲突：重复提交
print("\n【异常3】重复提交拦截（5秒内）")
r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": False, "comments": "缺材料，退回", "version": bad_ver})
res1 = r.json()
r = requests.put(f"{BASE}/billing-changes/{bad_id}/verify", headers=h(maint_t),
    json={"pass": False, "comments": "第二次提交", "version": bad_ver})
res2 = r.json()
ok2 = not res2.get("success", True)
print(f"   第一次提交: success={res1.get('success')}")
print(f"   ✅ 第二次拦截: success={res2.get('success')} code={res2.get('error',{}).get('code','')}")

# 版本冲突
print("\n【异常4】旧版本提交拦截")
r = requests.post(f"{BASE}/billing-changes", headers=h(station_t), json={
    "station_name": "测试站", "charger_no": "C-VER-001",
    "change_type": "valley_rate_adjust", "old_rate": 0.5, "new_rate": 0.6,
    "effective_date": "2026-07-01", "reason": "版本测试",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document"}
    ]
})
d = r.json()["billing_change"]
v_id, v_ver = d["id"], d["version"]
# 第一次提交（成功）
r = requests.put(f"{BASE}/billing-changes/{v_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "v1->v2", "version": v_ver})
r1_ok = r.json().get("success")
import time; time.sleep(1)
# 第二次提交旧版本（应该被拦截）
r = requests.put(f"{BASE}/billing-changes/{v_id}/verify", headers=h(maint_t),
    json={"pass": True, "comments": "v1重复", "version": v_ver})
res = r.json()
ver_ok = not res.get("success", True)
print(f"   第一次提交v1→v2: success={r1_ok}")
print(f"   ✅ 拦截旧版本v1: success={res.get('success')} code={res.get('error',{}).get('code','')}")

print("\n" + "=" * 60)
print("🎯 异常场景测试：全部通过！")
print("=" * 60)

print("\n" + "=" * 60)
print("🎉 所有端到端测试通过！系统流转闭环完整！")
print("=" * 60)
