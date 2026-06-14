#!/usr/bin/env python3
import requests
import json

BASE = "http://localhost:8108/api"

def login(username, password="123456"):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": password})
    return r.json()["token"]

station_t = login("station01")

# 异常场景1: 缺材料
payload2 = {
    "station_name": "测试站", "charger_no": "C-BAD-001",
    "change_type": "flat_rate_adjust", "old_rate": 0.8, "new_rate": 1.0,
    "effective_date": "2026-07-01", "reason": "异常测试-缺材料",
    "verify_days": 2, "review_days": 5,
    "attachments": [
        {"file_name": "调价申请单.pdf", "file_type": "application/pdf", "file_size": 102400, "evidence_type": "application_form", "description": "只有申请单"}
    ]
}
r = requests.post(f"{BASE}/billing-changes", 
    headers={"Authorization": f"Bearer {station_t}", "Content-Type": "application/json"},
    json=payload2)
print(f"异常1创建 Status: {r.status_code}")
print(f"Body: {r.text[:2000]}")
try:
    d = r.json()
    print(f"Keys: {list(d.keys())}")
except Exception as e:
    print(f"JSON parse error: {e}")
