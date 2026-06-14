#!/usr/bin/env python3
import requests
import json

BASE = "http://localhost:8108/api"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    return r.json()["token"]

station_t = login("station01")
maint_t = login("maintenance01")

payload = {
    "station_name": "朝阳公园充电站",
    "charger_no": "C-DEBUG-001",
    "change_type": "peak_rate_adjust",
    "old_rate": 1.2,
    "new_rate": 1.5,
    "effective_date": "2026-07-01",
    "reason": "debug测试",
    "verify_days": 2,
    "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form"},
        {"file_name": "设备运行日志.xlsx", "file_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file_size": 204800, "evidence_type": "operation_log"},
        {"file_name": "发改委调价文件.pdf", "file_type": "application/pdf", "file_size": 153600, "evidence_type": "official_document"}
    ]
}

r = requests.post(f"{BASE}/billing-changes", 
    headers={"Authorization": f"Bearer {station_t}", "Content-Type": "application/json"},
    json=payload)
d = r.json()
bc_id = d["billing_change"]["id"]
ver = d["billing_change"]["version"]
print(f"创建成功: id={bc_id[:12]} version={ver}")

r = requests.put(f"{BASE}/billing-changes/{bc_id}/verify",
    headers={"Authorization": f"Bearer {maint_t}", "Content-Type": "application/json"},
    json={"pass": True, "comments": "调试核验通过", "version": ver})
print(f"\n核验响应:")
print(f"  Status: {r.status_code}")
print(f"  Body: {r.text[:1500]}")
