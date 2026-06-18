#!/usr/bin/env python3
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8005/api"

def req(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read()) if e.read() else {"error": str(e)}

print("=== 1. 登录 approval01 ===")
code, login = req("POST", "/login", {"username": "approval01", "password": "approval01"})
print(f"HTTP {code}: token={login.get('token','')[:30]}..., user={login.get('user',{}).get('real_name')}")
token = login["token"]

print("\n=== 2. 列表查询 page=1, page_size=3 ===")
code, data = req("GET", "/complaints?page=1&page_size=3", token=token)
print(f"HTTP {code}: total={data.get('total')}")
for c in data.get("list", []):
    print(f"  [{c['complaint_no']}] status={c['status']} line={c['business_line']} {c['title'][:32]}")

print("\n=== 3. 异常筛选 is_exception=true ===")
code, data = req("GET", "/complaints?is_exception=true&page_size=10", token=token)
print(f"HTTP {code}: total={data.get('total')}")
for c in data.get("list", []):
    tags = []
    if c["is_overdue"]: tags.append("逾期")
    if c["is_duplicate"]: tags.append("重复")
    print(f"  [{c['complaint_no']}] {c['status']} {','.join(tags)} {c['title'][:32]}")

print("\n=== 4. 详情查询 ZW-2026-0615-005 (缺证据案例) id=5 ===")
code, d = req("GET", "/complaints/5", token=token)
if code == 200:
    c = d["complaint"]
    print(f"  complaint_no={c['complaint_no']} status={c['status']}")
    print(f"  attachments({len(d['attachments'])}): {[a['file_name'] for a in d['attachments']]}")
    print(f"  exception_reasons({len(d['exception_reasons'])}): {[e['exception_type'] for e in d['exception_reasons']]}")
    print(f"  first exception desc: {(d['exception_reasons'][0]['description'][:50] if d['exception_reasons'] else 'N/A')}...")

print("\n=== 5. 状态流转 id=5 待确认 -> 办理中 ===")
code, r = req("PATCH", "/complaints/5/status", {
    "target_status": "办理中",
    "action": "测试受理确认",
    "remark": "接口冒烟测试 - 窗口受理员补齐材料",
    "operator": "李刚",
    "operator_role": "approval_clerk",
}, token=token)
print(f"HTTP {code}: {r}")

print("\n=== 6. 批量导入(含重复+差异+缺失) ===")
ts = __import__("time").time_ns() % 100000
records = [
    {"line_no": 1, "complaint_no": f"ZW-TEST-{ts}-A1", "title": "接口冒烟测试单A",
     "content": "测试内容A", "business_line": "群众投诉", "complainant_name": "测试用户A",
     "complainant_phone": "138****0001", "complainant_address": "测试地址",
     "source": "接口测试", "department": "科技局", "days_limit": 5},
    {"line_no": 2, "complaint_no": "ZW-2026-0615-001", "title": "不动产重复测试",
     "content": "用于测试重复拦截", "business_line": "群众投诉", "complainant_name": "陈女士",
     "complainant_phone": "138****8821", "complainant_address": "测试",
     "source": "接口测试", "department": "自然资源和规划局", "days_limit": 7},
    {"line_no": 3, "complaint_no": "", "title": "", "content": "",
     "business_line": "", "complainant_name": "", "complainant_phone": "", "complainant_address": "",
     "source": "", "department": "", "days_limit": 0},
]
code, r = req("POST", "/complaints/import", records, token=token)
print(f"HTTP {code}: batch={r.get('batch_no')} total={r.get('total_count')} success={r.get('success_count')} dup={r.get('duplicate_count')} diff={r.get('diff_count')} failed={r.get('failed_count')}")
for d in r.get("details", []):
    print(f"  L{d['line_no']} [{d['complaint_no'] or '无编号'}] -> {d['status']} {d['reason'][:40]}")

print("\n=== 全部测试完成 ===")
