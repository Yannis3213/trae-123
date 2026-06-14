#!/usr/bin/env python3
import requests
import json

BASE = "http://localhost:8108/api"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    return r.json()["token"]

station_t = login("station01")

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

r = requests.post(f"{BASE}/billing-changes", 
    headers={"Authorization": f"Bearer {station_t}", "Content-Type": "application/json"},
    json=payload)

print(f"Status: {r.status_code}")
print(f"Response text: {r.text[:2000]}")
try:
    d = r.json()
    print(f"Keys: {list(d.keys())}")
except Exception as e:
    print(f"JSON parse error: {e}")
