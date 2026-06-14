#!/usr/bin/env python3
import requests
import sqlite3
import json

BASE = "http://localhost:8108/api"
DB = "/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-8/backend/charging_station.db"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    return r.json()["token"]

station_t = login("station01")
maint_t = login("maintenance01")
manager_t = login("manager01")
print("✅ 登录成功")

# 创建单据
payload = {
    "station_name": "DB调试站", "charger_no": "C-DB-DEBUG",
    "change_type": "peak_rate_adjust", "old_rate": 1.2, "new_rate": 1.5,
    "effective_date": "2026-07-01", "reason": "DB调试",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "申请单"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log", "description": "日志"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document", "description": "官方文件"}
    ]
}
r = requests.post(f"{BASE}/billing-changes", 
    headers={"Authorization": f"Bearer {station_t}", "Content-Type": "application/json"},
    json=payload)
print(f"\n创建响应 Status: {r.status_code}")
d = r.json()
print(f"创建响应 keys: {list(d.keys())}")
bc_id = d["billing_change"]["id"]
print(f"✅ 创建成功: {bc_id}")

# 直接查 SQLite
conn = sqlite3.connect(DB)
cur = conn.cursor()

print("\n--- 直接查 SQLite DB ---")
cur.execute("SELECT COUNT(*) FROM billing_changes")
print(f"  billing_changes 总数: {cur.fetchone()[0]}")

cur.execute("SELECT id, action, status, operator_role, remarks FROM audit_trails WHERE billing_change_id = ?", (bc_id,))
rows = cur.fetchall()
print(f"  audit_trails 条数: {len(rows)}")
for row in rows:
    print(f"    - [{row[2]}] {row[1]}: {row[4]} (role={row[3]})")

cur.execute("SELECT id, evidence_type, file_name FROM attachments WHERE billing_change_id = ?", (bc_id,))
rows = cur.fetchall()
print(f"  attachments 条数: {len(rows)}")
for row in rows:
    print(f"    - {row[1]}: {row[2]}")

# 核验通过
print("\n--- 调用核验 API ---")
r = requests.put(f"{BASE}/billing-changes/{bc_id}/verify",
    headers={"Authorization": f"Bearer {maint_t}", "Content-Type": "application/json"},
    json={"pass": True, "comments": "核验通过-DB调试", "version": 1})
print(f"核验响应 Status: {r.status_code}")
if r.status_code == 200:
    d = r.json()
    print(f"核验后 status: {d['billing_change']['status']}")
else:
    print(f"核验响应 body: {r.text[:1000]}")

# 再查 DB
print("\n--- 核验后再次查 DB ---")
cur.execute("SELECT id, action, status, operator_role, remarks FROM audit_trails WHERE billing_change_id = ? ORDER BY operated_at", (bc_id,))
rows = cur.fetchall()
print(f"  audit_trails 条数: {len(rows)}")
for row in rows:
    print(f"    - [{row[2]}] {row[1]}: {row[4]} (role={row[3]})")

cur.execute("SELECT id, action, from_status, to_status, operator_role FROM processing_records WHERE billing_change_id = ? ORDER BY processed_at", (bc_id,))
rows = cur.fetchall()
print(f"  processing_records 条数: {len(rows)}")
for row in rows:
    print(f"    - {row[1]}: {row[2]} → {row[3]} (role={row[4]})")

conn.close()

# 详情 API
print("\n--- 详情 API ---")
r = requests.get(f"{BASE}/billing-changes/{bc_id}", headers={"Authorization": f"Bearer {maint_t}"})
detail = r.json()
print(f"  audit_trails: {len(detail.get('audit_trails', []))} 条")
for a in detail.get('audit_trails', []):
    print(f"    - [{a['status']}] {a['action']}: {a['remarks']} (by {a.get('operator_name', '')})")
print(f"  processing_records: {len(detail.get('processing_records', []))} 条")
print(f"  attachments: {len(detail.get('attachments', []))} 条")
