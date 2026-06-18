#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import requests
import sys

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8005/api"

r = requests.post(f"{BASE}/login", json={"username": "clerk01", "password": "clerk01"})
assert r.status_code == 200, f"登录失败: {r.text}"
token = r.json()["token"]
user = r.json()["user"]
print(f"[OK] 登录: {user['real_name']} ({user['role_name']})")

h = {"Authorization": f"Bearer {token}"}

for line in ["群众投诉", "科室转办", "回复销项"]:
    r = requests.get(f"{BASE}/complaints", headers=h, params={"business_line": line})
    assert r.status_code == 200
    d = r.json()
    print(f"[OK] {line}: {d['total']} 条")

r = requests.get(f"{BASE}/complaints", headers=h, params={"status": "异常"})
d = r.json()
print(f"[OK] 异常入口: {d['total']} 条")

cid = d["list"][0]["id"]
r = requests.get(f"{BASE}/complaints/{cid}", headers=h)
detail = r.json()
c = detail["complaint"]
print(f"[OK] 详情: {c['complaint_no']} status={c['status']}")
print(f"     处理记录={len(detail['process_records'])} 证据={len(detail['attachments'])} 审计={len(detail['audit_remarks'])} 异常={len(detail['exception_reasons'])}")

r = requests.get(f"{BASE}/complaints/{cid}/transitions", headers=h, params={"role": "window_clerk"})
trans = r.json()
print(f"[OK] 可用流转: {len(trans['transitions'])} 个动作 (角色={trans['role_name']})")

print("\n全部通过!")
